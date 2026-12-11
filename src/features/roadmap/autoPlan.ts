// 학년·학기별 자동 배치 화면 값(P-1): 로드맵 머리 바로 아래 영역과 홈 맨 위 카드.
// 계산은 lib/change autoPlanFor(→ lib/roadmap auto-plan)가 하고, 여기서는 보일 계획 고르기·문장·표시 값만 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine/graduation';
import { autoBases, autoPlanFor, pickPlan, type AutoBasis, type AutoBasisId, type ChangeRequest } from '../../lib/change';
import { calendarLabel, graduationCalendar, isExtraTerm, NO_EXTRAS, regularTerms, swapOptions, type AutoExtras, type AutoItem, type AutoPlan, type AutoPlanResult, type Roadmap } from '../../lib/roadmap';
import { goalCourseCodes } from '../../lib/career/goalCourses';
import { courseName } from '../names';
import { degreeText } from '../navigate/viewModel';
import { shortKind } from './viewModel';
import { planHeadline, planToTarget, pointsShort } from '../summary/viewModel';

export interface AutoConditions {
  /** 학기당 학점(15·18·21) */
  termCredits: number;
  extras: AutoExtras;
  /** 목표 졸업 학기 순번. null이면 정규 마지막 학기 */
  targetTerm: number | null;
}

/** 과목 바꾸기: term 학기의 from 대신 to */
export interface AutoSwap {
  term: number;
  from: string;
  to: string;
}

export interface AutoRow {
  key: string;
  code: string | null;
  term: number;
  /** 이수구분 짧은 글자(전기·전필·전선·교양·일선) */
  short: string;
  /** 이수구분 점 색 키(palette creditDotClass) */
  dot: string;
  name: string;
  credits: string;
  /** 이유 칩 한 단어 */
  reason: string;
  /** 개설 확인 필요 칩 */
  check: string | null;
  /** 누르면 다른 과목으로 바꿀 수 있는 과목인지(과목 코드가 있는 정규 학기 과목) */
  swappable: boolean;
}

export interface AutoTermView {
  key: string;
  term: number;
  /** "4학년 1학기(2027-1)" / "추가 학기(2028-1)" / "2027 여름 계절학기" */
  title: string;
  extra: boolean;
  credits: string;
  rows: AutoRow[];
}

export interface AutoAltView {
  id: 'extras' | 'later';
  text: string;
  ok: boolean;
  shown: boolean;
}

export interface AutoPlanScreen {
  /** 기준 전환(바꿀 계획이 없으면 하나뿐이라 숨김) */
  bases: { id: AutoBasisId; label: string; selected: boolean }[];
  basis: AutoBasis;
  conditions: AutoConditions;
  /** 기본 조건(정규 마지막 학기, 학기당 기본 한도, 더 쓸 방법 끔) */
  defaults: AutoConditions;
  /** 조건 바꾸기 시트의 목표 졸업 고르기 */
  targetOptions: { term: number; label: string }[];
  result: AutoPlanResult;
  /** 화면에 보일 계획: 조건대로 되면 그 안, 아니면 되는 대안((가) → (나)), 둘 다 안 되면 조건대로 */
  plan: AutoPlan;
  shown: 'main' | 'extras' | 'later';
  headline: string;
  tone: 'ok' | 'warn';
  /** 결론 아래 보조 한 줄(대안을 보이거나 21학점 조건) */
  note: string | null;
  /** 늦춘 안을 보일 때 목표 학기에 마치는 방법("2028년 2월에 졸업하려면 계절학기 4학점을 더 들어요"). 없으면 null */
  toTarget: string | null;
  /** 교과는 채우지만 비교과가 모자랄 때(#77): 비교과 계획(800점까지 학기별 계획)으로 가는 버튼 */
  pointsGo: { text: string; to: 'activities' } | null;
  terms: AutoTermView[];
  unmet: string[];
  alternatives: AutoAltView[];
  /** "지금 트랙 그대로면 … ›"(다른 기준 한 줄). 기준이 하나면 null */
  other: { text: string; basis: AutoBasisId } | null;
  /** "내 로드맵과 다른 점 n"(같으면 0) */
  diff: { count: number; text: string };
  /** 남은 정규 학기 수(lib/roadmap regularTerms) */
  regularCount: number;
}

export interface AutoPlanInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  isDept?: boolean;
  basis?: AutoBasisId;
  /** "바꾸면" 기준의 바꾸기(기본: 학생의 plannedChange) */
  request?: ChangeRequest | null;
  conditions?: Partial<AutoConditions>;
  swaps?: AutoSwap[];
  /** 먼저 넣을 목표 과목. 기본은 로드맵 목표(goalJobId)의 과목(lib/career goalCourseCodes, 기준 계획과 같은 값) */
  prefer?: string[];
}

const a = ko.autoPlan;

const dotOf = (i: Pick<AutoItem, 'category' | 'area' | 'reason'>): string =>
  i.category === '전공기초' ? 'major-basic' : i.category === '전공필수' ? 'major-required' : i.category === '전공선택' ? 'major-elective' : i.area === 'liberal' ? (i.reason.kind === 'liberal-required' ? 'liberal-required' : 'liberal') : 'free';

const shortOf = (i: Pick<AutoItem, 'category' | 'area'>): string => (i.category ? shortKind(i.category) : i.area === 'liberal' ? shortKind('교양') : shortKind('일반선택'));

export function reasonText(r: AutoItem['reason'], area?: AutoItem['area']): string {
  // 목표 과목이 전공으로 인정되지 않아 일반선택 자리에 넣었으면 "목표 때문에 넣음"(AE-2)
  if (r.kind === 'prefer' && area === 'free') return a.reasonPreferFree;
  return r.kind === 'one-semester' ? a.reason['one-semester'](r.semester) : a.reason[r.kind];
}

export function itemName(cur: Curriculum, i: Pick<AutoItem, 'code' | 'category' | 'area' | 'liberalArea' | 'source'>): string {
  if (i.code) return courseName(cur, i.code);
  if (i.source === 'kmooc') return a.customName.kmooc;
  if (i.liberalArea) return a.placeholder.liberalArea(i.liberalArea);
  if (i.category) return a.placeholder.major(shortKind(i.category));
  return i.area === 'liberal' ? a.placeholder.liberal : a.placeholder.free;
}

const rowOf = (cur: Curriculum, term: number, i: AutoItem, n: number, swappable: boolean): AutoRow => ({
  key: `${term}:${i.code ?? `x${n}`}`,
  code: i.code,
  term,
  short: shortOf(i),
  dot: i.source === 'kmooc' ? 'source' : dotOf(i),
  name: itemName(cur, i),
  credits: a.termCredits(i.credits),
  reason: i.source === 'kmooc' ? a.kmooc : reasonText(i.reason, i.area),
  check: i.offeringCheck ? a.offeringCheck : null,
  swappable,
});

/** 계획의 학기 칸, 그다음 계절학기 칸 */
export function termViews(cur: Curriculum, plan: AutoPlan): AutoTermView[] {
  const out: AutoTermView[] = [];
  for (const t of plan.terms) {
    const extra = isExtraTerm(t.term);
    out.push({
      key: `t${t.term}`,
      term: t.term,
      title: a.termTitle(extra ? a.extraTerm : termLabel(t.term), calendarLabel(t.calendar)),
      extra,
      credits: a.termCredits(t.credits + t.outside),
      rows: t.items.map((i, n) => rowOf(cur, t.term, i, n, !!i.code && i.source === 'regular')),
    });
  }
  // 계절학기 칸은 정규 학기 뒤에 모아 둔다(PC 두 열에서 정규 학기가 나란히 오게)
  for (const s of plan.seasons) {
    out.push({
      key: `s${s.afterTerm}`,
      term: s.afterTerm,
      title: a.season(s.calendar.year, s.season),
      extra: false,
      credits: a.termCredits(s.credits),
      rows: s.items.map((i, n) => ({ ...rowOf(cur, s.afterTerm, i, n, false), key: `s${s.afterTerm}:${n}`, reason: s.source === 'regular' ? a.extra.seasonal : a.extra.exchange })),
    });
  }
  return out;
}

export function unmetTexts(cur: Curriculum, plan: AutoPlan): string[] {
  return plan.unmet.map((u) => {
    switch (u.kind) {
      case 'course':
        return u.why === 'no-offering' ? a.unmetNoOffering(courseName(cur, u.code)) : a.unmetCourse(courseName(cur, u.code));
      case 'credits':
        return a.unmetCredits(itemName(cur, { code: null, category: u.category, area: u.area, liberalArea: u.liberalArea, source: 'regular' }), u.credits);
      case 'points':
        return a.unmetPoints(u.points);
      case 'problems':
        return a.unmetProblems(u.count);
    }
  });
}

/** 결론 앞 "4학년 두 학기에" / "4학년 2학기에" / "남은 3학기에" */
function whenText(plan: AutoPlan): string {
  const terms = plan.terms.map((t) => t.term);
  if (terms.length === 1) return a.when.one(termLabel(terms[0]));
  const years = new Set(terms.map((t) => Math.ceil(t / 2)));
  if (terms.length === 2 && years.size === 1 && !terms.some(isExtraTerm)) return a.when.two([...years][0]);
  return a.when.many(terms.length);
}

/** 조건대로 되면 그 안, 아니면 되는 대안(한 학기 더 → 계절학기). 기준 계획(lib/change referenceRoadmap)과 같은 고르기 */
export function shownPlan(result: AutoPlanResult): { plan: AutoPlan; shown: AutoPlanScreen['shown'] } {
  return pickPlan(result);
}

/** 계획 과목과 로드맵 과목(계획 첫 학기부터)이 다른 수: 한쪽에만 있거나 학기가 다른 과목 */
export function diffCount(plan: AutoPlan, roadmap: Pick<Roadmap, 'terms'>): number {
  const mine = new Map<string, number>();
  for (const t of roadmap.terms) if (t.term >= plan.firstTerm) for (const i of t.items) if (i.kind === 'course' && i.status !== 'dropped' && !mine.has(i.code)) mine.set(i.code, t.term);
  const auto = new Map<string, number>();
  for (const t of plan.terms) for (const i of t.items) if (i.code) auto.set(i.code, t.term);
  const codes = new Set([...mine.keys(), ...auto.keys()]);
  return [...codes].filter((c) => mine.get(c) !== auto.get(c)).length;
}

export function buildAutoPlan(input: AutoPlanInput): AutoPlanScreen {
  const { student, roadmap, cur } = input;
  const bases = input.request !== undefined ? autoBases(student, roadmap, cur, input.request) : autoBases(student, roadmap, cur);
  const basis = bases.find((b) => b.id === input.basis) ?? bases.find((b) => b.id === 'change') ?? bases[0];
  const regular = regularTerms(student, roadmap);
  const defaults: AutoConditions = { termCredits: 18, extras: NO_EXTRAS, targetTerm: null };
  const conditions: AutoConditions = { ...defaults, ...input.conditions, extras: { ...NO_EXTRAS, ...input.conditions?.extras } };
  const swaps = (input.swaps ?? []).filter((s) => s.from !== s.to);
  // 목표 과목은 지금 조합에서 고른 것이라 "지금 조합대로" 기준에만 먼저 넣는다(바꾸는 학과·트랙 기준에 넣으면 그 조합의 전공 자리를 밀어낸다)
  const goal = input.prefer ?? goalCourseCodes(student, roadmap, cur);
  const preferOf = (b: AutoBasis): { prefer?: string[] } => (b.id === 'now' && goal.length > 0 ? { prefer: goal } : {});
  const result = autoPlanFor(student, roadmap, basis, cur, {
    ...preferOf(basis),
    termCredits: conditions.termCredits,
    extras: conditions.extras,
    ...(conditions.targetTerm ? { targetTerm: conditions.targetTerm } : {}),
    fixed: swaps.map((s) => ({ term: s.term, code: s.to })),
    exclude: swaps.map((s) => s.from),
    labels: a.customName,
  });
  const { plan, shown } = shownPlan(result);
  // 결론 한 줄은 summary/viewModel 한 곳에서(T-1). 늦춘 안을 보이면 목표 학기에 마치는 방법 한 줄을 따로
  const headline = planHeadline(plan, shown, whenText(plan));
  const toTarget = planToTarget(shown, result.alternatives?.extras ?? null);
  const note = shown === 'extras' ? a.showing.extras : shown === 'later' ? a.showing.later : plan.extendedCap ? a.extendedCap : null;

  const basisLabel = (b: AutoBasis) => (b.id === 'now' ? a.basisNow(!!input.isDept) : a.basisChange(cur.units.get(b.request!.unit)?.name ?? b.request!.unit));
  const creditsSeq = (p: AutoPlan) => a.creditsSeq(p.terms.map((t) => t.credits + t.outside), p.seasons.reduce((s, x) => s + x.credits, 0));
  const alternatives: AutoAltView[] = result.alternatives
    ? (['extras', 'later'] as const).map((id) => {
        const p = result.alternatives![id];
        return { id, text: a.altRow(a.alt[id], p.verdict.ok ? degreeText(p.verdict.graduation) : a.hard, creditsSeq(p)), ok: p.verdict.ok, shown: shown === id };
      })
    : [];

  // 다른 기준 한 줄: 기본 조건으로 센 그 기준의 졸업 시기와 남은 전공
  const otherBasis = bases.find((b) => b.id !== basis.id) ?? null;
  let other: AutoPlanScreen['other'] = null;
  if (otherBasis) {
    const o = shownPlan(autoPlanFor(student, roadmap, otherBasis, cur, { labels: a.customName, ...preferOf(otherBasis) })).plan;
    const when = o.verdict.ok ? degreeText(o.verdict.graduation) : a.hard;
    other = { basis: otherBasis.id, text: otherBasis.id === 'now' ? a.other(basisLabel(otherBasis), when, o.start.majorRemaining) : a.otherChange(basisLabel(otherBasis), when, o.start.majorRemaining) };
  }
  const n = diffCount(plan, roadmap);
  const maxTarget = Math.min(12, regular.target + 2);
  return {
    bases: bases.map((b) => ({ id: b.id, label: basisLabel(b), selected: b.id === basis.id })),
    basis,
    conditions,
    defaults,
    targetOptions: Array.from({ length: maxTarget - regular.target + 1 }, (_, i) => regular.target + i).map((term) => ({ term, label: a.targetOption(degreeText(graduationCalendar(basis.student, term)), term === regular.target) })),
    result,
    plan,
    shown,
    headline,
    tone: plan.verdict.ok && shown === 'main' && pointsShort(plan) === 0 ? 'ok' : 'warn',
    pointsGo: plan.verdict.ok && pointsShort(plan) > 0 ? { text: a.pointsGo, to: 'activities' } : null,
    note,
    toTarget,
    terms: termViews(cur, plan),
    // 비교과 부족은 결론 한 줄이 말하면 목록에서 뺀다(D-016: 같은 숫자 한 번)
    unmet: unmetTexts(cur, plan.verdict.ok ? { ...plan, unmet: plan.unmet.filter((u) => u.kind !== 'points') } : plan),
    alternatives,
    other,
    diff: { count: n, text: n > 0 ? a.diff(n) : a.same },
    regularCount: regular.count,
  };
}

/** 과목을 누르면 보일 바꿀 과목 목록 */
export function swapChoices(screen: Pick<AutoPlanScreen, 'basis' | 'plan'>, cur: Curriculum, term: number, code: string): { code: string; name: string; credits: string }[] {
  return swapOptions(screen.basis.student, cur, screen.plan, term, code).map((c) => ({ code: c, name: courseName(cur, c), credits: a.termCredits(cur.catalog.get(c)?.credits ?? 0) }));
}
