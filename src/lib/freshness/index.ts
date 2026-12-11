// 기준일 관리(M-6): 자료마다 기준일(확인일)과 오늘 날짜(인자)로 "새로 받아야 하는지"를 정한다. 순수 함수, 문장 없음.
// 기간: 공지·모집 중 비교과 7일, 자격증 일정 30일, 시간표·수업계획서는 다음 학기 시간표가 나올 때,
// 학사일정은 데이터에 담긴 마지막 일정이 지나면.
// 다음 학기 시간표가 나오는 날은 학교가 따로 알리지 않아 "기준일 뒤 첫 수강신청 시작일"로 어림한다(확인 필요: 시간표는 보통 그보다 조금 앞서 열린다).

export const FRESH_KINDS = ['notice', 'recruit', 'cert', 'timetable', 'syllabus', 'calendar'] as const;
export type FreshKind = (typeof FRESH_KINDS)[number];

/** 정해진 날 수가 지나면 새로 받는 자료 */
export const FRESH_DAYS: Partial<Record<FreshKind, number>> = { notice: 7, recruit: 7, cert: 30 };

export interface CalendarEventLike {
  start: string;
  end: string;
  kind?: string;
}

export interface Freshness {
  kind: FreshKind;
  /** 기준일(YYYY-MM-DD). 모르면 null */
  basis: string | null;
  /** 이날부터 새로 받아야 한다. 정할 수 없으면 null */
  staleFrom: string | null;
  stale: boolean;
}

/** YYYY-MM-DD에 날 수를 더한다(UTC로 계산해 시간대와 상관없다) */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** 기준일 뒤 첫 수강신청(registration) 시작일 */
export function nextRegistration(basis: string, events: readonly CalendarEventLike[]): string | null {
  const starts = events.filter((e) => e.kind === 'registration' && e.start > basis).map((e) => e.start).sort();
  return starts[0] ?? null;
}

export function freshness(kind: FreshKind, basis: string | null, today: string, events: readonly CalendarEventLike[] = []): Freshness {
  let staleFrom: string | null = null;
  const days = FRESH_DAYS[kind];
  if (kind === 'calendar') {
    const last = events.map((e) => e.end).sort().at(-1);
    staleFrom = last ? addDays(last, 1) : null;
  } else if (!basis) staleFrom = null;
  else if (days !== undefined) staleFrom = addDays(basis, days);
  else staleFrom = nextRegistration(basis, events);
  return { kind, basis, staleFrom, stale: staleFrom !== null && today >= staleFrom };
}
