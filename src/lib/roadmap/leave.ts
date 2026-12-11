// 휴학·군휴학 타임머신: 지금 로드맵을 복사해 휴학을 넣은 "휴학 판"을 만들고 지금 판과 나란히 비교한다. 지금 판은 바꾸지 않는다.
// 규칙은 src/data/rules/leave.json(학교 홈페이지 휴학 6248, 복학 6249, 일반휴학신청자상담제도 6250, 군e-러닝 6243, 비교과 포인트 6220 원문).
// 학기 순번은 다닌 학기만 세므로 휴학해도 순번은 그대로이고, 쉰 학기만큼 그 뒤 학기의 달력 학기가 밀린다(terms.ts calendarOf의 plannedLeaves).
// 한 학기(홀수 학기)를 쉬면 그 뒤 학기의 1·2학기가 뒤바뀌어, 한 학기에만 열리는 과목은 다른 학기로 옮겨야 한다.
// 오늘 날짜는 읽지 않는다. 학사일정(휴·복학 신청 기간, 개강일)은 인자로 받는다. 문장은 만들지 않는다(features/timemachine/viewModel.ts).
import { z } from 'zod';
import leaveJson from '../../data/rules/leave.json';
import { inYears, selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, Student } from '../curriculum/schema';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { checkRoadmap, withCombination, type RoadmapCheck } from './check';
import { criticalPath, graduationCalendar, type CriticalPath, type GraduationCalendar } from './critical-path';
import { earliestTermFor, plannedTerms, withCourse } from './place';
import type { PlanItem, Roadmap } from './schema';
import { calendarLabel, calendarOf, isOffered, parseCalendar, semesterOf, semestersBetween, shift, unmetPrerequisites, type CalendarTerm } from './terms';

const Months = z.record(z.enum(['1', '2']), z.array(z.number().int().min(1).max(12)));
const KindRuleSchema = z.object({
  label: z.string(),
  perTime: z.array(z.number().int()).nullable(),
  totalTerms: z.number().int().nullable(),
  militaryExcluded: z.boolean(),
  /** 신입생이 입학한 해에 할 수 있는지. false: 할 수 없음(병역·질병 제외), null: 원문에 없음 */
  freshmanFirstYear: z.boolean().nullable(),
  applyMonths: Months.nullable(),
  applyDaysBefore: z.number().int().optional(),
  midtermGrade: z.boolean().optional(),
  returnBeforeQuarter: z.boolean().optional(),
  counselingRequired: z.boolean(),
  approval: z.string().nullable(),
  /** false면 종류 목록에만 두고 계산하지 않는다(모성보호휴학) */
  calculated: z.boolean(),
  source: z.string(),
});
export const LeaveRulesSchema = z.object({
  checkedAt: z.string(),
  kinds: z.object({ general: KindRuleSchema, military: KindRuleSchema, startup: KindRuleSchema, maternity: KindRuleSchema }),
  militaryELearning: z.object({ maxCredits: z.number().int(), regularTermsOnly: z.boolean(), gradeMovesToTermBeforeLeave: z.boolean(), noRetakeInRegularTerm: z.boolean(), source: z.string() }),
  pointsDuringLeave: z.object({ cap: z.number().int(), onlyApprovedPrograms: z.boolean(), source: z.string() }),
  return: z.object({ applyMonths: Months, mustReturnOrExtend: z.boolean(), source: z.string() }),
  semester: z.object({ start: z.object({ 1: z.string(), 2: z.string() }), weeks: z.number().int(), source: z.string() }),
  unknown: z.object({ curriculumAfterReturn: z.string() }),
});
export type LeaveRules = z.infer<typeof LeaveRulesSchema>;
export type LeaveKind = keyof LeaveRules['kinds'];
export const LEAVE_KINDS: readonly LeaveKind[] = ['general', 'military', 'startup', 'maternity'];

let cached: LeaveRules | null = null;
export const leaveRules = (): LeaveRules => (cached ??= LeaveRulesSchema.parse(leaveJson));

/** 학사일정의 한 줄(lib/calendar의 CalendarEvent와 같은 모양). 이 모듈은 lib/calendar를 가져오지 않고 값만 받는다 */
export interface LeaveCalendarEvent {
  start: string;
  end: string;
  name: string;
  kind?: string;
}

/** 학생의 지난 휴학(Student.pastLeaves) 가운데 그 종류로 쉰 학기 수 */
export function usedLeaveTerms(student: Pick<Student, 'pastLeaves'>, kind: LeaveKind): number {
  return (student.pastLeaves ?? []).filter((l) => l.kind === kind).reduce((a, l) => a + l.terms, 0);
}

export interface LeaveRequest {
  kind: LeaveKind;
  /** 휴학을 시작할 달력 학기(예: "2027-1"). 군휴학은 입영 월로 정하므로 비워도 된다 */
  start?: string;
  /** 쉴 학기 수(일반·창업·모성보호) */
  terms?: number;
  /** 군입대휴학: 입영 월과 전역 예정 월(YYYY-MM) */
  enlist?: string;
  discharge?: string;
  /** 지금까지 쓴 일반휴학·창업휴학 학기 수(통산 한도를 셀 때). 비우면 학생의 지난 휴학(pastLeaves)으로 센다 */
  usedGeneral?: number;
  usedStartup?: number;
  /** 휴학 중에 하려는 비교과 포인트(학교가 인정하는 프로그램) */
  leavePoints?: number;
}

export type LeaveIssue =
  /** 1회에 쉴 수 있는 학기 수가 아님(일반 1·2학기, 창업 2학기 이하) */
  | { kind: 'per-time'; leave: LeaveKind; terms: number; allowed: number[] }
  /** 통산 한도를 넘음(일반 6학기, 군휴학 제외 / 창업 4학기) */
  | { kind: 'over-total'; leave: LeaveKind; used: number; terms: number; total: number }
  /** 신입생은 병역·질병이 아니면 입학한 해에 일반휴학을 할 수 없다 */
  | { kind: 'freshman-year'; year: number }
  /** 계산하지 않는 휴학(모성보호): 종류 목록에만 둔다 */
  | { kind: 'not-calculated'; leave: LeaveKind }
  /** 시작 학기가 지금 다니는 학기보다 앞 */
  | { kind: 'start-in-past'; start: string; upcoming: string }
  /** 전역 예정 월이 입영 월보다 앞이거나 같음 */
  | { kind: 'bad-service'; enlist: string; discharge: string }
  /** 휴학 중 비교과는 학교가 인정하는 프로그램만 200포인트까지 */
  | { kind: 'leave-points-cap'; points: number; cap: number };

/** 군휴학: 전역 월로 본 복학 학기. yes 그 학기에 복학 가능, maybe 전역 날짜가 수업일수 1/4 무렵이라 날짜에 따라 다름, 그 다음 학기는 확실히 가능 */
export interface MilitaryReturn {
  term: string;
  /** 1/4 규칙으로 앞 학기에 복학할 수도 있는 경우 그 학기와 대략의 기준 날짜 */
  maybe: { term: string; quarterDate: string } | null;
  /** 입영이 중간고사 뒤라 중간고사 성적을 그 학기 성적으로 인정받을 수 있음(신청 필요) */
  midtermOption: boolean;
  /** 입영 학기(휴학 시작 학기) */
  startTerm: string;
}

export interface Period {
  start: string;
  end: string;
  name: string;
}

export interface TermWindow {
  /** 재학 학기 순번 범위 */
  from: number;
  to: number;
  /** 그 순번의 달력 학기(지금 판, 휴학 판) */
  before: { from: string; to: string };
  after: { from: string; to: string };
}

export interface CourseShift {
  id: string;
  code: string;
  group: string | null;
  offered: (1 | 2)[];
  before: { term: number | null; calendar: string | null };
  after: { term: number | null; calendar: string | null };
  /** 한 학기에만 열리는 과목이 복학 첫 학기에 열리는지 */
  returnTermMatch: boolean | null;
  oneYearBefore: boolean;
  oneYearAfter: boolean;
}

export interface Move {
  code: string;
  area: Area;
  from: number;
  to: number | null;
}

export interface LeaveComparison {
  request: LeaveRequest;
  issues: LeaveIssue[];
  /** 계산했는지(모성보호휴학, 잘못된 입력이면 false) */
  calculated: boolean;
  /** 쉬는 달력 학기들 */
  leaveTerms: string[];
  /** 복학 첫 학기(달력) */
  returnTerm: string | null;
  /** afterTerm번째 학기를 마치고 쉰다 */
  afterTerm: number;
  military: MilitaryReturn | null;
  /** 휴학·복학 신청 기간(학사일정에 있으면 그 날짜, 없으면 null: 원문의 신청 달을 보인다) */
  leavePeriod: Period | null;
  returnPeriod: Period | null;
  before: { check: RoadmapCheck; nav: CriticalPath; graduation: GraduationCalendar };
  after: { roadmap: Roadmap; check: RoadmapCheck; nav: CriticalPath; graduation: GraduationCalendar };
  /** 한 학기에만 열려 다른 학기로 옮긴 과목 */
  moved: Move[];
  courses: CourseShift[];
  /** 학기별 학점(순번, 달력, 지금 판, 휴학 판) */
  loads: { term: number; before: { calendar: string; credits: number }; after: { calendar: string; credits: number } }[];
  points: {
    before: { recognized: number; carriedOut: number; lost: number };
    after: { recognized: number; carriedOut: number; lost: number };
    /** 휴학 중 활동으로 인정받는 포인트(200 한도) */
    duringLeave: number;
    cap: number;
  };
  /** 트랙 변경·다전공(부전공) 신청이 가능한 재학 학기와 그 달력 학기 */
  windows: { trackChange: TermWindow | null; extraUnit: TermWindow | null };
  /** 군 e-러닝으로 채울 수 있는 학점(군휴학만, 최대 6, 남은 학점 이하) */
  eLearningCredits: number | null;
  rules: LeaveRules;
}

const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const pad = (n: number) => String(n).padStart(2, '0');
const addDays = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
const lastDayOfMonth = (ym: string): string => {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return `${ym}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
};

/** 그 달력 학기의 개강일: 학사일정의 "개강"이 있으면 그 날, 없으면 학칙의 학기 개시일(3월 1일, 9월 1일) */
export function semesterStartDate(t: CalendarTerm, events: LeaveCalendarEvent[], rules: LeaveRules = leaveRules()): string {
  const month = t.semester === 1 ? '03' : '0[89]';
  const hit = events.find((e) => new RegExp(`^${t.year}-${month}-`).test(e.start) && /개강/.test(e.name) && !/계절|상상더/.test(e.name));
  return hit?.start ?? `${t.year}-${rules.semester.start[t.semester]}`;
}

/** 수업일수 1/4 무렵(대략): 개강일 + 학기 주 수의 1/4 */
export function quarterDate(t: CalendarTerm, events: LeaveCalendarEvent[], rules: LeaveRules = leaveRules()): string {
  return addDays(semesterStartDate(t, events, rules), Math.round((rules.semester.weeks * 7) / 4));
}

/** 그 달이 속한(또는 곧 시작할) 학기: 1~6월 → 그해 1학기, 7~12월 → 그해 2학기, 단 1~2월은 그해 1학기(방학) */
const termOfMonth = (ym: string): { term: CalendarTerm; during: boolean } => {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  if (m <= 2) return { term: { year: y, semester: 1 }, during: false };
  if (m <= 6) return { term: { year: y, semester: 1 }, during: true };
  if (m <= 8) return { term: { year: y, semester: 2 }, during: false };
  return { term: { year: y, semester: 2 }, during: true };
};

/** 그 학기의 중간고사 달(학사일정에 있으면 그 달, 없으면 1학기 4월·2학기 10월) */
const midtermMonth = (t: CalendarTerm, events: LeaveCalendarEvent[]): number => {
  const month = t.semester === 1 ? '0[3-6]' : '(09|1[0-2])';
  const hit = events.find((e) => new RegExp(`^${t.year}-${month}-`).test(e.start) && /^중간고사/.test(e.name));
  return hit ? Number(hit.end.slice(5, 7)) : t.semester === 1 ? 4 : 10;
};

/**
 * 군입대휴학: 입영 월로 휴학 시작 학기를, 전역 예정 월로 복학 학기를 정한다.
 * 전역이 그 학기 수업일수 1/4이 지나기 전이면 그 학기에 복학할 수 있다(6248). 1/4 날짜는 개강일과 학기 주 수로 대략 센다.
 * 전역 달 안에 1/4 날짜가 있으면 날짜에 따라 다르므로, 확실한 다음 학기를 복학 학기로 두고 앞 학기는 maybe로 알린다.
 */
export function militaryReturn(enlist: string, discharge: string, events: LeaveCalendarEvent[], rules: LeaveRules = leaveRules()): MilitaryReturn {
  const e = termOfMonth(enlist);
  const mid = midtermMonth(e.term, events);
  const em = Number(enlist.slice(5, 7));
  const midtermOption = e.during && em > mid;
  // 전역 달 다음의 첫 학기
  const d = termOfMonth(discharge);
  // 방학 중 전역이면 곧 시작할 학기, 학기 중 전역이면 그 학기부터 본다
  const candidate = d.term;
  const q = quarterDate(candidate, events, rules);
  const monthStart = `${discharge}-01`;
  const monthEnd = lastDayOfMonth(discharge);
  let term: CalendarTerm;
  let maybe: MilitaryReturn['maybe'] = null;
  if (monthEnd < q) term = candidate;
  else if (monthStart > q) term = shift(candidate, 1);
  else {
    term = shift(candidate, 1);
    maybe = { term: calendarLabel(candidate), quarterDate: q };
  }
  return { term: calendarLabel(term), maybe, midtermOption, startTerm: calendarLabel(e.term) };
}

/** 학사일정에서 그 학기 앞의 휴·복학 신청 기간(1학기는 그해 1~2월, 2학기는 7~8월에 시작하는 것) */
export function leaveReturnPeriod(t: CalendarTerm, events: LeaveCalendarEvent[]): Period | null {
  const month = t.semester === 1 ? '0[12]' : '0[78]';
  const hit = events.find((e) => e.kind === 'leave-return' && new RegExp(`^${t.year}-${month}-`).test(e.start));
  return hit ? { start: hit.start, end: hit.end, name: hit.name } : null;
}

const withoutLeaveCourses = (r: Roadmap, term: number, item: PlanItem): Roadmap => ({ ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((i) => i !== item) } : t)) });

/**
 * 휴학 판에서 그 학기에 열리지 않게 된 과목을 들을 수 있는 학기로 옮긴다(해외 프로그램의 moveAbroadCourses와 같은 방식).
 * 1·2학기가 뒤바뀌면 서로 자리를 바꿔야 하는 경우가 많아, 열리지 않는 과목을 모두 먼저 빼고 앞 학기 과목부터 가장 이른 학기에 다시 넣는다.
 */
function moveNotOffered(student: Student, roadmap: Roadmap, cur: Curriculum, check: RoadmapCheck): { roadmap: Roadmap; moved: Move[] } {
  const s = withCombination(student, roadmap);
  const out: { term: number; item: Extract<PlanItem, { kind: 'course' }> }[] = [];
  for (const p of check.problems) {
    if (p.kind !== 'not-offered') continue;
    const item = roadmap.terms.find((t) => t.term === p.term)?.items.find((i): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.code === p.code && i.status !== 'dropped');
    if (item) out.push({ term: p.term, item });
  }
  let r = out.reduce((acc, x) => withoutLeaveCourses(acc, x.term, x.item), roadmap);
  const moved: Move[] = [];
  const lastPlanned = Math.max(NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  for (const { term, item } of out.sort((a, b) => a.term - b.term)) {
    const place = earliestTermFor(student, r, item.code, cur);
    let to: number | null = place.ok ? place.term : null;
    // 계획한 학기 안에 자리가 없으면, 매 학기 열리는 과목 하나와 자리를 바꿔 본다
    if (to === null || to > lastPlanned) {
      const swap = swapWithFlexible(student, r, cur, item, lastPlanned, to ?? 13);
      if (swap) {
        r = swap.roadmap;
        to = swap.term;
        if (swap.code) moved.push({ code: swap.code, area: swap.area, from: swap.term, to: swap.to });
        moved.push({ code: item.code, area: item.area, from: term, to });
        continue;
      }
    }
    if (to === null) {
      const last = Math.max(NORMAL_TERMS, ...r.terms.map((t) => t.term));
      for (let t = last + 1; t <= 12 && to === null; t++) if (isOffered(cur, item.code, semesterOf(s, t))) to = t;
    }
    if (to !== null) r = withCourse(r, to, item.code, item.area);
    moved.push({ code: item.code, area: item.area, from: term, to });
  }
  return { roadmap: r, moved };
}

/** item을 계획한 학기(lastPlanned까지) 가운데 열리는 학기에 넣고, 그 학기의 매 학기 열리는 과목 하나를 계획 안의 다른 학기로 옮긴다. 안 되면 null */
function swapWithFlexible(student: Student, roadmap: Roadmap, cur: Curriculum, item: Extract<PlanItem, { kind: 'course' }>, lastPlanned: number, before: number): { roadmap: Roadmap; term: number; code: string | null; area: Area; to: number } | null {
  const s = withCombination(student, roadmap);
  const first = s.completedTerms + 1;
  const passed = passedCodes(cur, s);
  const bundle = selectBundle(cur, s);
  const cap = bundle.common.termCreditCap;
  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];
  const credit = (code: string) => cur.catalog.get(code)?.credits ?? 0;
  const used = (r: Roadmap, t: number) =>
    (r.terms.find((x) => x.term === t)?.items ?? []).reduce((a, i) => a + (i.kind === 'credits' ? i.credits : i.kind === 'course' && i.status !== 'dropped' && !hasPassed(cur, passed, i.code) ? credit(i.code) : 0), 0);
  for (let t = first; t <= lastPlanned; t++) {
    if (!isOffered(cur, item.code, semesterOf(s, t))) continue;
    const earlier = new Set([...plannedTerms(s, roadmap)].filter(([, x]) => x < t).map(([c]) => c));
    if (unmetPrerequisites(cur, versions, item.code, passed, earlier).length > 0) continue;
    const flexible = (roadmap.terms.find((x) => x.term === t)?.items ?? []).filter(
      (i): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.status === 'planned' && i.code !== item.code && !hasPassed(cur, passed, i.code) && (cur.catalog.get(i.code)?.offered.length ?? 0) === 2,
    );
    for (const c of flexible) {
      const without = withoutLeaveCourses(roadmap, t, c);
      if (used(without, t) + credit(item.code) > cap) continue;
      const withItem = withCourse(without, t, item.code, item.area);
      const place = earliestTermFor(student, withItem, c.code, cur);
      // 계획 안에 자리가 없으면 계획 다음 학기로(매 학기 열리는 과목이라 다음 학기에 열린다). item을 그냥 뒤로 보내는 것보다 이를 때만 바꾼다
      const to = place.ok ? place.term : used(withItem, lastPlanned + 1) + credit(c.code) <= cap ? lastPlanned + 1 : null;
      if (to === null || to === t || to >= before) continue;
      return { roadmap: withCourse(withItem, to, c.code, c.area), term: t, code: c.code, area: c.area, to };
    }
    // 과목을 정하지 않은 학점 칸(현장실습 제외)은 어느 학기에나 둘 수 있다: 자리가 나는 만큼 다른 학기(없으면 계획 다음 학기)로 옮긴다
    const need = used(roadmap, t) + credit(item.code) - cap;
    const slot = (roadmap.terms.find((x) => x.term === t)?.items ?? []).find((i): i is Extract<PlanItem, { kind: 'credits' }> => i.kind === 'credits' && !i.practicum && i.credits >= need);
    if (slot && need > 0) {
      const without = withoutLeaveCourses(roadmap, t, slot);
      const withItem = withCourse(without, t, item.code, item.area);
      const target = [...Array.from({ length: lastPlanned - first + 1 }, (_, i) => first + i), lastPlanned + 1].find((x) => x !== t && x < before && used(withItem, x) + slot.credits <= cap);
      if (target === undefined) continue;
      const moved: Roadmap = withItem.terms.some((x) => x.term === target)
        ? { ...withItem, terms: withItem.terms.map((x) => (x.term === target ? { ...x, items: [...x.items, slot] } : x)) }
        : { ...withItem, terms: [...withItem.terms, { term: target, items: [slot] }].sort((a, b) => a.term - b.term) };
      return { roadmap: moved, term: t, code: null, area: slot.area, to: target };
    }
  }
  return null;
}

const pointsOf = (check: RoadmapCheck) => ({
  recognized: check.terms.reduce((a, t) => a + t.recognized, 0),
  carriedOut: check.terms.at(-1)?.carriedOut ?? 0,
  lost: check.problems.reduce((a, p) => a + (p.kind === 'over-point-cap' ? p.lost : 0), 0),
});

export function compareLeave(student: Student, roadmap: Roadmap, cur: Curriculum, request: LeaveRequest, events: LeaveCalendarEvent[] = [], rules: LeaveRules = leaveRules()): LeaveComparison {
  const base = withCombination(student, roadmap);
  const first = base.completedTerms + 1;
  const upcoming = calendarOf(base, first);
  const rule = rules.kinds[request.kind];
  const issues: LeaveIssue[] = [];
  let military: MilitaryReturn | null = null;
  let startCal: CalendarTerm;
  let n: number;
  if (request.kind === 'military') {
    const enlist = request.enlist ?? `${upcoming.year}-${upcoming.semester === 1 ? '03' : '09'}`;
    const discharge = request.discharge ?? enlist;
    if (monthIndex(discharge) <= monthIndex(enlist)) issues.push({ kind: 'bad-service', enlist, discharge });
    military = militaryReturn(enlist, discharge, events, rules);
    startCal = parseCalendar(military.startTerm);
    n = Math.max(1, semestersBetween(startCal, parseCalendar(military.term)));
  } else {
    startCal = request.start ? parseCalendar(request.start) : upcoming;
    n = Math.max(1, request.terms ?? 1);
  }
  if (semestersBetween(upcoming, startCal) < 0) {
    issues.push({ kind: 'start-in-past', start: calendarLabel(startCal), upcoming: calendarLabel(upcoming) });
    startCal = upcoming;
  }
  if (!rule.calculated) issues.push({ kind: 'not-calculated', leave: request.kind });
  if (rule.perTime && !rule.perTime.includes(n)) issues.push({ kind: 'per-time', leave: request.kind, terms: n, allowed: rule.perTime });
  const used = request.kind === 'general' ? (request.usedGeneral ?? usedLeaveTerms(student, 'general')) : request.kind === 'startup' ? (request.usedStartup ?? usedLeaveTerms(student, 'startup')) : 0;
  if (rule.totalTerms !== null && used + n > rule.totalTerms) issues.push({ kind: 'over-total', leave: request.kind, used, terms: n, total: rule.totalTerms });
  if (rule.freshmanFirstYear === false && startCal.year === student.admissionYear) issues.push({ kind: 'freshman-year', year: student.admissionYear });
  const leavePoints = request.leavePoints ?? 0;
  if (leavePoints > rules.pointsDuringLeave.cap) issues.push({ kind: 'leave-points-cap', points: leavePoints, cap: rules.pointsDuringLeave.cap });

  // 휴학 시작 학기 앞까지 다니는 학기 순번: 지금 학기부터 시작 학기 앞까지
  const afterTerm = base.completedTerms + Math.max(0, semestersBetween(upcoming, startCal));
  const leaveTerms = Array.from({ length: n }, (_, i) => calendarLabel(shift(startCal, i)));
  const returnCal = shift(startCal, n);

  const beforeCheck = checkRoadmap(student, roadmap, cur);
  const beforeNav = criticalPath(student, roadmap, cur, { check: beforeCheck });
  const before = { check: beforeCheck, nav: beforeNav, graduation: beforeNav.graduation };
  const calculated = rule.calculated && !issues.some((i) => i.kind === 'bad-service');
  const leaveRoadmap: Roadmap = calculated ? { ...roadmap, leaves: [...(roadmap.leaves ?? []), { afterTerm, terms: n, kind: request.kind }] } : roadmap;
  const raw = checkRoadmap(student, leaveRoadmap, cur);
  const { roadmap: adjusted, moved } = calculated && !raw.combinationError ? moveNotOffered(student, leaveRoadmap, cur, raw) : { roadmap: leaveRoadmap, moved: [] };
  const afterCheck = moved.length > 0 ? checkRoadmap(student, adjusted, cur) : raw;
  const afterNav = criticalPath(student, adjusted, cur, { check: afterCheck });
  const sAfter = withCombination(student, adjusted);
  const sBefore = base;

  const label = (s: Student, t: number | null) => (t === null ? null : calendarLabel(calendarOf(s, t)));
  const courses: CourseShift[] = beforeNav.nodes.map((b) => {
    const a = afterNav.nodes.find((x) => x.id === b.id);
    const aTerm = a?.effective ?? null;
    return {
      id: b.id,
      code: b.code,
      group: b.group,
      offered: b.offered,
      before: { term: b.effective, calendar: label(sBefore, b.effective) },
      after: { term: aTerm, calendar: label(sAfter, aTerm) },
      returnTermMatch: b.offered.length === 1 ? b.offered[0] === returnCal.semester : null,
      oneYearBefore: b.oneYear,
      oneYearAfter: a?.oneYear ?? false,
    };
  });

  const last = Math.max(beforeCheck.graduationTerm, afterCheck.graduationTerm);
  const creditsOf = (c: RoadmapCheck, t: number) => c.terms.find((x) => x.term === t)?.credits ?? 0;
  const loads = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i).map((t) => ({
    term: t,
    before: { calendar: calendarLabel(calendarOf(sBefore, t)), credits: creditsOf(beforeCheck, t) },
    after: { calendar: calendarLabel(calendarOf(sAfter, t)), credits: creditsOf(afterCheck, t) },
  }));

  const pointsBefore = pointsOf(beforeCheck);
  const pointsAfter = pointsOf(afterCheck);
  const duringLeave = calculated ? Math.min(leavePoints, rules.pointsDuringLeave.cap) : 0;

  const change = cur.changeRules.find((r) => inYears(r.years, student.admissionYear)) ?? null;
  const dept = cur.units.get(roadmap.slots.primary)?.kind === 'department';
  const windowOf = (range: { from: number; to: number } | undefined): TermWindow | null =>
    range
      ? {
          from: range.from,
          to: range.to,
          before: { from: calendarLabel(calendarOf(sBefore, range.from)), to: calendarLabel(calendarOf(sBefore, range.to)) },
          after: { from: calendarLabel(calendarOf(sAfter, range.from)), to: calendarLabel(calendarOf(sAfter, range.to)) },
        }
      : null;
  const extraRange = change ? (dept && change.extraUnit.departmentEnrolledTerms ? change.extraUnit.departmentEnrolledTerms : change.extraUnit.enrolledTerms) : undefined;

  const remaining = beforeCheck.projected?.report.remaining.credits ?? 0;
  const eLearningCredits = request.kind === 'military' ? Math.min(rules.militaryELearning.maxCredits, Math.max(0, beforeNav.load?.remaining ?? remaining)) : null;

  return {
    request,
    issues,
    calculated,
    leaveTerms,
    returnTerm: calculated ? calendarLabel(returnCal) : null,
    afterTerm,
    military,
    leavePeriod: leaveReturnPeriod(startCal, events),
    returnPeriod: leaveReturnPeriod(returnCal, events),
    before,
    after: { roadmap: adjusted, check: afterCheck, nav: afterNav, graduation: calculated ? afterNav.graduation : graduationCalendar(sBefore, beforeNav.graduation.term) },
    moved,
    courses,
    loads,
    points: { before: pointsBefore, after: pointsAfter, duringLeave, cap: rules.pointsDuringLeave.cap },
    windows: { trackChange: windowOf(change?.trackChange.enrolledTerms), extraUnit: windowOf(extraRange) },
    eLearningCredits,
    rules,
  };
}
