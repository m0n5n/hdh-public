// 학년·학기별 자동 배치(P-1): 정한 기준(지금 트랙 / 바꿀 트랙)으로 남은 정규 학기에 무엇을 들으면 되는지 과목을 채운다.
// 입력 학생은 기준을 적용한 학생이다(수강 중 과목을 마쳤다고 보고, 트랙을 바꾸면 기록 자리를 옮긴 학생. lib/change의 autoPlanFor가 만든다).
//
// 채우는 순서: ① 놓치면 1년 밀리는 과목(한 학기에만 열리는 필수 과목, 다른 과목이 기다리는 선수과목) ② 남은 전공필수(고를 수 있으면
// 첫 학기에 열리는 것부터) ③ 전공기초 ④ 남은 선택필수교양 영역 ⑤ 전공선택(단위별 남은 전공 학점까지) ⑥ 졸업 130학점까지 일반선택(진로 과목 먼저).
// 다 채운 뒤에는 과목 묶음을 그대로 두고 학기만 고른다(AM-1, balance.ts): 한 학기 전공기초·전공필수 4과목 이하, 2026년 시간표의 이수 학년보다 두 학년 이상
// 이르지 않게, 학기 학점을 고르게, 고르지 않은 칸을 학기마다 나눠서(D-079). 지킬 수 없으면 풀고 까닭을 relaxed에 남긴다.
// 지킬 것: 학기 한도, 개설 학기(1학기만/2학기만), 공식 선수과목 순서, 이미 들었거나 수강 중인 과목 제외, 같은 과목 중복 금지, 고정 과목은 그대로.
// 최근에 안 열린 과목과 이수 학년 자료가 없는 고학년 과목은 앞 학년에 넣지 않고(earliestAutoTerm), 코드가 달라도 이름이 같은 과목은 한 번만 넣는다(AN-1).
// 계절학기·학점교류·K-MOOC는 켰을 때만 쓰고, 그 학기에 무엇이 열릴지 자료가 없어 과목을 정하지 않은 학점 칸으로만 넣는다.
// 판정은 만든 계획을 로드맵 점검(checkRoadmap)에 넣어 졸업요건 엔진으로 센다. 문장은 만들지 않는다(features/roadmap/autoPlanViewModel.ts).
import { seasonalEligible } from './seasonal-rules';
import { courseYearOf, EARLY_YEARS, earliestAutoTerm, yearsEarly } from '../curriculum/course-year';
import { BundleError, matchInVersion, selectBundle, type Bundle, type Curriculum } from '../curriculum/load';
import type { Area, Category, CourseRecord, Student, UnitVersion } from '../curriculum/schema';
import { kmoocLimits } from '../engine/credit-sources';
import { evaluate, hasPassed, passedCodes, remainingMajor, type Report } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { balanceUnits, REQUIRED_PER_TERM, type Unit } from './balance';
import { ADVISORY_PROBLEMS, checkRoadmap, termCreditCapOf, type RoadmapCheck } from './check';
import { graduationCalendar, type GraduationCalendar } from './critical-path';
import { FRESHMAN_LAST_TERM, freshmanLiberalTerm } from './freshman-liberal';
import type { PlanItem, PlanTerm, Roadmap } from './schema';
import { calendarOf, courseNameKey, isEarlierPart, isOffered, namedInSyllabus, recentOfferingOf, semesterOf, unmetPrerequisites, type CalendarTerm } from './terms';

/** 과목이 그 자리에 들어간 이유(문장은 화면이 만든다) */
export type AutoReason =
  /** 한 학기에만 열림(놓치면 1년 밀림) */
  | { kind: 'one-semester'; semester: 1 | 2 }
  /** 다른 과목이 기다리는 선수과목 */
  | { kind: 'prerequisite' }
  | { kind: 'required' }
  | { kind: 'basic' }
  | { kind: 'liberal-required' }
  | { kind: 'liberal-area'; area: string }
  | { kind: 'major-elective' }
  /** 진로·관심 과목(prefer) */
  | { kind: 'prefer' }
  /** 남은 학점 채우기(교양·일반선택 칸) */
  | { kind: 'fill' }
  /** 학생이 고른 과목 */
  | { kind: 'fixed' };

export type AutoSource = 'regular' | 'kmooc' | 'exchange';

export interface AutoItem {
  /** 과목 코드. 과목을 정하지 않은 학점 칸이면 null */
  code: string | null;
  credits: number;
  area: Area;
  /** 전공 자리의 이수구분(전공기초·전공필수·전공선택). 교양·일반선택이면 null */
  category: Category | null;
  /** 선택필수교양 영역 칸이면 그 영역 */
  liberalArea: string | null;
  reason: AutoReason;
  /** 최근 학교 시간표에 열리지 않은 과목: 개설 확인 필요 */
  offeringCheck: boolean;
  fixed: boolean;
  /** regular: 정규 수강신청, kmooc: 학기 한도 밖 K-MOOC 칸 */
  source: AutoSource;
}

export interface AutoTerm {
  term: number;
  calendar: CalendarTerm;
  /** 수강신청 학점(학기 한도 안) */
  credits: number;
  cap: number;
  /** 학기 한도 밖(K-MOOC) 학점 */
  outside: number;
  items: AutoItem[];
}

export interface AutoSeason {
  /** 이 학기 뒤 방학 */
  afterTerm: number;
  season: 'summer' | 'winter';
  calendar: CalendarTerm;
  source: 'regular' | 'exchange';
  credits: number;
  cap: number;
  items: AutoItem[];
}

export type AutoUnmet =
  /** 넣지 못한 과목. no-offering: 열리는 학기 정보가 없음, prerequisite: 선수과목을 앞 학기에 넣지 못함, no-room: 학기 한도·개설 학기 때문에 자리가 없음 */
  | { kind: 'course'; code: string; area: Area; category: Category | null; credits: number; why: 'no-offering' | 'prerequisite' | 'no-room' }
  | { kind: 'credits'; area: Area; category: Category | null; liberalArea: string | null; credits: number }
  /** 비교과 포인트가 모자람(교과 배치로는 채울 수 없음) */
  | { kind: 'points'; points: number }
  /** 계획을 넣어도 점검이 막는 문제가 남음 */
  | { kind: 'problems'; count: number };

/**
 * 지키지 못해 푼 권장 조건(AM-1)과 까닭. 졸업 시기와 개설 학기 · 한도 · 선수과목이 먼저다.
 * heavy: 한 학기 전공기초·전공필수가 4과목을 넘음, early: 이수 학년보다 두 학년 이상 이른 과목.
 * why: few-terms 남은 학기가 모자람(필수를 4과목씩 나눠도 넘침), offering 과목이 열리는 학기가 한쪽에 몰림 · 맞는 학기가 없음, order 선수과목 순서나 다른 조건과 부딪침
 */
export type AutoRelaxed =
  | { kind: 'heavy'; term: number; count: number; why: 'few-terms' | 'offering' | 'order' }
  | { kind: 'early'; term: number; code: string; year: number; why: 'offering' | 'order' };

export interface AutoExtras {
  seasonal: boolean;
  exchange: boolean;
  kmooc: boolean;
}
export const NO_EXTRAS: AutoExtras = { seasonal: false, exchange: false, kmooc: false };
export const ALL_EXTRAS: AutoExtras = { seasonal: true, exchange: true, kmooc: true };

export interface AutoFixed {
  term: number;
  code: string;
  area?: Area;
}

export interface AutoPlanOptions {
  /** 목표 졸업 학기 순번. 기본은 정규 마지막 학기(8, 이미 넘겼으면 다음 학기) */
  targetTerm?: number;
  /** 학기당 목표 학점. 기본은 학기당 기본 한도(18). 기본 한도보다 크면 늘릴 수 있는 최대(21)까지 */
  termCredits?: number;
  extras?: Partial<AutoExtras>;
  /** 학생이 고른 과목(그 학기에 그대로 둔다) */
  fixed?: AutoFixed[];
  /** 학생이 이미 놓은 학점 칸(교양 · 일반선택 · 전공선택). 그 학기 자리를 차지하고, 남은 칸에서 그만큼 뺀다(AO-1) */
  fixedSlots?: { term: number; area: Area; credits: number; category?: Category; liberalArea?: string }[];
  /** 더 넣지 않을 학기: 학생이 이미 다 짠 학기(AO-1) */
  closed?: number[];
  /** 넣지 않을 과목(바꾸기로 뺀 과목) */
  exclude?: string[];
  /** 전공선택·일반선택을 고를 때 먼저 넣을 과목(진로 패키지·관심 키워드 과목) */
  prefer?: string[];
  /** 판정에 함께 넣을 앞으로 학기의 교과 밖 항목(비교과·학사제도·교외활동). 지금 로드맵의 것을 넘긴다 */
  keep?: PlanTerm[];
  /** 계획을 로드맵으로 바꿀 때 직접 입력 칸 이름(화면 문구는 화면이 넘긴다) */
  labels?: { seasonal: string; exchange: string; kmooc: string };
}

export interface AutoPlan {
  combinationError: string | null;
  firstTerm: number;
  targetTerm: number;
  termCredits: number;
  /** 기본 한도보다 많이 넣어 성적 우수·학점이월 조건이 있어야 하는지 */
  extendedCap: boolean;
  extras: AutoExtras;
  /** 시작할 때 더 들어야 할 학점(판정 엔진 값) */
  start: { remainingCredits: number; majorRemaining: number };
  terms: AutoTerm[];
  seasons: AutoSeason[];
  unmet: AutoUnmet[];
  relaxed: AutoRelaxed[];
  verdict: {
    /** 교과 판정(#77): 목표 학기 안에 학점·필수·교양을 다 채우는지. 비교과는 보지 않는다(학기를 늘려도 교과 배치로는 채워지지 않는다) */
    ok: boolean;
    /** 이 계획대로면 교과를 다 채우는 학기(점검 엔진의 졸업 학기) */
    graduation: GraduationCalendar;
    /** 계획을 다 마쳐도 더 들어야 하는 학점 */
    remainingCredits: number;
    /** 비교과 판정(#77): 계획한 비교과를 다 해도 모자란 포인트. 0이면 채움 */
    points: number;
  };
  /** 로드맵에 넣을 학기(앞으로 학기의 교과·학점 칸·직접 입력 칸) */
  roadmapTerms: PlanTerm[];
  check: RoadmapCheck | null;
}

export interface AutoPlanResult {
  main: AutoPlan;
  /** 목표 학기에 못 채우면: (가) 계절학기·학점교류·K-MOOC를 켠 안, (나) 한 학기 늦춘 안 */
  alternatives: { extras: AutoPlan; later: AutoPlan } | null;
}

interface Task {
  code: string | null;
  credits: number;
  area: Area;
  category: Category | null;
  liberalArea: string | null;
  rank: number;
  reason: AutoReason;
  /** 학점 칸은 학기 남은 자리만큼 나눠 넣을 수 있다(교양·일반선택 칸만) */
  splittable: boolean;
}

const PLACEHOLDER = 3;
/** 로드맵 학기 순번의 끝(schema.ts PlanTermSchema) */
const MAX_TERM = 12;
/** 계획한 과목을 판정에 넣을 때 쓰는 가짜 학기(check.ts와 같은 방식) */
const plannedKey = (term: number) => `${9000 + term}-1`;

const versionsOf = (bundle: Bundle): UnitVersion[] => [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];

function ownerOf(cur: Curriculum, bundle: Bundle, code: string): { area: Area; category: Category } | null {
  for (const slot of bundle.slots) {
    const hit = matchInVersion(cur, slot.version, code);
    if (hit) return { area: slot.role, category: hit.category };
  }
  const minor = bundle.additions.find((a) => a.type === 'minor');
  const hit = minor ? matchInVersion(cur, minor.version, code) : null;
  return hit ? { area: 'minor', category: hit.category } : null;
}

const extrasOf = (e: Partial<AutoExtras> | undefined): AutoExtras => ({ ...NO_EXTRAS, ...e });

/** 자동 배치 하나와, 목표 학기에 못 채우면 대안 두 개 */
export function autoPlan(student: Student, cur: Curriculum, opts: AutoPlanOptions = {}): AutoPlanResult {
  const main = planOnce(student, cur, opts);
  if (main.verdict.ok || main.combinationError) return { main, alternatives: null };
  const extras = planOnce(student, cur, { ...opts, extras: ALL_EXTRAS });
  const later = planOnce(student, cur, { ...opts, extras: NO_EXTRAS, targetTerm: Math.min(MAX_TERM, main.targetTerm + 1) });
  return { main, alternatives: { extras, later } };
}

/** 보일 안: 정한 조건대로 되면 그 안. 안 되면 조건을 덜 바꾸는 대안부터(한 학기 더 → 계절학기·학점교류·K-MOOC), 둘 다 안 되면 조건대로(T-1: 학생이 켜지 않은 계절학기를 기본 안에 넣지 않는다). 교과 판정으로만 고른다(#77) */
export type ShownPlan = 'main' | 'extras' | 'later';
export function pickPlan(result: AutoPlanResult): { plan: AutoPlan; shown: ShownPlan } {
  if (result.main.verdict.ok || !result.alternatives) return { plan: result.main, shown: 'main' };
  if (result.alternatives.later.verdict.ok) return { plan: result.alternatives.later, shown: 'later' };
  if (result.alternatives.extras.verdict.ok) return { plan: result.alternatives.extras, shown: 'extras' };
  return { plan: result.main, shown: 'main' };
}

/** 자동 배치 하나(대안 없이) */
export function planOnce(student: Student, cur: Curriculum, opts: AutoPlanOptions = {}): AutoPlan {
  const extras = extrasOf(opts.extras);
  const first = student.completedTerms + 1;
  // 목표 학기를 직접 골랐는지(#79): 고르지 않았고 넣을 것이 없으면 "다음에 다닐 학기"가 아니라 실제로 다니는 마지막 학기에 졸업한다
  const chosenTarget = opts.targetTerm !== undefined;
  const targetTerm = Math.min(MAX_TERM, Math.max(opts.targetTerm ?? Math.max(NORMAL_TERMS, first), first));
  let bundle: Bundle;
  try {
    bundle = selectBundle(cur, student);
  } catch (e) {
    if (!(e instanceof BundleError)) throw e;
    return {
      combinationError: e.message,
      firstTerm: first,
      targetTerm,
      termCredits: opts.termCredits ?? 0,
      extendedCap: false,
      extras,
      start: { remainingCredits: 0, majorRemaining: 0 },
      terms: [],
      seasons: [],
      unmet: [],
      relaxed: [],
      verdict: { ok: false, graduation: graduationCalendar(student, targetTerm), remainingCredits: 0, points: 0 },
      roadmapTerms: [],
      check: null,
    };
  }
  const startReport = evaluate(cur, bundle, student);
  const passed = passedCodes(cur, student);
  const versions = versionsOf(bundle);
  const baseCap = bundle.common.termCreditCap;
  const reg = bundle.common.registration;
  const maxCap = reg ? Math.max(baseCap + reg.honors.extra, reg.carryOver.totalMax) : baseCap;
  const want = Math.max(1, opts.termCredits ?? baseCap);
  const capOf = (term: number) => (want <= baseCap ? want : Math.min(want, Math.max(maxCap, termCreditCapOf(bundle, student, term))));
  const extendedCap = Array.from({ length: targetTerm - first + 1 }, (_, i) => first + i).some((t) => capOf(t) > termCreditCapOf(bundle, student, t));

  // 고정 과목: 그 학기에 두고, 판정에서 들은 것으로 쳐서 남은 요건을 센다
  const fixed = (opts.fixed ?? [])
    .filter((f) => f.term >= first && f.term <= targetTerm && cur.catalog.has(f.code) && !hasPassed(cur, passed, f.code))
    .filter((f, i, all) => all.findIndex((x) => x.code === f.code) === i)
    .map((f) => {
      const owner = ownerOf(cur, bundle, f.code);
      const area: Area = f.area ?? owner?.area ?? (cur.catalog.get(f.code)?.liberalArts ? 'liberal' : 'free');
      return { ...f, area, category: owner && owner.area === area ? owner.category : null };
    });
  const withFixed: Student = { ...student, records: [...student.records, ...fixed.map((f): CourseRecord => ({ term: plannedKey(f.term), code: f.code, grade: 'P', area: f.area }))] };
  const report = fixed.length > 0 ? evaluate(cur, bundle, withFixed) : startReport;
  const taken = passedCodes(cur, withFixed);

  const tasks = collectTasks(cur, bundle, report, taken, new Set(opts.exclude ?? []), opts.prefer ?? [], semesterOf(student, first));
  // 학생이 놓은 학점 칸만큼 남은 칸을 줄인다: 같은 영역부터, 남으면 같은 자리의 칸
  const fixedSlots = (opts.fixedSlots ?? []).filter((f) => f.term >= first && f.term <= targetTerm && f.credits > 0);
  if (fixedSlots.length > 0) {
    const have = fixedSlots.map((f) => ({ ...f }));
    for (const exact of [true, false])
      for (const t of tasks) {
        if (t.code) continue;
        for (const f of have) {
          if (t.credits === 0 || f.credits === 0 || f.area !== t.area || (exact && ((f.liberalArea ?? null) !== t.liberalArea || (f.category ?? null) !== t.category))) continue;
          const n = Math.min(t.credits, f.credits);
          t.credits -= n;
          f.credits -= n;
        }
      }
    for (let i = tasks.length - 1; i >= 0; i--) if (!tasks[i].code && tasks[i].credits === 0) tasks.splice(i, 1);
  }
  // 계획에 넣은 과목의 공식 선수과목이 빠져 있으면 함께 넣는다
  for (let i = 0; i < tasks.length; i++) {
    const code = tasks[i].code;
    if (!code) continue;
    const planned = new Set([...tasks.flatMap((x) => (x.code ? [x.code] : [])), ...fixed.map((f) => f.code)]);
    for (const need of unmetPrerequisites(cur, versions, code, passed, planned)) {
      const course = cur.catalog.get(need);
      if (!course) continue;
      const owner = ownerOf(cur, bundle, need);
      tasks.push({ code: need, credits: course.credits, area: owner?.area ?? 'free', category: owner?.category ?? null, liberalArea: null, rank: 0, reason: { kind: 'prerequisite' }, splittable: false });
    }
  }
  const awaited = new Set(versions.flatMap((v) => v.prerequisites.filter((p) => !p.source).flatMap((p) => p.requires)));
  for (const t of tasks) {
    if (!t.code) continue;
    const offered = cur.catalog.get(t.code)?.offered ?? [];
    if (awaited.has(t.code) && tasks.some((x) => x.code && unmetPrerequisites(cur, versions, x.code, passed, new Set()).includes(t.code!))) {
      t.rank = 0;
      t.reason = { kind: 'prerequisite' };
    } else if (offered.length === 1) {
      if (t.reason.kind === 'required' || t.reason.kind === 'basic' || t.reason.kind === 'liberal-required') t.rank = 0;
      if (t.reason.kind !== 'prefer') t.reason = { kind: 'one-semester', semester: offered[0] };
    }
  }
  // 1학년 교양필수는 학교가 정한 학기에 일괄 등록된다(freshman-liberal.ts): 그 학기의 자리를 먼저 잡고, 고르게 할 때도 옮기지 않는다
  const setTerm = freshmanLiberalTerm(student, bundle, first, opts.closed);
  for (const t of tasks) if (t.code && setTerm(t.code) !== undefined) t.rank = -1;
  const flexibility = (t: Task) => (t.code ? (cur.catalog.get(t.code)?.offered.length ?? 2) : 3);
  const stale = (t: Task) => (t.code && recentOfferingOf(cur, t.code) ? 1 : 0);
  tasks.sort((a, b) => a.rank - b.rank || flexibility(a) - flexibility(b) || stale(a) - stale(b));

  const itemOf = (t: Task, source: AutoSource = 'regular', credits = t.credits): AutoItem => ({
    code: t.code,
    credits,
    area: t.area,
    category: t.category,
    liberalArea: t.liberalArea,
    reason: t.reason,
    offeringCheck: !!(t.code && recentOfferingOf(cur, t.code)),
    fixed: false,
    source,
  });

  // 정규 학기 채우기(앞 학기부터)
  const terms: AutoTerm[] = [];
  const placedAt = new Map<string, number>();
  for (const f of fixed) placedAt.set(f.code, f.term);
  const before = (term: number) => new Set([...placedAt].filter(([, t]) => t < term).map(([c]) => c));
  /** 자동 배치가 이 과목을 넣는 가장 이른 학기(AN-1). 그 학기까지 다니지 않는 계획이면 목표 학기로 */
  const earliest = (code: string) => Math.min(targetTerm, earliestAutoTerm(cur.catalog.get(code)!, ownerOf(cur, bundle, code)?.category ?? null, !!recentOfferingOf(cur, code)));
  const inTime = (code: string, term: number) => term > FRESHMAN_LAST_TERM || term === (setTerm(code) ?? term);
  const ready = (code: string, term: number) => inTime(code, term) && term >= earliest(code) && isOffered(cur, code, semesterOf(student, term)) && unmetPrerequisites(cur, versions, code, passed, before(term)).length === 0;
  let pending = tasks;
  for (let term = first; term <= targetTerm; term++) {
    const items: AutoItem[] = fixed
      .filter((f) => f.term === term)
      .map((f) => ({ code: f.code, credits: cur.catalog.get(f.code)?.credits ?? 0, area: f.area, category: f.category, liberalArea: null, reason: { kind: 'fixed' }, offeringCheck: !!recentOfferingOf(cur, f.code), fixed: true, source: 'regular' }));
    for (const f of fixedSlots)
      if (f.term === term) items.push({ code: null, credits: f.credits, area: f.area, category: f.category ?? null, liberalArea: f.liberalArea ?? null, reason: { kind: 'fixed' }, offeringCheck: false, fixed: true, source: 'regular' });
    let used = items.reduce((a, i) => a + i.credits, 0);
    const cap = opts.closed?.includes(term) ? used : capOf(term);
    const rest: Task[] = [];
    for (const t of pending) {
      const room = cap - used;
      if (t.code) {
        if (t.credits <= room && ready(t.code, term)) {
          items.push(itemOf(t));
          used += t.credits;
          placedAt.set(t.code, term);
        } else rest.push(t);
      } else if (t.credits <= room) {
        items.push(itemOf(t));
        used += t.credits;
      } else rest.push(t);
    }
    terms.push({ term, calendar: calendarOf(student, term), credits: used, cap, outside: 0, items });
    pending = rest;
  }
  // 고르지 않은 칸을 잘게 나누는 것은 통째로 놓을 자리가 없을 때만(AO-3): 1학점짜리 칸이 학기마다 흩어지지 않게
  pending = pending.flatMap((t): Task[] => {
    if (!t.splittable) return [t];
    let left = t.credits;
    for (const at of terms) {
      const n = Math.min(at.cap - at.credits, left);
      if (n <= 0) continue;
      at.items.push(itemOf(t, 'regular', n));
      at.credits += n;
      left -= n;
    }
    return left > 0 ? [{ ...t, credits: left }] : [];
  });

  // 자리가 없어 남은 과목은 같은 학기의 교양·일반선택 칸과 바꾼다(과목은 학기에, 학점 칸은 남은 쪽으로)
  pending = pending.flatMap((t): Task[] => {
    if (!t.code) return [t];
    for (let i = terms.length - 1; i >= 0; i--) {
      const at = terms[i];
      if (!ready(t.code, at.term)) continue;
      const loose = at.items.filter((x) => !x.code && !x.fixed && !x.liberalArea && x.source === 'regular' && (x.area === 'free' || x.area === 'liberal'));
      const room = at.cap - at.credits;
      if (loose.reduce((a, x) => a + x.credits, 0) + room < t.credits) continue;
      let need = t.credits - Math.max(0, room);
      const freed: Task[] = [];
      for (const x of [...loose].reverse()) {
        if (need <= 0) break;
        const take = Math.min(x.credits, need);
        x.credits -= take;
        need -= take;
        freed.push({ code: null, credits: take, area: x.area, category: null, liberalArea: null, rank: 5, reason: { kind: 'fill' }, splittable: true });
      }
      at.items = at.items.filter((x) => x.credits > 0 || x.code);
      at.items.push(itemOf(t));
      at.credits = at.items.filter((x) => x.source === 'regular').reduce((a, x) => a + x.credits, 0);
      placedAt.set(t.code, at.term);
      return freed;
    }
    return [t];
  });

  // 그래도 남은 전공선택 과목(#76): 같은 단위의 다른 전공선택 과목으로 바꾸고, 그것도 안 되면 "전공선택 n학점" 칸으로 채운다.
  // 전공필수·전공기초는 바꾸지 않는다. 고정·제외 과목과 이미 넣은 과목은 후보에서 뺀다.
  {
    const excluded = new Set(opts.exclude ?? []);
    const queued = new Set(pending.flatMap((t) => (t.code ? [t.code] : [])));
    const versionOf = (area: Area) => bundle.slots.find((x) => x.role === area)?.version ?? (area === 'minor' ? bundle.additions.find((a) => a.type === 'minor')?.version : undefined);
    const roomAt = (at: AutoTerm) => at.cap - at.credits;
    const put = (at: AutoTerm, t: Task) => {
      at.items.push(itemOf(t));
      at.credits += t.credits;
      if (t.code) placedAt.set(t.code, at.term);
    };
    pending = pending.flatMap((t): Task[] => {
      if (!t.code || t.category !== '전공선택' || t.reason.kind === 'prerequisite') return [t];
      const pool = (versionOf(t.area)?.courses ?? [])
        .filter((c) => c.category === '전공선택' && c.code !== t.code && !placedAt.has(c.code) && !queued.has(c.code) && !excluded.has(c.code) && !hasPassed(cur, taken, c.code))
        .map((c) => c.code)
        .filter((c) => {
          const course = cur.catalog.get(c);
          return !!course && !course.retired && course.offered.length > 0 && course.credits === t.credits;
        })
        .sort((a, b) => Number(!!recentOfferingOf(cur, a)) - Number(!!recentOfferingOf(cur, b)) || a.localeCompare(b));
      for (const at of terms) {
        if (roomAt(at) < t.credits) continue;
        const code = pool.find((c) => ready(c, at.term));
        if (!code) continue;
        put(at, { ...t, code, reason: { kind: 'major-elective' } });
        return [];
      }
      const slot: Task = { ...t, code: null, reason: { kind: 'major-elective' } };
      const at = terms.find((x) => roomAt(x) >= t.credits);
      if (!at) return [t];
      put(at, slot);
      return [];
    });
  }

  // 학기 고르기(AM-1): 넣은 과목은 그대로 두고 학기만 옮긴다. 처음 배치가 쓴 마지막 학기까지만 써서 졸업이 늦어지지 않는다
  const relaxed = balance(terms, (code, term, now) => (setTerm(code) === now ? term === now : inTime(code, term)) && term >= earliest(code) && isOffered(cur, code, semesterOf(student, term)), (code) => unmetPrerequisites(cur, versions, code, passed, new Set()), (code) => unmetPrerequisites(cur, versions, code, passed, new Set(), 'recommended'), (code) => cur.catalog.get(code)?.name ?? code, (code, inPlan) => namedInSyllabus(cur, code, inPlan));
  for (const t of terms) for (const i of t.items) if (i.code) placedAt.set(i.code, t.term);

  // K-MOOC(학기 한도 밖, 자율교양): 남은 교양 칸(영역 칸 제외)만
  if (extras.kmooc) {
    const k = kmoocLimits({ earlyEmployed: student.earlyEmployed, anyInHouse: (student.customRecords ?? []).some((c) => c.source === 'kmooc' && c.inHouse) });
    let total = Math.max(0, k.total - (student.customRecords ?? []).filter((c) => c.source === 'kmooc').reduce((a, c) => a + c.credits, 0));
    for (const at of terms) {
      let room = Math.min(k.perTerm, total);
      pending = pending.flatMap((t): Task[] => {
        if (t.code || t.area !== 'liberal' || t.liberalArea || room <= 0) return [t];
        const n = Math.min(room, t.credits);
        at.items.push(itemOf(t, 'kmooc', n));
        at.outside += n;
        room -= n;
        total -= n;
        return t.credits > n ? [{ ...t, credits: t.credits - n }] : [];
      });
    }
  }

  // 계절학기(본교, 학점교류 계절은 같은 한도 안): 남은 교양·일반선택 칸만(그 방학에 무엇이 열릴지 자료가 없다)
  const seasons: AutoSeason[] = [];
  const seasonalMax = reg?.seasonalMaxCredits ?? 0;
  if ((extras.seasonal || extras.exchange) && seasonalMax > 0) {
    // 본교 계절학기는 전공선택도 들을 수 있지만 그 방학에 어느 과목이 열릴지 자료가 없어, 남은 전공선택 과목은 전공선택 학점 칸으로 바꿔 넣는다
    const majorSlot = (a: Area) => a === 'primary' || a === 'secondary';
    if (extras.seasonal) pending = pending.map((t) => (t.code && t.category === '전공선택' && majorSlot(t.area) ? { ...t, code: null, reason: { kind: 'major-elective' } } : t));
    for (const at of terms) {
      // 본교 계절학기는 8학기 이내만(AF-5, 6224). 학점교류 계절은 학점교류 자격(3~7학기, 8학기 이상 상담)을 점검이 따로 본다
      if (extras.seasonal && !seasonalEligible(at.term)) continue;
      const s: AutoSeason = { afterTerm: at.term, season: semesterOf(student, at.term) === 1 ? 'summer' : 'winter', calendar: at.calendar, source: extras.seasonal ? 'regular' : 'exchange', credits: 0, cap: seasonalMax, items: [] };
      pending = pending.flatMap((t): Task[] => {
        const fits = !t.code && !t.liberalArea && (t.area === 'free' || (s.source === 'regular' && (t.area === 'liberal' || (t.category === '전공선택' && majorSlot(t.area)))));
        const room = s.cap - s.credits;
        if (!fits || room <= 0) return [t];
        const n = Math.min(room, t.credits);
        s.items.push(itemOf(t, 'regular', n));
        s.credits += n;
        return t.credits > n ? [{ ...t, credits: t.credits - n }] : [];
      });
      if (s.items.length > 0) seasons.push(s);
    }
  }

  // 넣지 못한 것
  const unmet: AutoUnmet[] = [];
  for (const t of pending) {
    if (t.code) {
      const offered = cur.catalog.get(t.code);
      const why = !offered || offered.retired || offered.offered.length === 0 ? 'no-offering' : unmetPrerequisites(cur, versions, t.code, passed, new Set(placedAt.keys())).length > 0 ? 'prerequisite' : 'no-room';
      unmet.push({ kind: 'course', code: t.code, area: t.area, category: t.category, credits: t.credits, why });
    } else {
      const same = unmet.find((u): u is Extract<AutoUnmet, { kind: 'credits' }> => u.kind === 'credits' && u.area === t.area && u.category === t.category && u.liberalArea === t.liberalArea);
      if (same) same.credits += t.credits;
      else unmet.push({ kind: 'credits', area: t.area, category: t.category, liberalArea: t.liberalArea, credits: t.credits });
    }
  }

  for (const t of terms) t.items = tidySlots(t.items);
  const roadmapTerms = toRoadmapTerms(terms, seasons, opts.labels);
  const keep = (opts.keep ?? []).filter((t) => t.term >= first);
  const roadmap: Roadmap = {
    id: 'auto-plan',
    title: 'auto',
    program: student.program,
    slots: student.slots,
    additions: student.additions,
    terms: mergeTerms(roadmapTerms, keep),
    afterGraduation: [],
    representative: false,
    visibility: 'private',
    origin: { type: 'self' },
  };
  const check = checkRoadmap(student, roadmap, cur);
  const after = check.projected?.report ?? null;
  const short = check.shortfall;
  // 학기 한도를 늘린 안(21학점)은 조건부라 한도 경고는 막지 않는 것으로 본다(extendedCap으로 알린다)
  const blocking = check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind) && !(p.kind === 'over-credit-cap' && extendedCap && p.credits <= maxCap));
  // 교과와 비교과를 나눠 판정한다(#77): 비교과 부족은 unmet에 알리되 교과 판정(ok)을 막지 않는다
  const academicUnmet = unmet.length;
  const points = short?.points ?? 0;
  if (points > 0) unmet.push({ kind: 'points', points });
  if (blocking.length > 0) unmet.push({ kind: 'problems', count: blocking.length });
  const satisfied = !!short && short.credits === 0 && short.units.length === 0 && (after?.liberalDetail?.done ?? true);
  const ok = satisfied && blocking.length === 0 && academicUnmet === 0 && check.graduationTerm <= targetTerm;
  // 졸업 학기(#79): 목표 학기를 직접 골랐으면 그 학기. 고르지 않았으면 실제로 다니는 마지막 학기(교과를 넣은 학기, 비교과만 있는 학기도 다니는 학기)와
  // 정규 8학기 가운데 늦은 쪽. 8학기를 마치고 다 채운 학생은 넣을 것이 없으므로 9학기가 아니라 8학기다.
  const lastUsed = Math.max(student.completedTerms, ...terms.filter((t) => t.items.length > 0).map((t) => t.term), ...keep.filter((t) => t.items.length > 0).map((t) => t.term));
  const okTerm = chosenTarget ? targetTerm : Math.min(targetTerm, Math.max(NORMAL_TERMS, lastUsed));
  return {
    combinationError: null,
    firstTerm: first,
    targetTerm,
    termCredits: want,
    extendedCap,
    extras,
    start: { remainingCredits: startReport.remaining.credits, majorRemaining: startReport.remaining.majorCredits },
    terms,
    seasons,
    unmet,
    relaxed,
    verdict: { ok, graduation: graduationCalendar(student, ok ? okTerm : Math.max(check.graduationTerm, targetTerm + 1)), remainingCredits: short?.credits ?? 0, points },
    roadmapTerms,
    check,
  };
}

const isRequired = (i: Pick<AutoItem, 'category'>) => i.category === '전공기초' || i.category === '전공필수';

/** 같은 학기의 같은 자리 칸(고르지 않은 학점)은 모아서 한 과목 크기(3학점)로 다시 나눈다: 1학점 + 2학점 + 1학점 → 3학점 + 1학점. 학생이 놓은 칸과 영역이 정해진 칸은 그대로 둔다 */
function tidySlots(items: readonly AutoItem[]): AutoItem[] {
  const loose = (i: AutoItem) => !i.code && !i.fixed && !i.liberalArea && i.source === 'regular';
  const keyOf = (i: AutoItem) => `${i.area}:${i.category ?? ''}`;
  const total = new Map<string, number>();
  for (const i of items) if (loose(i)) total.set(keyOf(i), (total.get(keyOf(i)) ?? 0) + i.credits);
  return items.flatMap((i) => {
    if (!loose(i)) return [i];
    let left = total.get(keyOf(i)) ?? 0;
    total.delete(keyOf(i));
    const out: AutoItem[] = [];
    for (; left > 0; left -= PLACEHOLDER) out.push({ ...i, credits: Math.min(PLACEHOLDER, left) });
    return out;
  });
}

/** 정규 학기에 넣은 칸의 학기를 고르고(terms를 바꾼다) 지키지 못한 권장 조건을 돌려준다 */
function balance(terms: AutoTerm[], opens: (code: string, term: number, now: number) => boolean, prerequisites: (code: string) => string[], recommended: (code: string) => string[], nameOf: (code: string) => string, syllabus: (code: string, inPlan: readonly string[]) => string[]): AutoRelaxed[] {
  const used = terms.slice(0, terms.findLastIndex((t) => t.items.length > 0) + 1);
  const items = used.flatMap((t) => t.items.map((item) => ({ item, term: t.term })));
  const indexOf = new Map(items.flatMap(({ item }, i) => (item.code ? [[item.code, i] as const] : [])));
  // 추가 학기(9학기~)는 처음 배치 그대로 둔다: 등록금이 듣는 학점에 따라 달라져, 고르게 하려고 추가 학기에 학점을 더 옮기지 않는다
  const all = used.map((t) => t.term).filter((t) => t <= NORMAL_TERMS);
  const units = items.map(
    ({ item, term }): Unit => ({
      term,
      credits: item.credits,
      required: isRequired(item),
      slot: !item.code,
      // 교양필수는 이수 학년 자료가 없어 1학년으로 본다(자료가 없어 정한 배치 규칙, docs/decisions.md 64)
      year: item.code ? (courseYearOf(item.code) ?? (item.reason.kind === 'liberal-required' || (item.area === 'liberal' && item.reason.kind === 'one-semester') ? 1 : null)) : null,
      allowed: item.fixed || term > NORMAL_TERMS ? [term] : item.code ? all.filter((t) => opens(item.code!, t, term)) : all,
      requires: item.code ? prerequisites(item.code).flatMap((c) => indexOf.get(c) ?? []) : [],
      after: item.code ? [...new Set([...[...recommended(item.code), ...syllabus(item.code, [...indexOf.keys()])].flatMap((c) => indexOf.get(c) ?? []), ...items.flatMap(({ item: x }, i) => (x.code && isEarlierPart(nameOf(item.code!), nameOf(x.code)) ? [i] : []))])] : [],
    }),
  );
  const at = balanceUnits(units, used);
  if (at.some((t, i) => t !== items[i].term)) {
    for (const t of used) {
      t.items = items.flatMap(({ item }, i) => (at[i] === t.term ? [item] : []));
      t.credits = t.items.reduce((a, i) => a + i.credits, 0);
    }
  }
  const relaxed: AutoRelaxed[] = [];
  const totalRequired = units.filter((u) => u.required).length;
  for (const t of used) {
    const mine = units.filter((u, i) => u.required && at[i] === t.term);
    if (mine.length <= REQUIRED_PER_TERM) continue;
    // 이 학기에 있는 필수가 갈 수 있는 학기만 놓고 센다(한 학기에만 열리는 필수가 몰리면 그 학기 수가 모자란다)
    const reach = new Set(mine.flatMap((u) => u.allowed));
    const stuck = units.filter((u) => u.required && u.allowed.every((x) => reach.has(x))).length;
    const why = totalRequired > used.length * REQUIRED_PER_TERM ? 'few-terms' : stuck > reach.size * REQUIRED_PER_TERM ? 'offering' : 'order';
    relaxed.push({ kind: 'heavy', term: t.term, count: mine.length, why });
  }
  items.forEach(({ item }, i) => {
    if (!item.code || yearsEarly(item.code, at[i]) < EARLY_YEARS) return;
    const why = units[i].allowed.some((t) => yearsEarly(item.code!, t) < EARLY_YEARS) ? 'order' : 'offering';
    relaxed.push({ kind: 'early', term: at[i], code: item.code, year: units[i].year!, why });
  });
  return relaxed;
}

/** 남은 요건을 과목과 학점 칸으로(채우는 순서 ①~⑥의 rank) */
function collectTasks(cur: Curriculum, bundle: Bundle, report: Report, taken: ReadonlySet<string>, exclude: ReadonlySet<string>, prefer: string[], firstSemester: 1 | 2): Task[] {
  const tasks: Task[] = [];
  const chosen = new Set<string>();
  const creditsOf = (code: string) => cur.catalog.get(code)?.credits ?? PLACEHOLDER;
  // 코드가 달라도 이름이 같으면 같은 과목으로 보고 한 번만 넣는다(AN-1: 두 트랙의 선형대수 등). 이미 들은 과목의 이름도 다시 넣지 않는다
  const nameOf = (code: string) => courseNameKey(cur.catalog.get(code)?.name ?? code);
  const titleOf = (code: string) => cur.catalog.get(code)?.name ?? code;
  const names = new Set([...taken].map(nameOf));
  const avail = (code: string) => !hasPassed(cur, taken, code) && !chosen.has(code) && !exclude.has(code) && !names.has(nameOf(code));
  const preferRank = (code: string) => (prefer.includes(code) ? prefer.indexOf(code) : prefer.length);
  const offered = (code: string) => cur.catalog.get(code)?.offered ?? [];
  const usable = (code: string) => {
    const c = cur.catalog.get(code);
    return !!c && !c.retired && c.offered.length > 0;
  };
  const take = (code: string, area: Area, category: Category | null, rank: number, reason: AutoReason) => {
    chosen.add(code);
    names.add(nameOf(code));
    tasks.push({ code, credits: creditsOf(code), area, category, liberalArea: null, rank, reason, splittable: false });
  };
  const placeholder = (credits: number, area: Area, category: Category | null, rank: number, reason: AutoReason, liberalArea: string | null = null, splittable = false) => {
    for (let left = credits; left > 0; left -= PLACEHOLDER) tasks.push({ code: null, credits: Math.min(PLACEHOLDER, left), area, category, liberalArea, rank, reason, splittable });
  };

  const buckets = [
    ...bundle.slots.map((slot, i) => ({ area: slot.role as Area, version: slot.version, by: report.slots[i].byCategory })),
    ...bundle.additions.flatMap((a) => {
      const r = report.additions.find((x) => x.unitId === a.unit.id);
      return a.type === 'minor' && r?.byCategory ? [{ area: 'minor' as Area, version: a.version, by: r.byCategory }] : [];
    }),
  ];
  const gaps = buckets.map((b) => {
    const need = (c: Category) => Math.max(0, b.by[c].required - b.by[c].earned);
    const basic = need('전공기초');
    const required = need('전공필수');
    return { 전공기초: basic, 전공필수: required, 전공선택: Math.max(0, remainingMajor(b.by) - basic - required) } as Record<Category, number>;
  });

  // 마이크로디그리: 전공 학점 안에서 겹쳐 인정되므로 전공에 들어가는 과목부터
  for (const md of bundle.additions) {
    if (md.type !== 'md') continue;
    let need = report.additions.find((x) => x.unitId === md.unit.id)?.remaining ?? 0;
    const candidates = md.version.courses
      .filter((c) => avail(c.code) && usable(c.code))
      .map((c) => ({ code: c.code, owner: ownerOf(cur, bundle, c.code) }))
      .sort((a, b) => Number(!a.owner) - Number(!b.owner) || preferRank(a.code) - preferRank(b.code));
    for (const c of candidates) {
      if (need <= 0) break;
      const i = c.owner ? buckets.findIndex((b) => b.area === c.owner!.area) : -1;
      if (c.owner && i >= 0) {
        gaps[i][c.owner.category] -= creditsOf(c.code);
        take(c.code, c.owner.area, c.owner.category, c.owner.category === '전공선택' ? 4 : 1, c.owner.category === '전공필수' ? { kind: 'required' } : c.owner.category === '전공기초' ? { kind: 'basic' } : { kind: 'major-elective' });
      } else take(c.code, cur.catalog.get(c.code)?.liberalArts ? 'liberal' : 'free', null, 4, { kind: 'major-elective' });
      need -= creditsOf(c.code);
    }
  }

  // ② 전공필수 ③ 전공기초: 고를 수 있으면 첫 학기에 열리는 과목부터
  const opensLater = (code: string) => (offered(code).includes(firstSemester) ? 0 : 1);
  for (const [category, rank, reason] of [
    ['전공필수', 1, { kind: 'required' }],
    ['전공기초', 2, { kind: 'basic' }],
  ] as const) {
    buckets.forEach((b, i) => {
      const list = b.version.courses
        .filter((c) => c.category === category && avail(c.code))
        .sort((x, y) => Number(!usable(x.code)) - Number(!usable(y.code)) || opensLater(x.code) - opensLater(y.code) || preferRank(x.code) - preferRank(y.code));
      for (const c of list) {
        if (gaps[i][category] <= 0) break;
        gaps[i][category] -= creditsOf(c.code);
        take(c.code, b.area, category, rank, reason);
      }
      if (gaps[i][category] > 0) placeholder(gaps[i][category], b.area, category, rank + 3, reason);
      gaps[i][category] = 0;
    });
  }

  // 교양필수 묶음(정해진 과목)
  const detail = report.liberalDetail;
  let liberalPlanned = 0;
  for (const g of detail?.required ?? []) {
    if (g.done) continue;
    const option = g.options.find((code) => usable(code) && avail(code));
    if (!option) continue;
    take(option, 'liberal', null, 2, { kind: 'liberal-required' });
    liberalPlanned += creditsOf(option);
  }

  // ④ 선택필수교양 영역: 빈 영역마다 그 영역 가장 적은 학점 한 과목 칸, 영역 학점이 모자라면 칸을 더 넣는다
  const dist = detail?.distribution;
  if (dist) {
    const open = dist.areas
      .filter((a) => !a.done)
      .map((a) => ({ name: a.name, credits: Math.min(...[...cur.catalog.values()].filter((c) => c.liberalArea === a.name && !c.retired).map((c) => c.credits)) }))
      .filter((a) => Number.isFinite(a.credits))
      .sort((x, y) => x.credits - y.credits);
    const picked = open.slice(0, dist.needAreas);
    let areaPlanned = 0;
    for (const a of picked) {
      tasks.push({ code: null, credits: a.credits, area: 'liberal', category: null, liberalArea: a.name, rank: 3, reason: { kind: 'liberal-area', area: a.name }, splittable: false });
      areaPlanned += a.credits;
    }
    const more = [...open.slice(picked.length).map((a) => a.name), ...dist.areas.map((a) => a.name)];
    for (let left = dist.needCredits - areaPlanned, i = 0; left > 0 && more.length > 0; left -= PLACEHOLDER, i++) {
      const name = more[Math.min(i, more.length - 1)];
      tasks.push({ code: null, credits: Math.min(PLACEHOLDER, left), area: 'liberal', category: null, liberalArea: name, rank: 3, reason: { kind: 'liberal-area', area: name }, splittable: false });
      areaPlanned += Math.min(PLACEHOLDER, left);
    }
    liberalPlanned += areaPlanned;
  }

  // ⑤ 전공선택: 진로 과목(prefer) → 최근 시간표에 열린 과목 → 두 학기 모두 열리는 과목 순
  const stale = (code: string) => (recentOfferingOf(cur, code) ? 1 : 0);
  buckets.forEach((b, i) => {
    const list = b.version.courses
      .filter((c) => c.category === '전공선택' && avail(c.code) && usable(c.code))
      .sort((x, y) => preferRank(x.code) - preferRank(y.code) || stale(x.code) - stale(y.code) || offered(y.code).length - offered(x.code).length);
    // 앞 편(Ⅰ)을 아직 안 들었으면 뒤 편(Ⅱ)보다 앞 편을 먼저 고른다
    const inOrder = list.flatMap((c) => [...list.filter((x) => isEarlierPart(titleOf(c.code), titleOf(x.code))).sort((x, y) => (isEarlierPart(titleOf(y.code), titleOf(x.code)) ? -1 : 1)), c]);
    for (const c of inOrder) {
      if (gaps[i]['전공선택'] <= 0) break;
      if (!avail(c.code)) continue;
      gaps[i]['전공선택'] -= creditsOf(c.code);
      take(c.code, b.area, '전공선택', 4, prefer.includes(c.code) ? { kind: 'prefer' } : { kind: 'major-elective' });
    }
    if (gaps[i]['전공선택'] > 0) placeholder(gaps[i]['전공선택'], b.area, '전공선택', 4, { kind: 'major-elective' });
  });

  // ⑥ 교양 총학점, 일반선택(진로 과목 먼저), 졸업 총학점
  const { liberal, free, total } = report;
  const liberalTaken = tasks.filter((t) => t.area === 'liberal').reduce((a, t) => a + t.credits, 0);
  placeholder(Math.max(0, liberal.required - liberal.earned - Math.max(liberalPlanned, liberalTaken)), 'liberal', null, 5, { kind: 'fill' }, null, true);
  let freeNeed = Math.max(0, free.required - free.earned - tasks.filter((t) => t.area === 'free').reduce((a, t) => a + t.credits, 0));
  for (const code of prefer) {
    if (freeNeed <= 0) break;
    if (!avail(code) || !usable(code) || ownerOf(cur, bundle, code)) continue;
    take(code, cur.catalog.get(code)?.liberalArts ? 'liberal' : 'free', null, 5, { kind: 'prefer' });
    freeNeed -= creditsOf(code);
  }
  placeholder(Math.max(0, freeNeed), 'free', null, 5, { kind: 'fill' }, null, true);
  const plannedCredits = tasks.reduce((a, t) => a + t.credits, 0);
  placeholder(Math.max(0, total.required - total.earned - plannedCredits), 'free', null, 5, { kind: 'fill' }, null, true);
  return tasks;
}

const DEFAULT_LABELS = { seasonal: 'seasonal', exchange: 'exchange', kmooc: 'kmooc' };

/** 자동 배치 → 로드맵 학기(교과·학점 칸·직접 입력 칸). 계절학기 칸은 그 앞 학기에 계절(여름·겨울) 직접 입력 칸으로 넣는다 */
export function toRoadmapTerms(terms: AutoTerm[], seasons: AutoSeason[], labels = DEFAULT_LABELS): PlanTerm[] {
  return terms
    .map((t): PlanTerm => {
      let n = 0;
      const id = (source: string) => `custom-auto-${source}-${t.term}-${++n}`;
      const items: PlanItem[] = t.items.map((i): PlanItem => {
        if (i.code) return { kind: 'course', code: i.code, area: i.area, status: 'planned' };
        if (i.source === 'kmooc') return { kind: 'custom', id: id('kmooc'), name: labels.kmooc, credits: i.credits, source: 'kmooc', recognition: 'liberal', majorApproved: false, slot: 'primary', status: 'planned' };
        return { kind: 'credits', area: i.area, credits: i.credits, ...(i.category ? { category: i.category } : {}), ...(i.liberalArea ? { liberalArea: i.liberalArea } : {}) };
      });
      for (const s of seasons.filter((x) => x.afterTerm === t.term)) {
        for (const i of s.items) {
          items.push({
            kind: 'custom',
            id: id(s.source === 'regular' ? 'seasonal' : 'exchange'),
            name: s.source === 'regular' ? labels.seasonal : labels.exchange,
            credits: i.credits,
            source: s.source,
            // 전공선택 칸: 직접 입력 칸에는 이수구분이 없어 "전공 인정(승인됨)"으로 그 자리 전공선택에 센다(본교 계절학기 전공 과목은 그 과목의 이수구분으로 인정, 확인 필요)
            recognition: i.area === 'liberal' ? 'liberal' : i.area === 'primary' || i.area === 'secondary' ? 'major-request' : 'free',
            majorApproved: i.area === 'primary' || i.area === 'secondary',
            slot: i.area === 'secondary' ? 'secondary' : 'primary',
            season: s.season,
            status: 'planned',
          });
        }
      }
      return { term: t.term, items };
    })
    .filter((t) => t.items.length > 0);
}

/** 두 학기 목록을 학기마다 합친다(앞 목록의 항목이 먼저) */
export function mergeTerms(a: PlanTerm[], b: PlanTerm[]): PlanTerm[] {
  const out = new Map<number, PlanTerm>();
  for (const t of [...a, ...b]) {
    const hit = out.get(t.term);
    out.set(t.term, hit ? { ...hit, goal: hit.goal ?? t.goal, items: [...hit.items, ...t.items] } : { ...t, items: [...t.items] });
  }
  return [...out.values()].sort((x, y) => x.term - y.term);
}

/**
 * 계획의 한 과목 자리에 넣을 수 있는 다른 과목: 같은 자리(area)·같은 이수구분의 과목 가운데 아직 듣지 않았고, 계획에 없고,
 * 그 학기에 열리는 과목. 교양·일반선택 자리는 고를 과목표가 없어 빈 목록이다.
 */
export function swapOptions(student: Student, cur: Curriculum, plan: Pick<AutoPlan, 'terms'>, term: number, code: string): string[] {
  const at = plan.terms.find((t) => t.term === term);
  const item = at?.items.find((i) => i.code === code);
  if (!at || !item) return [];
  let bundle: Bundle;
  try {
    bundle = selectBundle(cur, student);
  } catch (e) {
    if (e instanceof BundleError) return [];
    throw e;
  }
  const passed = passedCodes(cur, student);
  const inPlan = new Set(plan.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : []))));
  const semester = semesterOf(student, term);
  const version = bundle.slots.find((x) => x.role === item.area)?.version ?? (item.area === 'minor' ? bundle.additions.find((a) => a.type === 'minor')?.version : undefined);
  const pool = version && item.category ? version.courses.filter((c) => c.category === item.category).map((c) => c.code) : [];
  return pool.filter((c) => c !== code && !inPlan.has(c) && !hasPassed(cur, passed, c) && isOffered(cur, c, semester)).sort((a, b) => a.localeCompare(b));
}
