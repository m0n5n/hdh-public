// 학사일정 알림: 학사일정(src/data/calendar) 가운데 이 학생에게 해당하는 일정만 고른다.
// 오늘 날짜(today, YYYY-MM-DD)와 학생의 학기 정보(CalendarProfile)는 인자로 받는다. 문장은 만들지 않는다(viewModel이 만든다).
// data와 타입만 쓴다(lib/curriculum·lib/roadmap을 가져오지 않는다). 학생 → CalendarProfile은 features/calendar/viewModel.ts가 만든다.
import type { Calendar, CalendarEvent, CalendarKind } from './index';

/** 알림으로 보여 줄 일정 종류(화면 순서) */
export const ALERT_KINDS = [
  'track-select',
  'track-change',
  'extra-unit',
  'extra-unit-cancel',
  'registration',
  'freshman-registration',
  'drop',
  'early-graduation',
  'graduation-deferral',
  'category-change',
  'leave-return',
  'seasonal',
] as const satisfies readonly CalendarKind[];
export type AlertKind = (typeof ALERT_KINDS)[number];

export interface TermRange {
  from: number;
  to: number;
}

/**
 * 일정이 학생에게 해당하는지 가를 때 쓰는 학기 범위(학기 순번, 1학년 1학기 = 1).
 * trackChange·extraUnit은 change-rules.json에서 읽어 넘긴다. 나머지는 학교 안내 원문의 문장을 옮겼다(ALERT_RULES).
 */
export interface CalendarProfile {
  /** 지금 다니는(또는 곧 시작할) 학기 순번 = completedTerms + 1 */
  currentTerm: number;
  /** 그 학기의 달력 학기 */
  currentCalendar: { year: number; semester: 1 | 2 };
  /** 트랙제 학생인지 학과 소속 학생인지 */
  system: 'track' | 'department';
  /** 부전공·MD·제3트랙 같은 더한 전공이 있는지(다전공 취소신청 대상) */
  hasExtraUnit: boolean;
  /** 트랙변경 신청 가능 학기(change-rules.json trackChange.enrolledTerms) */
  trackChange: TermRange;
  /** 다전공·제3트랙 신청 가능 학기(change-rules.json extraUnit, 학과 소속이면 departmentEnrolledTerms) */
  extraUnit: TermRange;
  /** 학생이 트랙(전공)을 바꾸려고 마음먹었는지(Student.plannedChange). 트랙변경 신청을 D-30부터 "곧 마감"으로 보인다 */
  plannedChange?: boolean;
}

/** 바꾸려는 계획이 있는 학생에게 트랙변경 신청을 "곧 마감"으로 보이기 시작하는 날(D-30) */
export const PLANNED_CHANGE_SOON_DAYS = 30;

/**
 * 학교 안내 원문에서 옮긴 대상 학기.
 * - 트랙선택: "1학년(2학년 진급 예정) 트랙제 학생"(change-rules.json trackSelect.who) → 1~2번째 학기
 * - 조기졸업: "신입학한 학생으로 7학기만에 4학년 전과정을 이수한 자(조기졸업 신청학기에 이수예정인 자)"(https://www.hansung.ac.kr/hansung/6236/subview.do).
 *   미래플러스대학은 6학기도 되지만 체험 학생에 없어 7학기만 본다(확인 필요)
 * - 졸업유예: "신청하는 학기에 8학기 이상 등록"(https://www.hansung.ac.kr/hansung/6237/subview.do)
 * - 졸업예정자 이수구분 변경: 학사일정의 "졸업예정자"를 8번째 학기 이상으로 본다(확인 필요)
 */
export const ALERT_RULES = {
  trackSelect: { from: 1, to: 2 },
  earlyGraduation: { from: 7, to: 7 },
  graduationDeferralFrom: 8,
  categoryChangeFrom: 8,
} as const;

export interface CalendarAlert {
  /** 일정마다 하나(시작일|이름). 캘린더 파일의 UID에도 쓴다 */
  id: string;
  kind: AlertKind;
  name: string;
  start: string;
  end: string;
  /** 오늘이 기간 안인지 */
  ongoing: boolean;
  /** 시작까지 남은 날(지났으면 음수) */
  daysToStart: number;
  /** 마감(끝 날)까지 남은 날. 오늘이 끝 날이면 0 */
  daysToEnd: number;
  /** 시작 soonDays일 전부터 끝 날까지: "곧 마감" 카드 */
  soon: boolean;
  /** 그 일정이 해당하는 학기 순번(예: 2027년 2월 수강신청 → 2027년 1학기의 순번) */
  term: number;
  /** 학년별 수강신청이면 그 학년 */
  grade: number | null;
  /** 학생의 바꾸기 계획(plannedChange)과 이어진 트랙변경 신청 */
  planned: boolean;
  /** 트랙변경 신청이 신청 가능 학기의 마지막 학기(예: 3~7학기 가운데 7학기)에 해당함: 마지막 기회일 수 있음(학사운영팀 확인) */
  lastChance: boolean;
}

/** "YYYY-MM-DD" 두 날짜 사이의 날 수(b - a) */
export function dayDiff(a: string, b: string): number {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** 날짜가 속하는 달력 학기. 1~6월은 그해 1학기(1·2월 일정은 3월에 시작할 1학기 준비), 7~12월은 그해 2학기 */
export function calendarTermOfDate(date: string): { year: number; semester: 1 | 2 } {
  return { year: Number(date.slice(0, 4)), semester: Number(date.slice(5, 7)) <= 6 ? 1 : 2 };
}

/** 그 날짜의 일정이 학생의 몇 번째 학기에 해당하는지. 지금 학기부터 쉬지 않고 다닌다고 본다 */
export function termAtDate(profile: Pick<CalendarProfile, 'currentTerm' | 'currentCalendar'>, date: string): number {
  const idx = (t: { year: number; semester: 1 | 2 }) => t.year * 2 + (t.semester - 1);
  return profile.currentTerm + idx(calendarTermOfDate(date)) - idx(profile.currentCalendar);
}

/** 학기 순번의 학년(2학기마다 한 학년, 4학년이 끝). 학교의 학년 구분이 이수 학기와 같다고 본다(확인 필요) */
export const gradeOfTerm = (term: number): number => Math.min(4, Math.max(1, Math.ceil(term / 2)));

const within = (term: number, r: TermRange) => term >= r.from && term <= r.to;

/** 이 학생에게 해당하는 일정인지 */
function applies(kind: AlertKind, e: CalendarEvent, term: number, p: CalendarProfile): { ok: boolean; grade: number | null } {
  const yes = { ok: true, grade: null };
  const no = { ok: false, grade: null };
  if (term < 1) return no;
  switch (kind) {
    case 'track-select':
      return p.system === 'track' && within(term, ALERT_RULES.trackSelect) ? yes : no;
    case 'track-change':
      // 대상 "3~7학기 재학생"은 신청 기간 직전에 다닌 학기다(전공트랙제도 6213: 2학년 1학기 = 3학기부터, 4-1 끝난 7월이 마지막, AE-1)
      return p.system === 'track' && within(term - 1, p.trackChange) ? yes : no;
    case 'extra-unit':
      return within(term, p.extraUnit) ? yes : no;
    case 'extra-unit-cancel':
      return p.hasExtraUnit ? yes : no;
    case 'registration': {
      const grade = Number(/^([1-4])학년/.exec(e.name)?.[1] ?? 0);
      return grade === gradeOfTerm(term) ? { ok: true, grade } : no;
    }
    case 'freshman-registration':
      return term === 1 ? { ok: true, grade: 1 } : no;
    case 'early-graduation':
      return within(term, ALERT_RULES.earlyGraduation) ? yes : no;
    case 'graduation-deferral':
      return term >= ALERT_RULES.graduationDeferralFrom ? yes : no;
    case 'category-change':
      return term >= ALERT_RULES.categoryChangeFrom ? yes : no;
    case 'drop':
    case 'leave-return':
    case 'seasonal':
      return yes;
  }
}

/**
 * 오늘 뒤에 끝나는 일정 가운데 이 학생에게 해당하는 것(시작일 순).
 * soonDays: 시작 며칠 전부터 "곧 마감"으로 볼지(기본 7, D-7).
 */
export function alertsFor(cal: Calendar, profile: CalendarProfile, today: string, soonDays = 7): CalendarAlert[] {
  const kinds = new Set<string>(ALERT_KINDS);
  const out: CalendarAlert[] = [];
  for (const e of cal.events) {
    if (!e.kind || !kinds.has(e.kind) || e.end < today) continue;
    const kind = e.kind as AlertKind;
    const term = termAtDate(profile, e.start);
    const a = applies(kind, e, term, profile);
    if (!a.ok) continue;
    const daysToStart = dayDiff(today, e.start);
    const daysToEnd = dayDiff(today, e.end);
    const planned = kind === 'track-change' && !!profile.plannedChange;
    const lastChance = kind === 'track-change' && term - 1 === profile.trackChange.to;
    const soonFrom = planned ? Math.max(soonDays, PLANNED_CHANGE_SOON_DAYS) : soonDays;
    out.push({ id: `${e.start}|${e.name}`, kind, name: e.name, start: e.start, end: e.end, ongoing: e.start <= today, daysToStart, daysToEnd, soon: daysToStart <= soonFrom, term, grade: a.grade, planned, lastChance });
  }
  return out.sort((x, y) => x.start.localeCompare(y.start) || x.end.localeCompare(y.end) || x.name.localeCompare(y.name));
}

/** 신청 마감이 없는 안내 일정(계절학기 개강·종강). "곧 마감" 카드에는 넣지 않고 목록에만 보인다 */
export const INFO_KINDS: ReadonlySet<AlertKind> = new Set<AlertKind>(['seasonal']);

/** "곧 마감" 카드로 보일 일정: soon인 신청 일정 가운데 마감이 가까운 순으로 limit개 */
export function soonAlerts(alerts: readonly CalendarAlert[], limit = 3): CalendarAlert[] {
  // 학생의 바꾸기 계획과 이어진 신청은 마감이 멀어도 앞에 둔다
  return alerts
    .filter((a) => a.soon && !INFO_KINDS.has(a.kind))
    .sort((x, y) => Number(y.planned) - Number(x.planned) || x.end.localeCompare(y.end) || x.start.localeCompare(y.start))
    .slice(0, limit);
}

/** 학사일정 자료가 있는 마지막 날(이 뒤로는 알림을 만들 수 없다) */
export function calendarLastDate(cal: Calendar): string {
  return cal.events.reduce((m, e) => (e.end > m ? e.end : m), cal.events[0].end);
}
