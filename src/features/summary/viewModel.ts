// "답이 하나로"(T-1): 결론 문장을 만드는 곳은 여기 한 곳이다. 홈 "내 졸업 계획 3문장"·자주 묻는 다섯 가지·통합 검색 답 카드·
// 로드맵 자동 배치 결론 한 줄·빠른 계획 결과가 모두 이 함수들을 쓴다. 계산은 하지 않는다: 기준 계획(lib/change referenceRoadmap)과
// 그 계획의 졸업 내비(criticalPath)·엔진 report·정규 학기(regularTerms)·정규 학기에 마치는 방법(wayToTarget) 값을 받아 문장만 만든다.
import { ko } from '../../content/ko';
import { BundleError, matchInVersion, selectBundle, type Bundle, type Curriculum } from '../../lib/curriculum/load';
import type { Report } from '../../lib/engine';
import { termLabel } from '../../lib/engine/graduation';
import type { ReferencePlan, ShownPlan, WayToTarget } from '../../lib/change';
import { calendarLabel, calendarOf, withCombination, type AutoPlan, type CalendarTerm, type CriticalPath, type GraduationCalendar, type PlanItem, type RegularTerms, type Roadmap } from '../../lib/roadmap';
import type { Student } from '../../lib/curriculum/schema';
import type { Destination } from '../demo/screens';
import { courseLabel, courseName } from '../names';
import { creditPair, expectedGraduation } from '../numbers';

const m = ko.summary;
const deg = (g: Pick<GraduationCalendar, 'degree'>) => ko.nav.degree(g.degree.year, g.degree.month);

// ---------- 결론 한 줄(자동 배치) ----------

/** 자동 배치 판정(비교과 부족 점수는 없으면 0으로 본다: 테스트·옛 값) */
type Verdict = Omit<AutoPlan['verdict'], 'points'> & { points?: number };
export type VerdictOf = { verdict: Verdict };
/** 계획한 비교과를 다 해도 모자란 포인트(#77) */
export const pointsShort = (plan: VerdictOf): number => Math.max(0, plan.verdict.points ?? 0);
/** "학점은 2028년 2월에 다 채워요 · 비교과 110점이 더 필요해요" */
export const pointsLine = (degree: string, points: number): string => `${ko.autoPlan.creditsBy(degree)} · ${ko.autoPlan.pointsMore(points)}`;

/**
 * 자동 배치 결론 한 줄(로드맵 머리·빠른 계획 결과): 보인 안 하나만 말한다. "어려워요"와 "가능"을 한 문장에 두지 않고,
 * 더 빨리 마치는 방법은 toTarget(아래 한 줄)으로 따로 둔다.
 */
export function planHeadline(plan: VerdictOf, shown: ShownPlan, when: string): string {
  const d = deg(plan.verdict.graduation);
  if (!plan.verdict.ok) return ko.autoPlan.hard;
  // #77: 교과는 채우지만 비교과가 모자라면 "졸업 가능"이라고 하지 않고 교과 기준 연월과 모자란 점수를 함께 말한다
  const points = pointsShort(plan);
  if (points > 0) return pointsLine(d, points);
  if (shown === 'main') return ko.autoPlan.ok(when, d);
  return shown === 'extras' ? ko.autoPlan.hardSeasonal(d) : ko.autoPlan.hardLater(d);
}

/** 보인 안이 "한 학기 더"이고 계절학기 안이 목표 학기에 되면: "2028년 2월에 졸업하려면 계절학기 4학점을 더 들어요" */
export function planToTarget(shown: ShownPlan, extras: (VerdictOf & Pick<AutoPlan, 'seasons'>) | null): string | null {
  if (shown !== 'later' || !extras || !extras.verdict.ok) return null;
  const seasonal = extras.seasons.reduce((a, s) => a + s.credits, 0);
  return seasonal > 0 ? ko.autoPlan.toTarget(deg(extras.verdict.graduation), seasonal) : null;
}

// ---------- ① 언제 졸업하나 ----------

export interface WhenAnswer {
  /** "2028년 2월에 졸업할 수 있어요" / "지금 계획이면 2028년 8월이에요" */
  text: string;
  tone: 'ok' | 'warn';
  /** "2028년 8월"(예상 졸업, features/numbers expectedGraduation과 같은 글자) */
  degree: string;
  lateTerms: number;
  /** "정규보다 한 학기 늦어요"(늦을 때만) */
  late: string | null;
  /** 늦는 이유 한 줄(늦을 때만) */
  why: string | null;
  /** "2028년 2월에 졸업하려면 …"(늦을 때만) */
  way: string | null;
  /** 계획한 비교과를 다 해도 모자란 포인트(#77). 0보다 크면 text가 "학점은 … 다 채워요 · 비교과 n점이 더 필요해요"이고 비교과 계획으로 가는 버튼을 보인다 */
  points: number;
}

export function whenAnswer(input: {
  nav: Pick<CriticalPath, 'graduation'>;
  regular: Pick<RegularTerms, 'graduation' | 'count'>;
  reference: Pick<ReferencePlan, 'source' | 'result'>;
  /** 졸업 내비 띠 문장(내 로드맵이 기준일 때 늦는 이유) */
  navLead: string;
  way: WayToTarget | null;
  cur: Curriculum;
  /** 기준 계획대로 해도 모자란 비교과 포인트(점검 shortfall.points). 없으면 0 */
  points?: number;
}): WhenAnswer {
  const g = expectedGraduation(input.nav, input.regular);
  const points = Math.max(0, input.points ?? 0);
  if (g.lateTerms === 0) {
    if (points > 0) return { text: pointsLine(g.degree, points), tone: 'warn', degree: g.degree, lateTerms: 0, late: null, why: null, way: null, points };
    return { text: m.when.onTime(g.degree), tone: 'ok', degree: g.degree, lateTerms: 0, late: null, why: null, way: null, points: 0 };
  }
  const main = input.reference.source === 'auto' ? (input.reference.result?.main ?? null) : null;
  let why = input.navLead;
  if (main && main.verdict.remainingCredits > 0) why = m.why.credits(input.regular.count, main.termCredits, main.verdict.remainingCredits);
  else if (main) {
    const course = main.unmet.find((u) => u.kind === 'course');
    if (course && course.kind === 'course') why = m.why.course(courseName(input.cur, course.code));
  }
  const w = input.way;
  const way = w ? m.way(g.regular, m.how(w.change ? (input.cur.units.get(w.change)?.name ?? w.change) : null, w.seasonal, w.termCredits, w.extendedCap)) : m.noWay;
  return { text: points > 0 ? `${m.when.late(g.degree)} · ${ko.autoPlan.pointsMore(points)}` : m.when.late(g.degree), tone: 'warn', degree: g.degree, lateTerms: g.lateTerms, late: m.when.lateTag(g.lateTerms), why, way, points };
}

// ---------- ② 무엇이 남았나 ----------

/** 한 과목 학점으로 어림(선택필수교양 영역 과목은 대부분 3학점). 교양을 과목 수로 말할지 고를 때만 쓴다 */
const AREA_COURSE_CREDITS = 3;

/** "전공 39학점, 교양 1과목이 남았어요". 숫자는 엔진 report 그대로(전공은 자리마다 남은 학점의 합) */
export function leftAnswer(report: Pick<Report, 'remaining' | 'liberal' | 'liberalDetail' | 'slots'>): { text: string; done: boolean } {
  const major = report.slots.reduce((a, s) => a + Math.max(0, s.required - s.earned), 0);
  const liberal = Math.max(0, report.liberal.required - report.liberal.earned);
  const d = report.liberalDetail;
  const courses = (d ? d.required.filter((g) => !g.done).length : 0) + (d?.distribution?.needAreas ?? 0);
  const parts: string[] = [];
  if (major > 0) parts.push(m.leftPart.major(major));
  if (liberal > 0 && !(courses > 0 && liberal <= courses * AREA_COURSE_CREDITS)) parts.push(m.leftPart.liberal(liberal));
  else if (courses > 0) parts.push(m.leftPart.liberalCourses(courses));
  const rest = report.remaining.credits - major - liberal;
  if (rest > 0) parts.push(parts.length > 0 ? m.leftPart.free(rest) : m.leftPart.credits(rest));
  if (parts.length === 0) return { text: m.leftDone, done: true };
  return { text: m.left(parts), done: false };
}

/** "총학점 75 / 130". 일반선택을 넘게 들어 전공 학점이 더 필요하면 남은 학점이 130 - 75보다 많다는 것을 밝힌다 */
export function totalLine(total: Pick<Report['total'], 'earned' | 'required'>, remaining: number): string {
  const gap = Math.max(0, total.required - total.earned);
  return remaining > gap ? m.totalOver(total.earned, total.required, remaining) : m.total(total.earned, total.required);
}

/**
 * 학점 한 줄: 총학점·전공·교양의 "들은 / 필요"(넘게 들은 학점은 필요 학점에서 멈춘다, features/numbers creditPair).
 * 전공은 자리마다 필요 학점에서 멈춘 값의 합이라 (필요 − 들은)이 leftAnswer의 남은 전공 학점과 같다
 */
export function creditLine(report: Pick<Report, 'total' | 'slots' | 'liberal'>): string {
  const major = report.slots.reduce((a, s) => ({ earned: a.earned + Math.min(s.earned, s.required), required: a.required + s.required }), { earned: 0, required: 0 });
  const part = (label: string, earned: number, required: number) => `${label} ${creditPair(earned, required).text}`;
  return [part(m.creditPart.total, report.total.earned, report.total.required), part(m.creditPart.major, major.earned, major.required), part(m.creditPart.liberal, report.liberal.earned, report.liberal.required)].join(' · ');
}

// ---------- ③ 지금 할 일 하나 ----------

export interface NowAnswer {
  text: string;
  /** 버튼 하나: 그 일을 하는 화면 */
  to: Destination;
  button: string;
}

export function nowAnswer(todos: readonly { title: string; to: Destination }[]): NowAnswer {
  const top = todos[0];
  return top ? { text: top.title, to: top.to, button: m.nowGo } : { text: m.nowNone, to: 'roadmap', button: m.nowRoadmap };
}

// ---------- 다음 학기에 들을 과목 ----------

/** 이수구분 칩(W-3 홈): 전공기초·전공필수·전공선택·교양·일반선택. 색은 화면이 kind로 고른다 */
export type CourseKind = 'basic' | 'required' | 'elective' | 'liberal' | 'free';

export interface CourseChip {
  name: string;
  /** 학점(0이면 아직 모름) */
  credits: number;
  kind: CourseKind;
  /** 칩 글자: "전기"·"전필"·"전선"·"교양"·"일선" */
  kindLabel: string;
}

export interface TermCourses {
  key: string;
  term: number;
  /** "4학년 1학기(2027-1)" */
  title: string;
  names: string[];
  /** 과목마다 이수구분 칩과 학점(names와 같은 순서) */
  courses: CourseChip[];
  /** 그 학기 학점 합 */
  credits: number;
}

const placeholder = (i: Extract<PlanItem, { kind: 'credits' }>): string => {
  const a = ko.autoPlan.placeholder;
  if (i.label) return i.label;
  if (i.liberalArea) return a.liberalArea(i.liberalArea);
  if (i.category) return a.major(i.category);
  return i.area === 'liberal' ? a.liberal : a.free;
};

/** 학기 칸의 과목 이름(교과만: 과목·직접 입력 과목·학점 칸·해외 프로그램. 비교과·교외활동은 뺀다) */
export function itemNames(cur: Curriculum, items: readonly PlanItem[]): string[] {
  return items.flatMap((i) => {
    if (i.kind === 'course') return i.status === 'dropped' ? [] : [courseName(cur, i.code)];
    if (i.kind === 'custom' || i.kind === 'overseas') return [i.name];
    if (i.kind === 'credits') return [placeholder(i)];
    return [];
  });
}

const KIND_OF_CATEGORY = { 전공기초: 'basic', 전공필수: 'required', 전공선택: 'elective' } as const;

/** 학기 칸의 과목마다 이름·학점·이수구분(itemNames와 같은 순서·같은 과목). 조합을 만들 수 없으면 전공 과목은 전공선택으로 본다 */
export function itemCourses(cur: Curriculum, items: readonly PlanItem[], bundle: Bundle | null): CourseChip[] {
  const chip = (name: string, credits: number, kind: CourseKind): CourseChip => ({ name, credits, kind, kindLabel: m.kind[kind] });
  const versionOf = (area: string) => bundle?.slots.find((s) => s.role === area)?.version ?? (area === 'minor' ? bundle?.additions.find((a) => a.type === 'minor')?.version : undefined);
  return items.flatMap((i): CourseChip[] => {
    if (i.kind === 'course') {
      if (i.status === 'dropped') return [];
      const credits = cur.catalog.get(i.code)?.credits ?? 0;
      if (i.area === 'liberal' || i.area === 'free') return [chip(courseLabel(cur, i.code), credits, i.area)];
      const version = versionOf(i.area);
      const category = version ? matchInVersion(cur, version, i.code)?.category : undefined;
      return [chip(courseLabel(cur, i.code), credits, category ? KIND_OF_CATEGORY[category] : 'elective')];
    }
    if (i.kind === 'custom') return [chip(i.name, i.credits, i.recognition === 'liberal' ? 'liberal' : i.recognition === 'major-request' && i.majorApproved ? 'elective' : 'free')];
    if (i.kind === 'overseas') return [chip(i.name, 0, 'free')];
    if (i.kind === 'credits') return [chip(placeholder(i), i.credits, i.category ? KIND_OF_CATEGORY[i.category] : i.area === 'liberal' ? 'liberal' : i.area === 'free' ? 'free' : 'elective')];
    return [];
  });
}

/**
 * 앞으로 들을 학기(수강 중인 이번 학기 다음부터): 학기마다 과목 이름. 맨 앞이 "다음 학기에 들을 과목".
 * 기준 계획 로드맵의 칸 그대로(홈·로드맵이 같은 과목을 말한다)
 */
export function upcomingTerms(student: Student, roadmap: Pick<Roadmap, 'terms'> & Partial<Pick<Roadmap, 'program' | 'slots' | 'additions'>>, regular: Pick<RegularTerms, 'attending'>, cur: Curriculum): TermCourses[] {
  const first = student.completedTerms + (regular.attending ? 2 : 1);
  let bundle: Bundle | null = null;
  try {
    bundle = selectBundle(cur, roadmap.slots ? withCombination(student, roadmap as Roadmap) : student);
  } catch (e) {
    if (!(e instanceof BundleError)) throw e;
  }
  return [...roadmap.terms]
    .filter((t) => t.term >= first)
    .sort((a, b) => a.term - b.term)
    .map((t) => {
      const courses = itemCourses(cur, t.items, bundle);
      return {
        key: `t${t.term}`,
        term: t.term,
        title: ko.autoPlan.termTitle(t.term > 8 ? ko.autoPlan.extraTerm : termLabel(t.term), calendarLabel(calendarOf(student, t.term))),
        names: itemNames(cur, t.items),
        courses,
        credits: courses.reduce((a, c) => a + c.credits, 0),
      };
    })
    .filter((t) => t.names.length > 0);
}

/** 홈 "다음 학기에 들을 과목" 카드 맨 위 답: "다음 학기 6과목 · 18학점" */
export const nextHeadline = (term: Pick<TermCourses, 'courses' | 'credits'> | undefined): string => (term ? m.nextHead(term.courses.length, term.credits) : m.nextNone);

// ---------- 자주 묻는 다섯 가지 ----------

export type QuestionId = 'when' | 'next' | 'required' | 'change' | 'points';
export const QUESTION_IDS: readonly QuestionId[] = ['when', 'next', 'required', 'change', 'points'];

export interface QuickAnswer {
  id: QuestionId;
  question: string;
  answer: string;
  /** 짧은 결론 하나(W-3 홈 카드): "전공필수 9과목 남음" */
  short: string;
  /** 긴 내용(과목 목록 등): "자세히"를 눌러야 보인다. 없으면 빈 배열 */
  detail: string[];
  /** "자세히": 답의 근거 화면 */
  to: Destination;
}

export interface ChangeOutlook {
  unit: string;
  plan: VerdictOf;
  /** 계절학기를 넣은 안(보인 안이 늦을 때만) */
  extras: (VerdictOf & Pick<AutoPlan, 'seasons'>) | null;
}

export function changeAnswer(outlook: ChangeOutlook | null, regular: Pick<RegularTerms, 'graduation'>): string {
  if (!outlook) return m.a.changeNone;
  if (!outlook.plan.verdict.ok) return m.a.changeHard(outlook.unit);
  const base = m.a.change(outlook.unit, deg(outlook.plan.verdict.graduation));
  const late = outlook.plan.verdict.graduation.term > regular.graduation.term;
  const ex = outlook.extras;
  if (!late || !ex || !ex.verdict.ok || ex.verdict.graduation.term >= outlook.plan.verdict.graduation.term) return base;
  const seasonal = ex.seasons.reduce((a, s) => a + s.credits, 0);
  return seasonal > 0 ? `${base} · ${m.a.changeWay(deg(ex.verdict.graduation), seasonal)}` : base;
}

/** 트랙 바꾸면? 짧은 결론: "융합보안학과로 바꾸면 2028년 8월 졸업" */
export function changeShort(outlook: ChangeOutlook | null): string {
  if (!outlook) return m.short.changeNone;
  return outlook.plan.verdict.ok ? m.short.change(outlook.unit, deg(outlook.plan.verdict.graduation)) : m.short.changeHard(outlook.unit);
}

/** 트랙 바꾸면? 긴 내용("자세히"): 다른 화면·검색과 같은 온전한 답 문장(계절학기로 정규 학기에 마치는 방법까지). 짧은 결론과 같으면 비운다 */
export function changeDetail(outlook: ChangeOutlook | null, regular: Pick<RegularTerms, 'graduation'>): string[] {
  const full = changeAnswer(outlook, regular);
  return full === changeShort(outlook) ? [] : [full];
}

/** 전공기초·전공필수 가운데 아직 안 들었고 이번 학기에 듣고 있지도 않은 과목 */
export function requiredLeft(report: Pick<Report, 'slots'>, enrolled: ReadonlySet<string>): string[] {
  return [...new Set(report.slots.flatMap((s) => s.missingRequired))].filter((c) => !enrolled.has(c));
}

export interface PlanSummary {
  when: WhenAnswer;
  left: { text: string; done: boolean };
  now: NowAnswer;
  /** 맨 앞 = 다음 학기 */
  terms: TermCourses[];
  source: ReferencePlan['source'];
  sourceText: string;
  answers: QuickAnswer[];
  /**
   * 학점 한 줄(AC-1): "총학점 96 / 130 · 전공 30 / 78 · 교양 28 / 28". ②와 같은 판정(report)으로 세어 "전공 a / b"의 b − a가 ②의 남은 전공 학점과 같다.
   * 총학점을 모르면(옛 값) null
   */
  creditLine: string | null;
  /** 카드에 한 번 작게 보이는 기준: "자동으로 짠 계획 · 2026-2학기 포함 기준" */
  basisText: string;
  /** ② 아래 작은 줄: 총학점. 남은 학점이 (130 - 딴 학점)보다 많으면 왜인지 함께(두 숫자가 서로 달라 보이지 않게) */
  totalLine: string | null;
}

export function buildPlanSummary(input: {
  student: Student;
  cur: Curriculum;
  /** 기준 계획 조합으로 센 엔진 report(지금 들은 것) */
  report: Pick<Report, 'remaining' | 'liberal' | 'liberalDetail' | 'slots' | 'extracurricular'> & Partial<Pick<Report, 'total'>>;
  reference: Pick<ReferencePlan, 'source' | 'result' | 'roadmap'>;
  nav: Pick<CriticalPath, 'graduation'> & { check?: Pick<CriticalPath['check'], 'shortfall'> };
  navLead: string;
  regular: Pick<RegularTerms, 'graduation' | 'count' | 'attending'>;
  way: WayToTarget | null;
  todos: readonly { title: string; to: Destination }[];
  change: ChangeOutlook | null;
  isDept: boolean;
  /** 비교과 졸업 기준 점수 */
  pointsTotal: number;
  /** 판정에 넣은 마지막 학기(이번 학기 포함이면 current). 없으면 기준 글자에 학기를 붙이지 않는다 */
  basisTerm?: { calendar: CalendarTerm; current: boolean } | null;
}): PlanSummary {
  const { student, cur, report, reference } = input;
  const when = whenAnswer({ nav: input.nav, regular: input.regular, reference, navLead: input.navLead, way: input.way, cur, points: input.nav.check?.shortfall?.points ?? 0 });
  const terms = upcomingTerms(student, reference.roadmap, input.regular, cur);
  const enrolled = new Set(reference.roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' ? [i.code] : []))));
  const req = requiredLeft(report, enrolled);
  const points = report.extracurricular.remaining;
  const next = terms[0];
  const answers: QuickAnswer[] = [
    { id: 'when', question: m.q.when, answer: when.lateTerms > 0 && when.way ? `${when.text} · ${when.way}` : when.text, short: when.text, detail: when.way ? [when.way] : [], to: 'navigate' },
    { id: 'next', question: m.q.next, answer: next ? m.a.next(next.title, next.names) : m.nextNone, short: nextHeadline(next), detail: next ? next.names : [], to: 'roadmap' },
    {
      id: 'required',
      question: m.q.required,
      answer: req.length > 0 ? m.a.required(req.length, req.map((c) => courseName(cur, c))) : m.a.requiredNone,
      short: req.length > 0 ? m.short.required(req.length) : m.short.requiredNone,
      detail: req.map((c) => courseName(cur, c)),
      to: 'status',
    },
    { id: 'change', question: m.q.change(input.isDept), answer: changeAnswer(input.change, input.regular), short: changeShort(input.change), detail: changeDetail(input.change, input.regular), to: 'change' },
    { id: 'points', question: m.q.points, answer: points > 0 ? m.a.points(points, input.pointsTotal) : m.a.pointsDone(input.pointsTotal), short: points > 0 ? m.short.points(points) : m.short.pointsDone(input.pointsTotal), detail: points > 0 ? [m.short.pointsBasis(input.pointsTotal)] : [], to: 'activities' },
  ];
  return {
    when,
    left: leftAnswer(report),
    totalLine: report.total ? totalLine(report.total, report.remaining.credits) : null,
    now: nowAnswer(input.todos),
    terms,
    source: reference.source,
    sourceText: m.source[reference.source],
    creditLine: report.total ? creditLine(report as Pick<Report, 'total' | 'slots' | 'liberal'>) : null,
    basisText: input.basisTerm ? m.basis(m.sourceName[reference.source], calendarLabel(input.basisTerm.calendar), input.basisTerm.current) : m.source[reference.source],
    answers,
  };
}

/** 통합 검색: 다섯 질문을 문장 그대로(띄어쓰기·물음표는 보지 않음) 치면 그 답. 같은 질문의 다른 말("학과 바꾸면 …")도 받는다 */
export function matchQuestion(q: string): QuestionId | null {
  const flat = (s: string) => s.toLowerCase().replace(/[^가-힣a-z0-9]/g, '');
  const v = flat(q);
  if (v.length < 4) return null;
  const table: [QuestionId, string[]][] = [
    ['when', [m.q.when]],
    ['next', [m.q.next]],
    ['required', [m.q.required]],
    ['change', [m.q.change(false), m.q.change(true)]],
    ['points', [m.q.points]],
  ];
  for (const [id, list] of table) if (list.some((x) => flat(x) === v)) return id;
  return null;
}
