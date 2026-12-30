// 트랙 추천(AL-1): 점수를 손으로 적지 않고 이수 기록 · 과목표 · 직무 대응표에서 센다. 문장은 만들지 않는다.
// - 이수 연계: 그 트랙 전공으로 인정되는 학점 / 채워야 할 전공 학점(판정 모듈 assess, 이번 학기 수강 중 포함 = docs/decisions.md 42)
// - 학업 성취: 그 트랙 과목표에 있는 과목의 실제 성적 평균(학점 가중). 성적이 나온 과목이 없으면 항목을 뺀다
// - 진로 일치: 목표 직무의 찾는 낱말이 이름에 들어 있는 전공 과목의 비율. 목표가 없으면 항목을 뺀다
// - 졸업 영향: (졸업학점 − 남은 학점) / 졸업학점 × 8학기 / 졸업 학기. 남은 학점과 졸업 학기는 트랙 바꾸면?(checkChange)과 같은 값
// 새 트랙은 "제2트랙을 그 트랙으로 바꾸면"으로 센다. 신청 조건도 checkChange 그대로다.
import { matchInVersion, nearestUnitVersion, BundleError, inYears, type Curriculum } from '../curriculum/load';
import type { SlotRole, Student, Unit } from '../curriculum/schema';
import { NORMAL_TERMS } from '../engine/graduation';
import { GRADE_POINT, latestRecordsOf } from '../engine/evaluate';
import { assess } from '../engine/assess';
import { checkChange, type ChangeVerdict } from '../change';
import { autoPlan, pickPlan } from '../roadmap/auto-plan';
import { withInProgress, type InProgressCourse } from '../roadmap/inprogress';

export const REC_KEYS = ['linked', 'grade', 'career', 'graduation'] as const;
export type RecKey = (typeof REC_KEYS)[number];
export type RecWeights = Record<RecKey, number>;
/** 처음 비중(HDH가 정한 값, 학교 기준이 아니다). 화면에서 바꿀 수 있다 */
export const REC_WEIGHTS: RecWeights = { linked: 30, grade: 25, career: 30, graduation: 15 };
/** 성적이 나온 전공 과목이 이보다 적으면 순위를 매기지 않는다(비교할 기록이 거의 없음) */
export const REC_MIN_COURSES = 3;
/** 다른 학부 트랙은 목표 직무와 맞는 과목 비율이 높은 순으로 이만큼만 */
export const REC_OTHERS = 3;
const GRADE_MAX = 4.5;

export interface TrackCandidate {
  unitId: string;
  /** 지금 듣는(1학년이면 희망하는) 자리. 새 후보면 null */
  role: Extract<SlotRole, 'primary' | 'secondary'> | null;
  /** 학생이 바꾸려고 마음먹은 전공(Student.plannedChange) */
  planned: boolean;
  /** 소속 학부의 트랙인지 */
  home: boolean;
  /** 새 후보의 신청 판정. 지금 트랙이면 null */
  verdict: ChangeVerdict | null;
  linked: { earned: number; required: number; pending: number };
  grade: { average: number; courses: number } | null;
  career: { matched: number; total: number } | null;
  /** 남은 학점과 졸업 학기(지금 → 이 트랙으로 바꾸면). 지금 트랙이면 두 값이 같다 */
  graduation: { remainingBefore: number; remaining: number; termBefore: number; term: number; totalCredits: number };
}

export interface StarterTrack {
  unitId: string;
  role: TrackCandidate['role'];
  career: TrackCandidate['career'];
  /** 아직 듣지 않은 전공기초 */
  basics: string[];
}

export type Recommendation =
  | { kind: 'ranked'; candidates: TrackCandidate[] }
  /** 기록이 거의 없음: 순위 대신 목표 직무와 맞는 트랙과 전공기초 */
  | { kind: 'starter'; tracks: StarterTrack[]; hasGoal: boolean };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const versionOf = (unit: Unit, student: Student) => nearestUnitVersion(unit, student.admissionYear).version;

/** 목표 직무의 찾는 낱말이 이름에 들어 있는 전공 과목 수. 낱말이 없으면(목표 없음) null */
export function careerMatch(cur: Curriculum, student: Student, unit: Unit, keywords: readonly string[] | null): TrackCandidate['career'] {
  if (!keywords || keywords.length === 0) return null;
  const courses = versionOf(unit, student).courses;
  const words = keywords.map(norm);
  return { matched: courses.filter((c) => words.some((w) => norm(cur.catalog.get(c.code)?.name ?? '').includes(w))).length, total: courses.length };
}

const ratio = (c: TrackCandidate['career']) => (c && c.total > 0 ? c.matched / c.total : 0);

/** 그 트랙 과목표에 있는 과목 가운데 성적(P 제외)이 나온 과목 */
function gradedIn(cur: Curriculum, student: Student, unit: Unit) {
  const version = versionOf(unit, student);
  return latestRecordsOf(cur, student.records).flatMap((r) => {
    const point = GRADE_POINT[r.grade];
    const credits = cur.catalog.get(r.code)?.credits ?? 0;
    return point === null || credits === 0 || !matchInVersion(cur, version, r.code) ? [] : [{ code: r.code, credits, point }];
  });
}

function averageOf(rows: ReturnType<typeof gradedIn>): TrackCandidate['grade'] {
  if (rows.length === 0) return null;
  const credits = rows.reduce((a, r) => a + r.credits, 0);
  return { average: rows.reduce((a, r) => a + r.point * r.credits, 0) / credits, courses: rows.length };
}

export interface PartnerFit {
  unitId: string;
  /** 이미 들은 과목 가운데 그 과목표에 있는 학점 */
  taken: number;
  /** 내 전공 과목표와 겹치는 과목 수 */
  shared: number;
  career: TrackCandidate['career'];
}
/**
 * 내 전공에 더할 만한 것(D-079, 전공 설계): 이미 들은 학점 → 목표 직무와 맞는 과목 비율 → 내 전공과 겹치는 과목 수가 많은 순. 셋 다 없으면 권하지 않는다.
 * units: 살펴볼 전공이나 마이크로디그리. 점수를 만들지 않고 과목표에서 센 값으로만 순서를 정한다(같으면 단위 id 순)
 */
export function partnerFits(student: Student, cur: Curriculum, units: readonly Unit[], keywords: readonly string[] | null): PartnerFit[] {
  const mine = [student.slots.primary, student.slots.secondary, student.slots.minor].flatMap((id) => (id && cur.units.get(id) ? versionOf(cur.units.get(id)!, student).courses.map((c) => c.code) : []));
  const passed = latestRecordsOf(cur, student.records).filter((r) => GRADE_POINT[r.grade] !== 0);
  return units
    .map((u): PartnerFit => {
      const version = versionOf(u, student);
      return {
        unitId: u.id,
        taken: passed.reduce((n, r) => n + (matchInVersion(cur, version, r.code) ? (cur.catalog.get(r.code)?.credits ?? 0) : 0), 0),
        shared: new Set(mine.filter((code) => matchInVersion(cur, version, code))).size,
        career: careerMatch(cur, student, u, keywords),
      };
    })
    .filter((f) => f.taken > 0 || f.shared > 0 || ratio(f.career) > 0)
    .sort((a, b) => b.taken - a.taken || ratio(b.career) - ratio(a.career) || b.shared - a.shared || a.unitId.localeCompare(b.unitId));
}

/** 살펴볼 트랙: 지금 트랙 → 바꾸려는 전공 → 소속 학부의 트랙 → 목표 직무와 맞는 다른 학부 트랙 */
function candidateUnits(cur: Curriculum, student: Student, keywords: readonly string[] | null, exclude: ReadonlySet<string>): Unit[] {
  const tracks = [...cur.units.values()].filter((u) => u.kind === 'track' && !exclude.has(u.id));
  const others = tracks
    .filter((u) => u.affiliation !== student.affiliation)
    .map((u) => ({ u, r: ratio(careerMatch(cur, student, u, keywords)) }))
    .filter((x) => x.r > 0)
    .sort((a, b) => b.r - a.r || a.u.id.localeCompare(b.u.id))
    .slice(0, REC_OTHERS)
    .map((x) => x.u);
  const picked = [student.slots.primary, student.slots.secondary, student.plannedChange?.to].flatMap((id) => (id && cur.units.get(id) ? [cur.units.get(id)!] : []));
  return [...new Set([...picked, ...tracks.filter((u) => u.affiliation === student.affiliation), ...others])];
}

const roleOf = (student: Student, id: string): TrackCandidate['role'] => (student.slots.primary === id ? 'primary' : student.slots.secondary === id ? 'secondary' : null);

/**
 * keywords: 목표 직무의 찾는 낱말(src/data/career/jobs.json). 목표가 없으면 null.
 * exclude: 새로 권하지 않을 단위(학교 시간표에 전공으로 나오지 않는 트랙). 지금 듣는 트랙은 빼지 않는다
 */
export function recommendTracks(student: Student, cur: Curriculum, opts: { keywords: readonly string[] | null; inProgress?: InProgressCourse[]; exclude?: ReadonlySet<string> }): Recommendation {
  const { keywords } = opts;
  const inProgress = opts.inProgress ?? [];
  const units = candidateUnits(cur, student, keywords, opts.exclude ?? new Set());
  const major = new Set(units.flatMap((u) => gradedIn(cur, student, u).map((r) => r.code)));
  if (major.size < REC_MIN_COURSES) {
    const hasGoal = !!keywords && keywords.length > 0;
    const passed = new Set(student.records.map((r) => r.code));
    const list = units.map((u): StarterTrack => ({
      unitId: u.id,
      role: roleOf(student, u.id),
      career: careerMatch(cur, student, u, keywords),
      basics: versionOf(u, student).courses.filter((c) => c.category === '전공기초' && !passed.has(c.code)).map((c) => c.code),
    }));
    // 목표가 있으면 맞는 과목 비율 순, 없으면 희망 트랙 → 소속 학부 순서 그대로
    const sorted = hasGoal ? list.filter((t) => ratio(t.career) > 0).sort((a, b) => ratio(b.career) - ratio(a.career)) : list;
    return { kind: 'starter', tracks: sorted.slice(0, 3), hasGoal };
  }

  const done = withInProgress(student, inProgress, cur);
  const now = assess(done, cur).report;
  const totalCredits = cur.commons.find((c) => inYears(c.years, student.admissionYear))!.totalCredits;
  const termNow = pickPlan(autoPlan(done, cur)).plan.verdict.graduation.term;
  const candidates = units.flatMap((u): TrackCandidate[] => {
    const role = roleOf(student, u.id);
    const base = {
      unitId: u.id,
      role,
      planned: student.plannedChange?.to === u.id,
      home: u.affiliation === student.affiliation,
      grade: averageOf(gradedIn(cur, student, u)),
      career: careerMatch(cur, student, u, keywords),
    };
    if (role) {
      const slot = now.slots.find((s) => s.role === role);
      if (!slot) return [];
      return [{ ...base, verdict: null, linked: { earned: slot.earned, required: slot.required, pending: 0 }, graduation: { remainingBefore: now.remaining.credits, remaining: now.remaining.credits, termBefore: termNow, term: termNow, totalCredits } }];
    }
    try {
      const c = checkChange(student, { type: 'slot', role: 'secondary', unit: u.id }, cur, { inProgress });
      const slot = c.after?.report.slots.find((s) => s.role === 'secondary');
      if (!c.after || !c.graduation || !c.credits || !slot) return [];
      return [
        {
          ...base,
          verdict: c.verdict,
          linked: { earned: slot.earned, required: slot.required, pending: c.credits.pendingCredits },
          graduation: { remainingBefore: now.remaining.credits, remaining: c.after.report.remaining.credits, termBefore: c.graduation.before, term: c.graduation.after, totalCredits },
        },
      ];
    } catch (e) {
      if (e instanceof BundleError) return [];
      throw e;
    }
  });
  return { kind: 'ranked', candidates };
}

/** 항목마다 0~1. 근거가 없는 항목은 null(비중을 나머지에 나눈다) */
export function itemRatios(c: TrackCandidate): Record<RecKey, number | null> {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  return {
    linked: c.linked.required > 0 ? clamp(c.linked.earned / c.linked.required) : null,
    grade: c.grade ? clamp(c.grade.average / GRADE_MAX) : null,
    career: c.career ? ratio(c.career) : null,
    graduation: clamp(((c.graduation.totalCredits - c.graduation.remaining) / c.graduation.totalCredits) * (NORMAL_TERMS / Math.max(NORMAL_TERMS, c.graduation.term))),
  };
}

/** 비중을 곱한 100점 점수. 뺀 항목의 비중은 남은 항목끼리 다시 나눈다. 비중이 모두 0이면 남은 항목을 똑같이 본다 */
export function scoreOf(c: TrackCandidate, weights: RecWeights = REC_WEIGHTS): number {
  const r = itemRatios(c);
  const keys = REC_KEYS.filter((k) => r[k] !== null);
  const sum = keys.reduce((a, k) => a + weights[k], 0);
  const w = (k: RecKey) => (sum > 0 ? weights[k] / sum : 1 / keys.length);
  return Math.round(keys.reduce((a, k) => a + r[k]! * w(k), 0) * 100);
}

/** 점수 높은 순. 같으면 지금 트랙 먼저, 그다음 단위 id 순(같은 입력이면 같은 순서) */
export function rankTracks(candidates: readonly TrackCandidate[], weights: RecWeights = REC_WEIGHTS): (TrackCandidate & { score: number })[] {
  return candidates
    .map((c) => ({ ...c, score: scoreOf(c, weights) }))
    .sort((a, b) => b.score - a.score || Number(!!b.role) - Number(!!a.role) || a.unitId.localeCompare(b.unitId));
}
