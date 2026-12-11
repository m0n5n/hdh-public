// 제1·제2트랙이 서로 인정하는 과목을 어느 트랙 학점으로 둘지 고르는 계산.
// 학교의 "상호 전공과목 전공이수구분 변경신청"(성적이 나온 과목만, 학기별 신청 기간)에 맞춘 기능이다.
// 같은 과목이 한 트랙에서는 전공선택, 다른 트랙에서는 전공필수일 수 있어서, 어디에 두느냐에 따라
// 남은 학점과 "들을 과목이 없어 채울 수 없는 필수 학점"이 달라진다.
import { matchInVersion, selectBundle, type Bundle, type Curriculum } from '../curriculum/load';
import type { Category, Student } from '../curriculum/schema';
import { evaluate, hasPassed, isPassingGrade, latestRecordsOf, passedCodes, type Report } from './evaluate';

type TrackRole = 'primary' | 'secondary';

export interface MovableCourse {
  code: string;
  credits: number;
  /** 지금 들어가 있는 트랙과 그 트랙에서의 이수구분 */
  current: { role: TrackRole; category: Category };
  /** 다른 트랙으로 옮기면 그 트랙에서의 이수구분 */
  other: { role: TrackRole; category: Category };
}

export interface Move {
  code: string;
  credits: number;
  from: TrackRole;
  to: TrackRole;
  fromCategory: Category;
  toCategory: Category;
}

export interface Standing {
  /** 더 들어야 할 전공 학점 */
  majorRemaining: number;
  /** 더 들어야 할 전체 학점 */
  remaining: number;
  /** 남은 과목을 다 들어도 채울 수 없는 전공기초·전공필수 학점 */
  unfillable: number;
}

export interface Reassignment {
  /** 두 트랙이 함께 인정하고 성적이 나온 과목. 학교 포털의 "현재트랙(변경시)" 칸에 해당한다 */
  movable: MovableCourse[];
  /** 가장 나은 배치로 가려면 옮길 과목. 지금이 가장 나으면 빈 배열 */
  moves: Move[];
  before: Standing;
  after: Standing;
  improved: boolean;
  /** 마이크로디그리를 이수 중이면 별도 신청서가 필요하다(상호 전공과목 변경신청 공지) */
  mdFormNeeded: boolean;
}

/** 모든 경우를 따져 보는 과목 수의 한계. 넘으면 한 과목씩 옮겨 보는 방식으로 바꾼다. */
const EXHAUSTIVE_LIMIT = 12;

/** 남은 과목을 모두 들어도 채울 수 없는 전공기초·전공필수 학점 */
function unfillableCredits(cur: Curriculum, bundle: Bundle, report: Report, passed: ReadonlySet<string>): number {
  let total = 0;
  bundle.slots.forEach((slot, i) => {
    for (const category of ['전공기초', '전공필수'] as const) {
      const p = report.slots[i].byCategory[category];
      const gap = p.required - p.earned;
      if (gap <= 0) continue;
      const available = slot.version.courses
        .filter((c) => c.category === category && !hasPassed(cur, passed, c.code))
        .reduce((a, c) => a + (cur.catalog.get(c.code)?.credits ?? 0), 0);
      total += Math.max(0, gap - available);
    }
  });
  return total;
}

function standingOf(cur: Curriculum, bundle: Bundle, student: Student, passed: ReadonlySet<string>): Standing {
  const report = evaluate(cur, bundle, student);
  return { majorRemaining: report.remaining.majorCredits, remaining: report.remaining.credits, unfillable: unfillableCredits(cur, bundle, report, passed) };
}

/** 앞쪽 값부터 작을수록 낫다: 채울 수 없는 학점 → 전공 남은 학점 → 전체 남은 학점 → 옮기는 과목 수 */
const score = (s: Standing, moves: number): number[] => [s.unfillable, s.majorRemaining, s.remaining, moves];
const better = (a: number[], b: number[]): boolean => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};

export function suggestReassignment(cur: Curriculum, student: Student): Reassignment {
  const bundle = selectBundle(cur, student);
  const passed = passedCodes(cur, student);
  const primary = bundle.slots.find((s) => s.role === 'primary');
  const secondary = bundle.slots.find((s) => s.role === 'secondary');
  const before = standingOf(cur, bundle, student, passed);
  const mdFormNeeded = student.additions.some((a) => a.type === 'md');
  const none: Reassignment = { movable: [], moves: [], before, after: before, improved: false, mdFormNeeded };
  if (!primary || !secondary) return none;

  const versionOf = { primary: primary.version, secondary: secondary.version };
  const movable: MovableCourse[] = [];
  // 다시 들은 과목은 마지막 기록만 본다(evaluate와 같은 규칙).
  for (const r of latestRecordsOf(cur, student.records)) {
    if ((r.area !== 'primary' && r.area !== 'secondary') || !isPassingGrade(r.grade)) continue;
    const otherRole: TrackRole = r.area === 'primary' ? 'secondary' : 'primary';
    const here = matchInVersion(cur, versionOf[r.area], r.code);
    const there = matchInVersion(cur, versionOf[otherRole], r.code);
    if (!here || !there) continue;
    movable.push({ code: r.code, credits: cur.catalog.get(r.code)?.credits ?? 0, current: { role: r.area, category: here.category }, other: { role: otherRole, category: there.category } });
  }
  if (movable.length === 0) return none;

  const withMoves = (flip: ReadonlySet<string>): Student => ({
    ...student,
    records: student.records.map((r) => {
      const m = flip.has(r.code) ? movable.find((x) => x.code === r.code) : undefined;
      return m && r.area === m.current.role ? { ...r, area: m.other.role } : r;
    }),
  });
  const evalFlip = (flip: ReadonlySet<string>) => standingOf(cur, bundle, withMoves(flip), passed);

  let best = { flip: new Set<string>(), standing: before };
  if (movable.length <= EXHAUSTIVE_LIMIT) {
    for (let mask = 1; mask < 1 << movable.length; mask++) {
      const flip = new Set(movable.filter((_, i) => mask & (1 << i)).map((m) => m.code));
      const standing = evalFlip(flip);
      if (better(score(standing, flip.size), score(best.standing, best.flip.size))) best = { flip, standing };
    }
  } else {
    // 과목이 많으면 한 과목씩 옮겨 보며 나아지는 동안만 계속한다.
    for (let improved = true; improved; ) {
      improved = false;
      for (const m of movable) {
        const flip = new Set(best.flip);
        if (flip.has(m.code)) flip.delete(m.code);
        else flip.add(m.code);
        const standing = evalFlip(flip);
        if (better(score(standing, flip.size), score(best.standing, best.flip.size))) {
          best = { flip, standing };
          improved = true;
        }
      }
    }
  }

  const moves: Move[] = movable
    .filter((m) => best.flip.has(m.code))
    .map((m) => ({ code: m.code, credits: m.credits, from: m.current.role, to: m.other.role, fromCategory: m.current.category, toCategory: m.other.category }));
  return { movable, moves, before, after: best.standing, improved: moves.length > 0, mdFormNeeded };
}
