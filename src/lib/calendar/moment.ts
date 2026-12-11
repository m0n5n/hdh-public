// 시기별 할 일 카드(V-3 "다시 찾아오게 하기"): 오늘 날짜와 학사일정으로 지금이 학생이 어차피 고민하는 시기인지 고르고,
// 그 시기에 이 학생에게 맞는 카드 하나(종류와 값)를 돌려준다. 문장은 만들지 않는다(features/home/moment.ts가 만든다).
// 오늘 날짜(today, YYYY-MM-DD)는 인자로 받는다. data와 타입만 쓴다(학생 → MomentStudent는 viewModel이 만든다).
//
// 시기와 근거(모두 학사일정 src/data/calendar의 일정에서 찾는다. 학사일정에 없는 시기는 카드를 내지 않는다)
// - track-change: 학생 계획에 트랙(전공) 바꾸기(plannedChange)가 있을 때만. 트랙변경 신청(학과 소속이면 다전공 신청) 시작 30일 전 ~ 끝 날
// - registration: 이 학생 학년의 수강신청 첫날 14일 전 ~ 수강신청 날(cycle.ts REGISTRATION_LEAD_DAYS와 같은 2주)
// - grades: 종강 다음 날 ~ 학기 마무리 끝(cycle.ts wrap-up). 학사일정에 성적 공개일이 없어 종강 뒤로 본다(확인 필요)
// - term-end: 기말고사·보강 주 첫날 ~ 종강(학기 돌아보기)
// - term-start: 개강 ~ 수강신청 포기 끝 날(이번 학기 계획 목표)
// - recruit: 위 시기가 아닐 때, 내 트랙·부족한 역량에 맞는 모집 중 비교과가 있으면(viewModel이 골라 넘긴다)
// 한 번에 하나: 위 순서가 앞선 것이 이긴다(마감이 있는 신청 → 학기 흐름 → 비교과).
import type { Calendar, CalendarEvent } from './index';
import { alertsFor, dayDiff, termAtDate, type CalendarAlert, type CalendarProfile } from './alerts';
import { REGISTRATION_LEAD_DAYS, cycleWindows } from './cycle';

export const MOMENT_KINDS = ['track-change', 'registration', 'grades', 'term-end', 'term-start', 'recruit'] as const;
export type MomentKind = (typeof MOMENT_KINDS)[number];

/** 바꾸기 계획이 있는 학생에게 트랙변경 신청 카드를 보이기 시작하는 날(alerts.ts PLANNED_CHANGE_SOON_DAYS와 같은 D-30) */
export const MOMENT_CHANGE_DAYS = 30;

export interface MomentStudent {
  profile: CalendarProfile;
  /** 대표 로드맵의 학기별 교과 수(계획·수강 중, 접은 것은 빼고 센 값). 없는 학기는 0 */
  plan: readonly { term: number; courses: number }[];
  /** 내 트랙·부족한 역량에 맞는 모집 중 비교과 하나(viewModel이 고른다). 없으면 null */
  recruit: { id: string; name: string; start: string; end: string } | null;
}

/** 카드 아래 작게 보이는 근거: 학사일정의 그 일정(또는 비교과 모집 기간) */
export interface MomentBasis {
  source: 'calendar' | 'recruiting';
  name: string;
  start: string;
  end: string;
}

interface Base {
  kind: MomentKind;
  basis: MomentBasis;
  /** 그 시기의 학기 순번(1학년 1학기 = 1). 비교과는 지금 학기 */
  term: number;
}

export type Moment =
  | (Base & { kind: 'track-change'; system: 'track' | 'department'; lastChance: boolean; ongoing: boolean; daysToStart: number; daysToEnd: number })
  | (Base & { kind: 'registration'; courses: number; ongoing: boolean; daysToStart: number })
  | (Base & { kind: 'grades'; courses: number; until: string })
  | (Base & { kind: 'term-end'; until: string })
  | (Base & { kind: 'term-start'; courses: number; until: string })
  | (Base & { kind: 'recruit'; daysToEnd: number });

const coursesIn = (s: MomentStudent, term: number) => s.plan.find((p) => p.term === term)?.courses ?? 0;
const basisOf = (e: Pick<CalendarEvent, 'name' | 'start' | 'end'>): MomentBasis => ({ source: 'calendar', name: e.name, start: e.start, end: e.end });
const regular = (e: CalendarEvent) => !e.kind;

function trackChange(alerts: readonly CalendarAlert[], s: MomentStudent): Moment | null {
  if (!s.profile.plannedChange) return null;
  const dept = s.profile.system === 'department';
  // 트랙제는 트랙변경 신청(alerts.ts가 바꾸기 계획과 이어 planned로 표시), 학과 소속은 다전공 신청
  const a = dept ? alerts.find((x) => x.kind === 'extra-unit') : alerts.find((x) => x.kind === 'track-change' && x.planned);
  if (!a || a.daysToStart > MOMENT_CHANGE_DAYS) return null;
  const lastChance = dept ? a.term === s.profile.extraUnit.to : a.lastChance;
  return { kind: 'track-change', basis: basisOf(a), term: a.term, system: s.profile.system, lastChance, ongoing: a.ongoing, daysToStart: a.daysToStart, daysToEnd: a.daysToEnd };
}

function registration(alerts: readonly CalendarAlert[], s: MomentStudent): Moment | null {
  const a = alerts.find((x) => (x.kind === 'registration' || x.kind === 'freshman-registration') && x.daysToStart <= REGISTRATION_LEAD_DAYS);
  if (!a) return null;
  return { kind: 'registration', basis: basisOf(a), term: a.term, courses: coursesIn(s, a.term), ongoing: a.ongoing, daysToStart: a.daysToStart };
}

/** 학기 끝(기말고사 ~ 종강)과 성적 입력(종강 다음 날 ~ 학기 마무리 끝). 학기 마무리 구간은 cycle.ts가 학사일정으로 정한다 */
function termClose(cal: Calendar, today: string, s: MomentStudent): Moment | null {
  const w = cycleWindows(cal).find((x) => x.phase === 'wrap-up' && x.start <= today && today <= x.end);
  if (!w) return null;
  const final = cal.events.find((e) => e.kind === 'final' && e.start === w.start);
  const end = cal.events.find((e) => regular(e) && e.name === '종강' && e.end >= w.start && e.start <= w.end);
  if (!final || !end) return null;
  const term = termAtDate(s.profile, end.start);
  if (today <= end.end) return { kind: 'term-end', basis: { source: 'calendar', name: final.name, start: final.start, end: end.end }, term, until: end.end };
  const courses = coursesIn(s, term);
  // 이번 학기에 표시할 계획 과목이 없으면 성적 카드는 내지 않는다
  if (courses === 0) return null;
  return { kind: 'grades', basis: basisOf(end), term, courses, until: w.end };
}

/** 학기 시작: 개강 ~ 그 학기 수강신청 포기 끝 날(개강 뒤 30일 안의 첫 수강신청 포기) */
function termStart(cal: Calendar, today: string, s: MomentStudent): Moment | null {
  const opening = [...cal.events].reverse().find((e) => regular(e) && e.name.includes('개강') && e.start <= today);
  if (!opening) return null;
  const drop = cal.events.find((e) => e.kind === 'drop' && e.start >= opening.start && dayDiff(opening.start, e.start) <= 30);
  if (!drop || today > drop.end) return null;
  const term = termAtDate(s.profile, opening.start);
  const courses = coursesIn(s, term);
  if (courses === 0) return null;
  return { kind: 'term-start', basis: { source: 'calendar', name: opening.name, start: opening.start, end: drop.end }, term, courses, until: drop.end };
}

function recruit(today: string, s: MomentStudent): Moment | null {
  const r = s.recruit;
  if (!r || r.start > today || r.end < today) return null;
  return { kind: 'recruit', basis: { source: 'recruiting', name: r.name, start: r.start, end: r.end }, term: s.profile.currentTerm, daysToEnd: dayDiff(today, r.end) };
}

/**
 * 오늘의 시기별 할 일 카드 하나. 해당하는 시기가 없으면 null(카드를 보이지 않는다).
 * 같은 날짜·학사일정·학생이면 늘 같은 카드가 나온다.
 */
export function currentMoment(today: string, cal: Calendar, student: MomentStudent): Moment | null {
  const alerts = alertsFor(cal, student.profile, today);
  return trackChange(alerts, student) ?? registration(alerts, student) ?? termClose(cal, today, student) ?? termStart(cal, today, student) ?? recruit(today, student);
}
