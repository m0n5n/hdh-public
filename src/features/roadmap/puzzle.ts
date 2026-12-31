// 퍼즐 로드맵(D-078, 결정 91): 학기 하나가 조각 하나. 저장된 로드맵만 보고 맞춘 조각과 완성을 정한다.
// 새 계산은 없다. 넣을 과목은 tray.ts, 고를 과목은 board.ts buildPick, 졸업 판정과 고칠 점은 checkRoadmap · reviewRoadmap의 값이다.
import { simple } from '../../content/simple';
import { records } from '../../content/records';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { NORMAL_TERMS, termLabel } from '../../lib/engine';
import { checkRoadmap, confirmSlots, fillSlot, inSession, type PlanItem, type Roadmap, type RoadmapCheck, type RoadmapReview } from '../../lib/roadmap';
import { buildNext, buildPick, type BoardTerm, type BoardTone, type NeedBar, type NextIssue, type NextView } from './board';
import { buildReviewView, reviewOf } from './review';
import { buildTray, hasMissing, type TrayItem, type TrayView } from './tray';

const t = simple.road;

type PickInput = Parameters<typeof buildPick>[0];
export type PickOptions = Pick<PickInput, 'goalCodes' | 'goalWord' | 'style' | 'teachers'>;
interface Plan {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
}

export interface PuzzlePiece {
  term: number;
  /** "1학년 1학기" */
  label: string;
  /** 조각에 적는 짧은 이름 "1-1" */
  short: string;
  /** past 마친 학기 · running 지금 듣는 학기 · done 다 채운 학기 · todo 아직 */
  state: 'past' | 'running' | 'done' | 'todo';
  /** 넣을 추천 과목이나 고를 칸이 남은 학기 */
  open: boolean;
  /** 과목을 고를 수 있는 칸의 순서(그 학기 items 안) */
  slots: number[];
  aria: string;
}
export interface PuzzleView {
  pieces: PuzzlePiece[];
  done: number;
  total: number;
  /** 다음에 맞출 학기. 다 맞췄으면 null */
  next: number | null;
  /** "8조각 중 3조각 맞췄어요" */
  text: string;
}

const isSlot = (i: PlanItem) => i.kind === 'credits' && !i.practicum;
const isStudy = (i: PlanItem) => i.kind === 'course' || i.kind === 'credits' || i.kind === 'custom' || i.kind === 'overseas';

/**
 * 학기마다 조각 하나. 맞춘 조각 = 그 학기에 넣을 추천 과목도, 고르지 않은 칸도 남지 않은 학기.
 * 과목표에 고를 과목이 없는 칸(학과에 확인할 칸)은 학생이 채울 수 없어 남은 칸으로 세지 않는다. 비어 있는 학기는 다른 학기까지 다 맞았을 때만 맞춘 것으로 본다.
 */
export function buildPuzzle({ student, roadmap, cur, check, tray, pick = {} }: Plan & { check: RoadmapCheck; tray: TrayView | null; pick?: PickOptions }): PuzzleView {
  const current = student.completedTerms + 1;
  const running = inSession(student, roadmap);
  const itemsOf = (term: number) => roadmap.terms.find((x) => x.term === term)?.items ?? [];
  const last = Math.max(NORMAL_TERMS, ...roadmap.terms.map((x) => x.term), ...(tray?.terms.map((x) => x.term) ?? []));
  const rows = Array.from({ length: last }, (_, k) => {
    const term = k + 1;
    const fixed = term < current ? ('past' as const) : term === current && running ? ('running' as const) : null;
    const slots = fixed ? [] : itemsOf(term).flatMap((i, index) => (isSlot(i) && (buildPick({ student, roadmap, cur, check, ...pick }, term, index)?.choices.length ?? 0) > 0 ? [index] : []));
    const open = !fixed && (slots.length > 0 || !!tray?.terms.some((x) => x.term === term));
    return { term, fixed, slots, open, empty: !itemsOf(term).some(isStudy) };
  });
  const anyOpen = rows.some((r) => r.open);
  const pieces = rows.map(({ term, fixed, slots, open, empty }): PuzzlePiece => {
    const state = fixed ?? (open || (empty && anyOpen) ? 'todo' : 'done');
    const label = termLabel(term);
    const short = t.piece(Math.ceil(term / 2), term % 2 === 1 ? 1 : 2);
    return { term, label, short, state, open, slots, aria: t.pieceAria(short, label, t.pieceState[state]) };
  });
  const done = pieces.filter((p) => p.state !== 'todo').length;
  return { pieces, done, total: pieces.length, next: pieces.find((p) => p.open)?.term ?? null, text: t.puzzle(pieces.length, done) };
}

export interface GuideTerm {
  term: number;
  label: string;
  /** "6개 중 2개 넣음" */
  count: string;
  /** 이미 로드맵에 있는 과목과 칸. pinned: 필수 교양이라 고를 것이 없다. 맨 위에 둔다 */
  put: { index: number; name: string; pinned: boolean }[];
  /** 아직 넣지 않은 추천: 선필교 → 전공 → 일반선택. note는 이름 아래 한 줄 */
  items: { item: TrayItem; note: string | null }[];
}

/** 1학년에게 늘 펼쳐 두는 4년 추천(D-088): 넣은 과목 + 넣을 추천(tray). 다른 과목을 넣으면 남은 추천도 그에 맞게 바뀐다. 2학년부터와 다 짠 로드맵은 null */
export function buildGuide(student: Pick<Student, 'completedTerms'>, terms: readonly BoardTerm[], tray: TrayView | null): GuideTerm[] | null {
  if (student.completedTerms > 1 || !tray) return null;
  return terms
    .filter((x) => !x.past)
    .map((x) => {
      const order = (i: TrayItem) => (i.need === 'liberal' ? 0 : i.need === 'free' ? 2 : 1);
      const items = [...(tray.terms.find((y) => y.term === x.term)?.items ?? [])]
        .sort((a, b) => order(a) - order(b))
        .map((item) => ({ item, note: item.kind ?? (item.slot ? (item.rest.item.kind === 'credits' && item.rest.item.liberalArea ? t.guide.area : t.guide.slot) : null) }));
      const put = x.cells.map((c) => ({ index: c.index, name: c.name, pinned: c.tag === records.liberal.required })).sort((a, b) => Number(b.pinned) - Number(a.pinned));
      return { term: x.term, label: x.label, count: t.guide.count(x.cells.length, x.cells.length + items.length), put, items };
    });
}

export interface NeedLeft {
  id: string;
  tone: BoardTone;
  name: string;
  /** 전공은 이수구분마다, 교양 · 일반선택은 하나 */
  items: { id: string; /** 휴대폰은 "필수", PC는 앞에 "전공"을 붙인다 */ prefix: string; name: string | null; short: number; unit: string; text: string; done: boolean }[];
}

/** 퍼즐 옆 "더 넣을 학점"(D-087): 전체 보기의 막대(needBars)와 같은 값에서 모자란 만큼만. 기초는 필요한 전공만 적는다 */
export function buildNeedLeft(bars: readonly NeedBar[]): NeedLeft[] {
  const item = (id: string, name: string | null, short: number) => ({ id, prefix: name ? t.needs.prefix : '', name, short, unit: t.needs.unit, text: short > 0 ? t.needs.credits(short) : t.needs.done, done: short <= 0 });
  return bars.map((x) => ({
    id: x.id,
    tone: x.tone,
    name: x.name,
    items: x.kinds.length > 0 ? x.kinds.filter((k) => k.required > 0 || k.short > 0).map((k) => item(k.name, k.name.slice(t.needs.prefix.length), k.short)) : [item(x.id, null, Math.max(0, x.required - x.fixed))],
  }));
}

/** 맞춘 학기에 더 넣을 수 있는 학점: "지금 12학점 · 6학점 더 넣을 수 있어요" */
export function termRoom(check: Pick<RoadmapCheck, 'terms'>, term: number): string | null {
  const x = check.terms.find((y) => y.term === term);
  if (!x) return null;
  return x.creditCap > x.credits ? t.room(x.credits, x.creditCap - x.credits) : t.noRoom(x.credits);
}

/** "다음 학기 맞추기"로 갈 학기: 보고 있는 학기 뒤에서 먼저 찾고, 없으면 앞에 남은 학기 */
export const nextPiece = (view: PuzzleView, from: number): number | null => view.pieces.find((p) => p.open && p.term > from)?.term ?? view.pieces.find((p) => p.open && p.term !== from)?.term ?? null;

/** 졸업까지 모자란 정도: 졸업 학기와 자리마다 모자란 학점 · 영역. 하나라도 늘면 나빠진 것이다 */
const lacks = (c: RoadmapCheck): number[] => {
  const s = c.shortfall;
  return [c.graduationTerm ?? Number.MAX_SAFE_INTEGER, s?.credits ?? 0, (s?.units ?? []).reduce((n, u) => n + u.credits + u.missingRequired.length, 0), s?.liberal ?? 0, s?.liberalAreas ?? 0, s?.free ?? 0];
};

interface Put {
  next: Roadmap;
  check: RoadmapCheck;
}

/**
 * 그 학기의 고르지 않은 칸을 과목 고르기 창의 순서로 채운다. 넣어도 졸업이 늦어지거나 모자란 것이 늘지 않는 첫 과목이다
 * (예: 인문 영역을 채울 칸에 이미 넣은 영역의 과목이 들어가지 않게). 고를 과목이 없는 칸은 그대로 둔다
 */
export function pickSlots({ student, roadmap, cur }: Plan, term: number, options: PickOptions = {}): Roadmap {
  let r = roadmap;
  let check = checkRoadmap(student, r, cur);
  // 고를 과목이 없던 칸(채우면 남은 칸은 새 값이 되어 다시 본다)
  const stuck = new Set<PlanItem>();
  for (;;) {
    const items = r.terms.find((x) => x.term === term)?.items ?? [];
    const before = lacks(check);
    const worse = (c: RoadmapCheck) => lacks(c).some((n, x) => n > before[x]);
    // 큰 칸부터, 나빠지지 않는 과목이 있는 칸부터 채운다. 작은 칸(1학점)에 3학점 과목을 먼저 넣으면 옆 영역의 칸이 깎여 그 영역이 빌 수 있다(D-079)
    const order = items.flatMap((i, index) => (i.kind === 'credits' && isSlot(i) && !stuck.has(i) ? [{ index, credits: i.credits }] : [])).sort((a, b) => b.credits - a.credits || a.index - b.index);
    let pick: Put | null = null;
    let first: Put | null = null;
    for (const { index } of order) {
      if (pick) break;
      const choices = buildPick({ student, roadmap: r, cur, check, ...options }, term, index)?.choices ?? [];
      if (choices.length === 0) stuck.add(items[index]);
      for (const c of choices) {
        const next = fillSlot(r, term, index, c.code, cur);
        const put: Put = { next, check: checkRoadmap(student, next, cur) };
        first ??= put;
        if (worse(put.check)) continue;
        pick = put;
        break;
      }
    }
    // 어느 칸을 채워도 나빠지면 첫 칸의 맨 위 과목. 고를 과목이 있는 칸이 없으면 끝
    pick ??= first;
    if (!pick) return r;
    r = pick.next;
    check = pick.check;
  }
}

export interface Finish {
  /** 조각을 다 맞췄고 졸업요건이 차고 고쳐야 할 점이 없다 */
  complete: boolean;
  /** 조각은 다 맞췄는데 아직 고칠 점 하나 */
  issue: NextIssue | null;
  /** 과목표에 고를 과목이 없어 학과에 확인할 칸 수. 완성을 막지 않는다 */
  confirm: number;
  /** 완성을 막지 않는 확인할 것(학과에 확인할 과목, 살펴볼 점) */
  note: string | null;
}

/** 진로 준비와 신청 마감은 로드맵이 틀린 것이 아니라 완성 화면에 적지 않는다(홈의 할 일이 알린다) */
const NOT_ROADMAP = new Set(['goal', 'deadline']);

export function buildFinish({ puzzle, check, review, next }: { puzzle: PuzzleView; check: RoadmapCheck; review: RoadmapReview; next: NextView }): Finish {
  const issues = next.issues.filter((i) => !NOT_ROADMAP.has(i.id));
  const confirm = confirmSlots(check);
  if (puzzle.done < puzzle.total) return { complete: false, issue: null, confirm: 0, note: null };
  const must = new Set<string>(review.items.filter((i) => i.status === 'fix').map((i) => i.id));
  const total = check.projected?.report.total;
  const complete = check.complete && !!total && total.earned >= total.required && must.size === 0;
  if (complete) {
    // 학생이 채울 수 없는 칸은 "고르지 않은 칸"이라고 하지 않는다
    const open = review.items.find((i) => i.id === 'open');
    const onlyConfirm = open?.id === 'open' && open.slots <= confirm.length;
    const note = confirm.length > 0 ? t.confirm(confirm.length, confirm.reduce((n, x) => n + x.credits, 0)) : null;
    return { complete, issue: null, confirm: confirm.length, note: note ?? issues.find((i) => !(onlyConfirm && i.id === 'open'))?.text ?? null };
  }
  const fixes = issues.filter((i) => must.has(i.id) || i.id.startsWith('problem-') || i.id === 'graduation');
  // 바로 고칠 수 있는 것부터
  return { complete, issue: fixes.find((i) => i.action) ?? fixes[0] ?? issues[0] ?? null, confirm: 0, note: null };
}

/** 로드맵 화면 밖(홈)에서 완성했는지. 로드맵 화면과 같은 함수로 센다 */
export function roadmapComplete({ student, roadmap, cur, check }: Plan & { check: RoadmapCheck }): boolean {
  if (!check.complete) return false;
  const tray = hasMissing(roadmap, check) ? buildTray({ student, roadmap, cur, goalCodes: new Set() }) : null;
  const puzzle = buildPuzzle({ student, roadmap, cur, check, tray });
  if (puzzle.done < puzzle.total) return false;
  const review = reviewOf({ student, roadmap, cur, check });
  const next = buildNext({ roadmap, cur, check, review, view: buildReviewView(review, cur), notices: [], current: student.completedTerms + 1 });
  return buildFinish({ puzzle, check, review, next }).complete;
}
