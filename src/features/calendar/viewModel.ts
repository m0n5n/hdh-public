// 학사일정 알림 화면 값: 학생 → 학기 정보(CalendarProfile), 해당 일정 → "곧 마감" 카드·목록 문장, 고른 일정 → 캘린더 파일.
// 계산(어느 일정이 해당하는지, 남은 날)은 lib/calendar가 하고, 여기서는 문장과 연결 화면만 붙인다.
import { ko } from '../../content/ko';
import { alertsFor, buildIcs, calendarLastDate, DEADLINE_ALARMS, icsUid, INFO_KINDS, soonAlerts, type AlertKind, type Calendar, type CalendarAlert, type CalendarProfile } from '../../lib/calendar';
import { contextOf, matchRecruits, type ExCatalog, type MatchedRecruit } from '../../lib/extracurricular';
import type { ConsultTodo, TopicId } from '../../lib/consult';
import { inYears, type Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { calendarOf, type Roadmap } from '../../lib/roadmap';
import type { Destination } from '../demo/state';
import { certIcsEvents, type CertIcsItem } from './certViewModel';

/** 학생 → 일정을 고르는 데 쓰는 학기 정보. 학사 기준은 change-rules.json에서 읽는다 */
export function calendarProfile(student: Student, cur: Curriculum): CalendarProfile {
  const currentTerm = student.completedTerms + 1;
  const department = cur.units.get(student.slots.primary)?.kind === 'department';
  const rules = cur.changeRules.find((r) => inYears(r.years, student.admissionYear)) ?? cur.changeRules[0];
  const extra = department && rules.extraUnit.departmentEnrolledTerms ? rules.extraUnit.departmentEnrolledTerms : rules.extraUnit.enrolledTerms;
  return {
    currentTerm,
    currentCalendar: calendarOf(student, currentTerm),
    system: department ? 'department' : 'track',
    hasExtraUnit: !!student.slots.minor || student.additions.length > 0,
    trackChange: rules.trackChange.enrolledTerms,
    extraUnit: extra,
    plannedChange: !!student.plannedChange,
  };
}

/** 일정 종류마다 근거로 붙이는 학교 안내 페이지(학사 안내 원문, data-sources/school/학사안내) */
export const KIND_SOURCE: Record<AlertKind, string> = {
  'track-select': 'https://www.hansung.ac.kr/hansung/6213/subview.do',
  'track-change': 'https://www.hansung.ac.kr/hansung/6213/subview.do',
  'extra-unit': 'https://www.hansung.ac.kr/hansung/6253/subview.do',
  'extra-unit-cancel': 'https://www.hansung.ac.kr/hansung/6253/subview.do',
  registration: 'https://www.hansung.ac.kr/hansung/6225/subview.do',
  'freshman-registration': 'https://www.hansung.ac.kr/hansung/6225/subview.do',
  drop: 'https://www.hansung.ac.kr/hansung/6227/subview.do',
  'early-graduation': 'https://www.hansung.ac.kr/hansung/6236/subview.do',
  'graduation-deferral': 'https://www.hansung.ac.kr/hansung/6237/subview.do',
  'category-change': 'https://www.hansung.ac.kr/hansung/6235/subview.do',
  'leave-return': 'https://www.hansung.ac.kr/hansung/6248/subview.do',
  seasonal: 'https://www.hansung.ac.kr/hansung/6224/subview.do',
};

export interface MineLink {
  text: string;
  /** 다음 학기 계획 과목(수강신청일 때) */
  courses: string[];
  to: Destination;
  /** to가 consult이면 상담 길찾기 주제 */
  topic: TopicId | null;
  cta: string;
}

export interface CalendarItemView {
  id: string;
  kind: AlertKind;
  title: string;
  /** "2027.1.18~1.22" */
  period: string;
  /** "시작까지 3일", "마감까지 2일", "오늘 마감"(content/ko.ts untilText) */
  left: string;
  ongoing: boolean;
  soon: boolean;
  /** 마감 이틀 안 */
  urgent: boolean;
  /** 계절학기처럼 신청 마감이 아닌 안내 일정 */
  info: boolean;
  month: string;
  mine: MineLink;
  source: string;
  start: string;
  end: string;
  /** 학생의 바꾸기 계획(plannedChange)과 이어진 트랙변경 신청 */
  planned: boolean;
}

export interface ConsultDueView {
  id: string;
  title: string;
  period: string;
  left: string;
  date: string;
}

export interface CalendarViewModel {
  /** "곧 마감" 카드(D-7부터 끝 날까지, 마감이 가까운 순 3개) */
  soon: CalendarItemView[];
  /** 오늘 뒤의 해당 일정 전부(시작일 순) */
  items: CalendarItemView[];
  /** 마감일을 정한 상담 뒤 할 일 */
  consult: ConsultDueView[];
  basis: string;
  source: string | null;
}

export interface CalendarInput {
  student: Student;
  cur: Curriculum;
  cal: Calendar;
  /** 기준 날짜 YYYY-MM-DD(화면이 넘긴다) */
  today: string;
  /** 대표 로드맵(수강신청 "내 경우"에 그 학기 계획 과목을 보인다) */
  roadmap?: Pick<Roadmap, 'terms'> | null;
  consultTodos?: readonly ConsultTodo[];
}

const courseNames = (cur: Curriculum, roadmap: CalendarInput['roadmap'], term: number): string[] =>
  (roadmap?.terms.find((t) => t.term === term)?.items ?? []).flatMap((it) => (it.kind === 'course' && it.status !== 'dropped' ? [cur.catalog.get(it.code)?.name ?? it.code] : []));

/** 일정 이름만(기간 없이). 한 장 지도의 학사제도 줄이 쓴다 */
export function alertName(a: Pick<CalendarAlert, 'kind' | 'name' | 'grade'>, isDept: boolean): string {
  return titleOf({ ...a, planned: false } as CalendarAlert, isDept);
}

function titleOf(a: CalendarAlert, isDept: boolean): string {
  const n = ko.calendar.name;
  if (a.planned) return ko.calendar.planned.title(ko.calendar.period(a.start, a.end), a.lastChance);
  switch (a.kind) {
    case 'extra-unit':
      return n['extra-unit'](isDept);
    case 'registration':
      return n.registration(a.grade ?? 1);
    case 'seasonal':
      return n.seasonal(a.name);
    default:
      return n[a.kind];
  }
}

function mineOf(a: CalendarAlert, isDept: boolean, input: CalendarInput): MineLink {
  const m = ko.calendar.mine;
  const c = ko.calendar.cta;
  const link = (text: string, to: Destination, cta: string, topic: TopicId | null = null, courses: string[] = []): MineLink => ({ text, courses, to, topic, cta });
  switch (a.kind) {
    case 'track-select':
      return link(m['track-select'], 'roadmaps', c.roadmaps);
    case 'track-change': {
      const to = input.student.plannedChange ? input.cur.units.get(input.student.plannedChange.to)?.name : undefined;
      return link(a.planned && to ? ko.calendar.planned.mine(to) : m['track-change'](isDept), 'change', c.change(isDept), a.planned ? 'track' : null);
    }
    case 'extra-unit':
      return link(m['extra-unit'](isDept), 'change', c.change(isDept));
    case 'extra-unit-cancel':
      return link(m['extra-unit-cancel'], 'change', c.change(isDept));
    case 'registration':
    case 'freshman-registration': {
      const names = courseNames(input.cur, input.roadmap, a.term);
      return link(a.kind === 'registration' ? m.registration(names) : m['freshman-registration'], 'roadmap', c.roadmap, null, names);
    }
    case 'drop':
      return link(m.drop, 'roadmap', c.roadmap);
    case 'early-graduation':
      return link(m['early-graduation'], 'consult', c.consult, 'graduation');
    case 'graduation-deferral':
      return link(m['graduation-deferral'], 'requirements', c.requirements);
    case 'category-change':
      return link(m['category-change'], 'requirements', c.requirements);
    case 'leave-return':
      return link(m['leave-return'], 'consult', c.consult, 'leave');
    case 'seasonal':
      return link(m.seasonal, 'roadmap', c.roadmap);
  }
}

export function buildCalendarViewModel(input: CalendarInput): CalendarViewModel {
  const { cal, today, student, cur } = input;
  const profile = calendarProfile(student, cur);
  const isDept = profile.system === 'department';
  const alerts = alertsFor(cal, profile, today);
  const view = (a: CalendarAlert): CalendarItemView => ({
    id: a.id,
    kind: a.kind,
    title: titleOf(a, isDept),
    period: ko.calendar.period(a.start, a.end),
    left: ko.calendar.left(a.daysToStart, a.daysToEnd),
    ongoing: a.ongoing,
    soon: a.soon,
    urgent: a.daysToEnd <= 2,
    info: INFO_KINDS.has(a.kind),
    month: ko.calendar.month(a.start),
    mine: mineOf(a, isDept, input),
    source: KIND_SOURCE[a.kind],
    start: a.start,
    end: a.end,
    planned: a.planned,
  });
  const consult = (input.consultTodos ?? [])
    .filter((t) => t.due !== null && t.due >= today)
    .map((t) => ({
      id: `consult|${t.noteId}|${t.decisionId}`,
      title: ko.calendar.consultItem(t.text),
      period: ko.calendar.period(t.due!, t.due!),
      left: ko.calendar.left(0, t.daysLeft ?? 0),
      date: t.due!,
    }));
  return {
    soon: soonAlerts(alerts).map(view),
    items: alerts.map(view),
    consult,
    basis: ko.calendar.basis(cal.years.from, cal.years.to, calendarLastDate(cal)),
    source: cal.source,
  };
}

/** 미리 알림(3일 전·당일 오전 9시)을 다는 내 계획의 마감: 트랙변경·수강신청·다전공 신청(V-3). 비교과 마감(recruitIcsItems)도 단다 */
export const ALARM_KINDS: ReadonlySet<AlertKind> = new Set<AlertKind>(['track-change', 'registration', 'freshman-registration', 'extra-unit']);

/** 캘린더 파일에 넣을 수 있는 비교과 마감(내 트랙·부족한 역량에 맞는 모집 중 프로그램, 마감이 가까운 순 limit개) */
export interface RecruitIcsItem {
  id: string;
  title: string;
  start: string;
  end: string;
  url: string;
}

/** 내 트랙·부족한 역량에 맞는 모집 중 비교과(lib/extracurricular matchRecruits). 홈 시기별 카드와 캘린더 파일이 같은 순서를 쓴다 */
export function myRecruits(student: Student, cur: Curriculum, catalog: ExCatalog, today: string): MatchedRecruit[] {
  return matchRecruits(catalog, contextOf(student, cur, catalog), today);
}

/** 역량만 맞는 모집은 마감 두 주 전부터 알린다 */
export const RECRUIT_SOON_DAYS = 14;
/** 홈과 알림이 먼저 꺼내 말할 모집(D-058): 내 전공과 이어졌거나 마감이 가까운 것. 나머지는 비교과 화면에 있다 */
export const recruitsToTell = (recruits: readonly MatchedRecruit[]): MatchedRecruit[] => recruits.filter((r) => r.unit !== null || r.daysLeft <= RECRUIT_SOON_DAYS);

export function recruitIcsItems(recruits: readonly MatchedRecruit[], limit = 3): RecruitIcsItem[] {
  return [...recruits]
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, limit)
    .map((r) => ({ id: `recruit|${r.item.no}`, title: ko.calendar.recruitItem(r.item.name), start: r.item.applyPeriod.from, end: r.item.applyPeriod.to, url: r.item.url }));
}

/** 고른 일정(id)을 캘린더 파일 글로. stamp(만든 날)도 화면이 넘긴다. 내 계획의 마감에는 미리 알림(VALARM)을 단다 */
export function calendarFile(vm: CalendarViewModel, selected: ReadonlySet<string>, stamp: string, certs: readonly CertIcsItem[] = [], recruits: readonly RecruitIcsItem[] = []): { text: string; count: number; alarms: number } {
  const school = vm.items
    .filter((i) => selected.has(i.id))
    .map((i) => ({ uid: icsUid(i.id), start: i.start, end: i.end, summary: `[한성대] ${i.title}`, description: `${ko.calendar.icsNote}\n${vm.source ?? ''}`.trim(), url: vm.source ?? undefined, ...(ALARM_KINDS.has(i.kind) ? { alarms: DEADLINE_ALARMS } : {}) }));
  const consult = vm.consult.filter((c) => selected.has(c.id)).map((c) => ({ uid: icsUid(c.id), start: c.date, end: c.date, summary: c.title, description: ko.calendar.icsConsult }));
  const ex = recruits.filter((r) => selected.has(r.id)).map((r) => ({ uid: icsUid(r.id), start: r.start, end: r.end, summary: r.title, description: ko.calendar.icsRecruit, url: r.url, alarms: DEADLINE_ALARMS }));
  const events = [...school, ...consult, ...certIcsEvents(certs, selected), ...ex];
  return { text: buildIcs(events, { name: ko.calendar.calName, stamp }), count: events.length, alarms: events.filter((e) => 'alarms' in e && e.alarms).length };
}

/** 바꾸려는 계획이 있는 학생의 트랙변경 신청 할 일. 마감일은 신청 끝날이다 */
export interface PlannedChangeTodo {
  id: string;
  title: string;
  reason: string;
  /** 신청 끝날(YYYY-MM-DD) */
  due: string;
  /** 신청 첫날(YYYY-MM-DD) */
  start: string;
  /** 상담 길찾기 주제(H-1 "누구에게 물어보지?": 트랙 선택·변경) */
  topic: TopicId;
  /** 상담 때 물어볼 것 */
  questions: string[];
}

/**
 * 학생에게 바꾸기 계획(plannedChange)이 있고 학사일정에 다음 트랙변경 신청이 있으면 할 일 하나. 없으면 null.
 * 질문은 상담 준비 카드의 바꾸기 신호(lib/consult change-pending, change-last-chance)와 같은 문장을 쓴다.
 */
export function plannedChangeTodo(student: Student, cur: Curriculum, cal: Calendar, today: string): PlannedChangeTodo | null {
  const plan = student.plannedChange;
  if (!plan) return null;
  const alert = alertsFor(cal, calendarProfile(student, cur), today).find((a) => a.kind === 'track-change' && a.planned);
  if (!alert) return null;
  const toUnit = cur.units.get(plan.to)?.name ?? plan.to;
  const q = ko.consult.question;
  return {
    id: `planned-change|${alert.id}`,
    title: ko.calendar.planned.todoTitle(ko.calendar.period(alert.start, alert.end)),
    reason: ko.calendar.planned.todoReason(toUnit, alert.lastChance, alert.term, alert.end),
    due: alert.end,
    start: alert.start,
    topic: 'track',
    questions: [q['change-pending'](toUnit), ...(alert.lastChance ? [q['change-last-chance']()] : [])],
  };
}
