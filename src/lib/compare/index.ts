// "만약에" 비교함(M-3): 흩어져 있던 "바꾸면 어떻게 돼?" 계산을 하나의 데이터 모양으로 묶는다.
// 판(plan variant) = 지금 로드맵(또는 남겨 둔 로드맵) + 바꾼 것 목록. 바꾼 것 하나는 기존 화면이 쓰던 함수 하나로 로드맵을 바꾼다.
//   트랙 변경·부전공·제3트랙·MD 더하기 → lib/change(changedStudent, 트랙 바꾸면?)와 lib/roadmap rebaseRoadmap·draftPlan
//   휴학 → compareLeave(휴학 타임머신) · 교환학생 → withExchangeTerm, 현장실습 → withPracticumTerm(졸업장 "이렇게 바꾸면?")
//   계절학기·학점교류·K-MOOC → 직접 입력 과목(학점 출처, K-1) · 과목 옮기기 → withCourse
// 판의 숫자는 checkRoadmap·criticalPath·diplomaPreview·graduationOutlook 결과 그대로다. 새 계산 규칙을 만들지 않는다.
// 문장은 만들지 않는다(features/compare/viewModel.ts가 content/ko.ts로).
import { z } from 'zod';
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { changeCreditsOf, changedStudent, graduationOutlook, type ChangeRequest, type GraduationOutlook } from '../change';
import {
  ADVISORY_PROBLEMS,
  compareLeave,
  criticalPath,
  diplomaPreview,
  draftPlan,
  inProgressOf,
  LEAVE_KINDS,
  newExchangeItem,
  newKmoocItem,
  nextCustomId,
  rebaseRoadmap,
  RoadmapSchema,
  seasonAfter,
  withCourse,
  withExchangeTerm,
  withInProgress,
  withPracticumTerm,
  type CriticalPath,
  type DiplomaPreview,
  type LeaveCalendarEvent,
  type PlanItem,
  type Roadmap,
  type RoadmapCheck,
} from '../roadmap';

/** 한 번에 나란히 보는 판 수 */
export const MAX_SIDE_BY_SIDE = 3;
/** 브라우저에 저장해 두는 판 수(내가 정한 값) */
export const MAX_VARIANTS = 8;

const term = z.number().int().min(1).max(12);
const ChangeRequestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('slot'), role: z.enum(['primary', 'secondary', 'minor']), unit: z.string() }),
  z.object({ type: z.literal('add'), addition: z.enum(['minor', 'md']), unit: z.string() }),
]);

/** 바꾼 것 하나 */
export const TweakSchema = z.discriminatedUnion('kind', [
  /** 트랙(전공) 바꾸기, 부전공·마이크로디그리 더하기, 비어 있던 자리(제3트랙·다전공) 채우기 */
  z.object({ kind: z.literal('change'), request: ChangeRequestSchema }),
  /** 휴학(휴학 타임머신과 같은 입력). start는 달력 학기(2027-1) */
  z.object({ kind: z.literal('leave'), leave: z.enum(LEAVE_KINDS as unknown as [string, ...string[]]), start: z.string().regex(/^\d{4}-[12]$/), terms: z.number().int().min(1).max(6) }),
  /** 본교 계절학기 과목(term번째 학기 뒤 방학). 과목을 정하지 않은 학점 칸으로 넣는다 */
  z.object({ kind: z.literal('seasonal'), term, credits: z.number().int().min(1).max(6), area: z.enum(['free', 'liberal']) }),
  /** 타대학 학점교류(season이면 그 학기 뒤 계절학기). 인정은 일반선택(전공 인정은 학과 승인 뒤) */
  z.object({ kind: z.literal('exchange'), term, credits: z.number().int().min(1).max(9), season: z.boolean() }),
  /** K-MOOC 강좌(학기 한도 밖, 자율교양) */
  z.object({ kind: z.literal('kmooc'), term, credits: z.number().int().min(1).max(3) }),
  /** 교환·방문학생 한 학기(졸업장 미리보기 "교환학생 한 학기 넣으면?"과 같은 계산) */
  z.object({ kind: z.literal('study-abroad') }),
  /** 현장실습 과정 하나(졸업장 미리보기 "현장실습 넣으면?"과 같은 계산) */
  z.object({ kind: z.literal('practicum'), id: z.string().default('domestic-4m') }),
  /** 계획한 과목을 다른 학기로 옮기기 */
  z.object({ kind: z.literal('move-course'), code: z.string(), to: term }),
]);
export type Tweak = z.infer<typeof TweakSchema>;
export type TweakKind = Tweak['kind'];
export const TWEAK_KINDS: readonly TweakKind[] = ['change', 'leave', 'seasonal', 'exchange', 'kmooc', 'study-abroad', 'practicum', 'move-course'];

export const PlanVariantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(40),
  tweaks: z.array(TweakSchema).max(8),
  /** 있으면 지금 로드맵 대신 이 로드맵에 바꾼 것을 더한다("이 판을 내 로드맵으로" 할 때 남겨 둔 예전 로드맵) */
  base: RoadmapSchema.optional(),
});
export type PlanVariant = z.infer<typeof PlanVariantSchema>;

/** 바꾼 것을 넣은 결과. 넣을 수 없으면(넣을 학기가 없음, 옮길 과목이 없음 등) 로드맵은 그대로 두고 까닭을 남긴다 */
export type TweakOutcome =
  | { kind: TweakKind; applied: true; term: number | null }
  | { kind: TweakKind; applied: false; reason: 'no-term' | 'no-course' | 'past-term' | 'bad-unit' | 'leave-not-calculated' };

/**
 * 로드맵의 조합(roadmap.slots·additions)을 적용하고, 학생 조합과 다른 자리는 트랙 바꾸면?과 같은 가정(일반선택으로 들은
 * 새 전공 과목을 새 전공으로 센다, changedStudent)으로 기록을 옮긴 학생. 조합이 같으면 학생 그대로.
 */
export function variantStudent(student: Student, roadmap: Pick<Roadmap, 'slots' | 'additions'>, cur: Curriculum): Student {
  let s = student;
  for (const role of ['primary', 'secondary', 'minor'] as const) {
    const unit = roadmap.slots[role];
    if (unit && unit !== s.slots[role] && cur.units.has(unit)) s = changedStudent(s, { type: 'slot', role, unit }, cur);
  }
  for (const a of roadmap.additions) {
    if (!s.additions.some((x) => x.unit === a.unit) && cur.units.has(a.unit)) s = changedStudent(s, { type: 'add', addition: a.type, unit: a.unit }, cur);
  }
  return s;
}

const futureOf = (student: Pick<Student, 'completedTerms'>, roadmap: Roadmap, keepCurrent: boolean) =>
  roadmap.terms.filter((t) => t.term <= student.completedTerms || (keepCurrent && t.term === student.completedTerms + 1));

/**
 * 트랙 바꾸기·전공 더하기: 조합을 바꾸고(이번 학기 수강 중 과목은 새 과목표에 맞춰 자리를 옮김, rebaseRoadmap),
 * 다음 학기부터는 새 조합의 초안(draftPlan)으로 다시 짠다. 트랙 바꾸면? 화면의 "졸업 내비(초안)" 줄과 같은 계산이다.
 */
function applyChange(student: Student, roadmap: Roadmap, request: ChangeRequest, cur: Curriculum): Roadmap {
  const combined: Roadmap =
    request.type === 'slot' && request.role !== 'minor'
      ? rebaseRoadmap(student, roadmap, cur, request.role, request.unit).roadmap
      : request.type === 'slot'
        ? { ...roadmap, slots: { ...roadmap.slots, minor: request.unit } }
      : { ...roadmap, additions: [...roadmap.additions.filter((a) => a.unit !== request.unit), { type: request.addition, unit: request.unit }] };
  const s = variantStudent(student, combined, cur);
  const inProgress = inProgressOf(s, combined);
  const draft = draftPlan(inProgress.length > 0 ? withInProgress(s, inProgress, cur) : s, cur);
  return { ...combined, terms: [...futureOf(s, combined, inProgress.length > 0), ...draft.terms].sort((a, b) => a.term - b.term) };
}

const addItem = (roadmap: Roadmap, t: number, item: PlanItem): Roadmap =>
  roadmap.terms.some((x) => x.term === t)
    ? { ...roadmap, terms: roadmap.terms.map((x) => (x.term === t ? { ...x, items: [...x.items, item] } : x)) }
    : { ...roadmap, terms: [...roadmap.terms, { term: t, items: [item] }].sort((a, b) => a.term - b.term) };

export interface ApplyContext {
  /** 학사일정(휴학 타임머신의 개강일·신청 기간) */
  events?: LeaveCalendarEvent[];
}

/** 바꾼 것 하나를 로드맵에 넣는다. 원본은 바꾸지 않는다 */
export function applyTweak(student: Student, roadmap: Roadmap, tweak: Tweak, cur: Curriculum, ctx: ApplyContext = {}): { roadmap: Roadmap; outcome: TweakOutcome } {
  const s = variantStudent(student, roadmap, cur);
  const skip = (reason: Extract<TweakOutcome, { applied: false }>['reason']) => ({ roadmap, outcome: { kind: tweak.kind, applied: false as const, reason } });
  const done = (r: Roadmap, t: number | null) => ({ roadmap: r, outcome: { kind: tweak.kind, applied: true as const, term: t } });
  const future = (t: number) => t > s.completedTerms;
  switch (tweak.kind) {
    case 'change':
      if (!cur.units.has(tweak.request.unit)) return skip('bad-unit');
      return done(applyChange(student, roadmap, tweak.request, cur), null);
    case 'leave': {
      const cmp = compareLeave(s, roadmap, cur, { kind: tweak.leave as (typeof LEAVE_KINDS)[number], start: tweak.start, terms: tweak.terms }, ctx.events ?? []);
      return cmp.calculated ? done(cmp.after.roadmap, cmp.afterTerm) : skip('leave-not-calculated');
    }
    case 'seasonal': {
      if (!future(tweak.term)) return skip('past-term');
      const item: PlanItem = {
        kind: 'custom',
        id: nextCustomId(roadmap, 'seasonal', tweak.term),
        name: '계절학기 과목',
        credits: tweak.credits,
        source: 'regular',
        recognition: tweak.area,
        majorApproved: false,
        slot: 'primary',
        season: seasonAfter(s, tweak.term),
        status: 'planned',
      };
      return done(addItem(roadmap, tweak.term, item), tweak.term);
    }
    case 'exchange': {
      if (!future(tweak.term)) return skip('past-term');
      const item = newExchangeItem(roadmap, tweak.term, { name: '학점교류 과목', credits: tweak.credits, partner: '', ...(tweak.season ? { season: seasonAfter(s, tweak.term) } : {}) });
      return done(addItem(roadmap, tweak.term, item), tweak.term);
    }
    case 'kmooc': {
      if (!future(tweak.term)) return skip('past-term');
      return done(addItem(roadmap, tweak.term, newKmoocItem(roadmap, tweak.term, { name: 'K-MOOC 강좌', credits: tweak.credits })), tweak.term);
    }
    case 'study-abroad': {
      const v = withExchangeTerm(s, roadmap, cur);
      return v ? done(v.roadmap, v.term) : skip('no-term');
    }
    case 'practicum': {
      const v = withPracticumTerm(s, roadmap, cur, tweak.id);
      return v ? done(v.roadmap, v.term) : skip('no-term');
    }
    case 'move-course': {
      if (!future(tweak.to)) return skip('past-term');
      const from = roadmap.terms.find((t) => future(t.term) && t.items.some((i) => i.kind === 'course' && i.code === tweak.code && i.status === 'planned'));
      const item = from?.items.find((i): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.code === tweak.code && i.status === 'planned');
      if (!from || !item) return skip('no-course');
      if (from.term === tweak.to) return done(roadmap, tweak.to);
      const removed: Roadmap = { ...roadmap, terms: roadmap.terms.map((t) => (t.term === from.term ? { ...t, items: t.items.filter((i) => i !== item) } : t)) };
      return done(withCourse(removed, tweak.to, item.code, item.area), tweak.to);
    }
  }
}

/** 판의 로드맵: 바탕 로드맵에 바꾼 것을 차례로 넣는다. 전공 조합을 바꾸는 것(change)을 먼저 넣는다(다음 학기부터 새 조합 초안으로 다시 짜므로) */
export function applyVariant(student: Student, current: Roadmap, variant: PlanVariant, cur: Curriculum, ctx: ApplyContext = {}): { roadmap: Roadmap; outcomes: TweakOutcome[] } {
  const ordered = [...variant.tweaks.filter((t) => t.kind === 'change'), ...variant.tweaks.filter((t) => t.kind !== 'change')];
  let roadmap = variant.base ? { ...variant.base, id: current.id, title: current.title, representative: current.representative } : current;
  const outcomes: TweakOutcome[] = [];
  for (const t of ordered) {
    const r = applyTweak(student, roadmap, t, cur, ctx);
    roadmap = r.roadmap;
    outcomes.push(r.outcome);
  }
  return { roadmap, outcomes };
}

/** 판 하나를 셌을 때 화면이 쓰는 값 */
export interface VariantMetrics {
  combinationError: string | null;
  /** 계획대로면 졸업하는 학기(졸업 내비 criticalPath) */
  graduation: CriticalPath['graduation'];
  /** 졸업장 미리보기의 결과(graduate 졸업, complete 수료, short 요건이 남음) */
  outcome: DiplomaPreview['outcome'];
  /** 이번 학기 수강 중 과목을 마쳤다고 볼 때 학점만 본 졸업 가능 여부(트랙 바꾸면?과 같은 계산) */
  outlook: GraduationOutlook | null;
  /** 전공 조합을 바꾸는 판이면 자리가 움직이는 학점(트랙 바꾸면? · 상담 카드와 같은 함수). 바꾸지 않으면 null */
  moved: { pendingCredits: number; convertedCredits: number } | null;
  /** 계획을 모두 마쳤을 때 */
  total: { earned: number; required: number };
  units: { role: string; unitId: string; unitName: string; earned: number; required: number }[];
  liberal: { earned: number; required: number };
  free: { earned: number; required: number };
  /** 계획을 마쳐도 모자란 학점 */
  shortfall: number;
  /** 다음 학기부터 졸업 학기까지 학기별 학점(한도 안, 한도 밖 K-MOOC, 계절학기) */
  loads: { term: number; credits: number; cap: number; outside: number; seasonal: number }[];
  /** 계획을 마쳤을 때 비교과 인정 포인트와 졸업 기준 */
  points: { earned: number; target: number };
  /** 점검 문제 수(안내성 문제 제외) */
  warnings: number;
  diploma: {
    degrees: { role: string; unitName: string; kind: 'degree' | 'no-degree'; met: boolean }[];
    industry: boolean;
    global: boolean;
    additions: { type: 'minor' | 'md'; unitName: string; met: boolean }[];
  };
}

export interface VariantResult {
  variant: PlanVariant;
  roadmap: Roadmap;
  /** 판의 조합을 적용한 학생(variantStudent) */
  student: Student;
  outcomes: TweakOutcome[];
  check: RoadmapCheck;
  nav: CriticalPath;
  diploma: DiplomaPreview;
  metrics: VariantMetrics;
}

/** 판 하나를 센다 */
export function evaluateVariant(student: Student, current: Roadmap, variant: PlanVariant, cur: Curriculum, ctx: ApplyContext = {}): VariantResult {
  const { roadmap, outcomes } = applyVariant(student, current, variant, cur, ctx);
  const s = variantStudent(student, roadmap, cur);
  const diploma = diplomaPreview(s, roadmap, cur);
  const check = diploma.check;
  const nav = criticalPath(s, roadmap, cur, { check });
  let outlook: GraduationOutlook | null = null;
  try {
    outlook = check.combinationError ? null : graduationOutlook(s, cur, { inProgress: inProgressOf(s, roadmap) });
  } catch {
    outlook = null;
  }
  const report = check.projected?.report ?? null;
  const last = nav.graduation.term;
  const changes = variant.tweaks.flatMap((t) => (t.kind === 'change' && cur.units.has(t.request.unit) ? [changeCreditsOf(student, variant.base ?? current, t.request, cur)] : []));
  const moved = changes.length > 0 ? { pendingCredits: changes.reduce((a, c) => a + c.pendingCredits, 0), convertedCredits: changes.reduce((a, c) => a + c.convertedCredits, 0) } : null;
  const metrics: VariantMetrics = {
    combinationError: check.combinationError,
    graduation: nav.graduation,
    outcome: diploma.outcome,
    outlook,
    moved,
    total: report ? { earned: report.total.earned, required: report.total.required } : { earned: 0, required: 0 },
    units: report ? [...report.slots.map((x) => ({ role: x.role as string, unitId: x.unitId, unitName: x.unitName, earned: x.earned, required: x.required })), ...report.additions.map((a) => ({ role: a.type as string, unitId: a.unitId, unitName: a.unitName, earned: a.earned, required: a.required }))] : [],
    liberal: report ? { earned: report.liberal.earned, required: report.liberal.required } : { earned: 0, required: 0 },
    free: report ? { earned: report.free.earned, required: report.free.required } : { earned: 0, required: 0 },
    shortfall: check.shortfall?.credits ?? 0,
    loads: check.terms.filter((t) => !t.past && t.term <= last).map((t) => ({ term: t.term, credits: t.credits, cap: t.creditCap, outside: t.outsideCapCredits, seasonal: t.seasonalCredits })),
    points: report ? { earned: report.extracurricular.earned, target: report.extracurricular.target } : { earned: 0, target: 0 },
    warnings: check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind)).length,
    diploma: {
      degrees: diploma.degrees.map((d) => ({ role: d.role, unitName: d.unitName, kind: d.kind, met: d.met })),
      industry: diploma.industry.earned,
      global: diploma.global.earned,
      additions: diploma.additions.map((a) => ({ type: a.type, unitName: a.unitName, met: a.met })),
    },
  };
  return { variant, roadmap, student: s, outcomes, check, nav, diploma, metrics };
}

/** 여러 판을 같은 지금 로드맵으로 센다(앞에서 MAX_SIDE_BY_SIDE개) */
export function compareVariants(student: Student, current: Roadmap, variants: PlanVariant[], cur: Curriculum, ctx: ApplyContext = {}): VariantResult[] {
  return variants.slice(0, MAX_SIDE_BY_SIDE).map((v) => evaluateVariant(student, current, v, cur, ctx));
}

/**
 * "이 판을 내 로드맵으로": 판의 로드맵을 지금 로드맵 자리(같은 id·이름·대표)에 놓고, 바꾸기 전 로드맵은 판(base)으로 남겨 되돌릴 수 있게 한다.
 * backupId·backupName은 화면이 정한다(문장을 만들지 않으려고).
 */
export function adoptVariant(student: Student, current: Roadmap, variant: PlanVariant, cur: Curriculum, backup: { id: string; name: string }, ctx: ApplyContext = {}): { roadmap: Roadmap; backup: PlanVariant } {
  const { roadmap } = applyVariant(student, current, variant, cur, ctx);
  return {
    roadmap: { ...roadmap, id: current.id, title: current.title, representative: current.representative },
    backup: { id: backup.id, name: backup.name, tweaks: [], base: current },
  };
}

/** 남겨 둔 판(base)으로 되돌린다. base가 없으면 null */
export function restoreVariant(current: Roadmap, backup: PlanVariant): Roadmap | null {
  if (!backup.base) return null;
  return { ...backup.base, id: current.id, title: current.title, representative: current.representative };
}

/** 바꾸려는 계획(Student.plannedChange)이 있는 학생의 기본 판: 지금 / 그 바꾸기 / 바꾸기 + 다음 정규 학기 뒤 계절학기 한 과목(3학점, 일반선택) */
export function defaultVariants(student: Pick<Student, 'plannedChange' | 'completedTerms'>, hasInProgress: boolean): PlanVariant[] {
  const now: PlanVariant = { id: 'now', name: 'now', tweaks: [] };
  const p = student.plannedChange;
  if (!p) return [now];
  const change: Tweak = { kind: 'change', request: { type: 'slot', role: p.slot, unit: p.to } };
  // 계절학기는 이번 학기를 마친 다음 정규 학기 뒤(수강 중 학기가 있으면 그다음 학기)
  const seasonTerm = student.completedTerms + (hasInProgress ? 2 : 1);
  return [now, { id: 'planned', name: 'planned', tweaks: [change] }, { id: 'planned-seasonal', name: 'planned-seasonal', tweaks: [change, { kind: 'seasonal', term: seasonTerm, credits: 3, area: 'free' }] }];
}

/**
 * 졸업 내비 "학점 채우는 방법"에서 비교함에 담을 바꾸기: 정규 학기만으로 모자란 학점(gap)을 남은 정규 학기 뒤 계절학기에
 * 한 번 최대 seasonalMax학점씩 앞에서부터 나눠 넣는다(일반선택 칸). 계절학기를 다 써도 남는 몫은 넣지 않는다.
 */
export function seasonalFillTweaks(outlook: Pick<GraduationOutlook, 'regularTerms' | 'seasonalMax'>, gap: number): Tweak[] {
  const out: Tweak[] = [];
  let left = gap;
  for (const t of outlook.regularTerms) {
    if (left <= 0 || outlook.seasonalMax <= 0) break;
    const credits = Math.min(left, outlook.seasonalMax);
    out.push({ kind: 'seasonal', term: t, credits, area: 'free' });
    left -= credits;
  }
  return out;
}
