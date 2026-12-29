// 학교 학사일정(src/data/calendar, scripts/calendar-import.mts가 만든다)을 읽고, 기준 날짜(인자) 뒤의 가장 가까운 신청 기간을 찾는다.
// 오늘 날짜는 읽지 않는다(화면이 넘겨 준다). data만 가져온다.
import { z } from 'zod';
import haksa20262027 from '../../data/calendar/haksa-2026-2027.json';
import { withCenter } from '../center/override';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const CalendarEventSchema = z.object({ start: DATE, end: DATE, name: z.string().min(1), kind: z.string().optional() });
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;
export const CalendarSchema = z.object({ _source: z.array(z.string()).default([]), years: z.object({ from: z.number().int(), to: z.number().int() }), events: z.array(CalendarEventSchema).min(1) });
export type Calendar = { source: string | null; years: { from: number; to: number }; events: CalendarEvent[] };

/** 신청 기간의 종류(scripts/calendar-import.mts의 KINDS) */
export type CalendarKind =
  | 'track-change'
  | 'track-select'
  | 'transfer'
  | 'extra-unit'
  | 'extra-unit-cancel'
  | 'leave-return'
  | 'registration'
  | 'freshman-registration'
  | 'drop'
  | 'early-graduation'
  | 'graduation-deferral'
  | 'category-change'
  | 'seasonal'
  /** 중간고사, 기말고사·보강 주(신청 기간이 아니라 시험 기간. 알림에는 넣지 않고 자격증 시험 충돌을 볼 때 쓴다) */
  | 'midterm'
  | 'final';

/** 저장소의 학사일정 파일(학년도마다 파일을 더하면 여기에 더한다) */
export const CALENDAR_FILES: readonly unknown[] = [haksa20262027];

/** 학사일정. 운영 대시보드에서 적용한 표가 있으면 그것을 읽는다(center/override.ts) */
export const loadCalendar = (): Calendar => withCenter('calendar', (d) => parseCalendar([d]), () => parseCalendar(CALENDAR_FILES));

/** 학사일정 파일을 모두 합친다 */
export function parseCalendar(raws: readonly unknown[]): Calendar {
  const parsed = raws.map((r) => CalendarSchema.parse(r));
  return {
    source: parsed[0]?._source[0] ?? null,
    years: { from: Math.min(...parsed.map((p) => p.years.from)), to: Math.max(...parsed.map((p) => p.years.to)) },
    events: parsed.flatMap((p) => p.events).sort((a, b) => a.start.localeCompare(b.start)),
  };
}

/**
 * 기준 날짜(today, YYYY-MM-DD) 뒤에 끝나는 가장 가까운 그 종류의 기간. 지금 신청 기간 안이면 그 기간(ongoing: true).
 * 학사일정 파일에 없으면 null(화면은 "학사공지 확인"을 보인다).
 */
export function nextPeriod(cal: Calendar, kind: CalendarKind, today: string): (CalendarEvent & { ongoing: boolean }) | null {
  const e = cal.events.find((x) => x.kind === kind && x.end >= today);
  return e ? { ...e, ongoing: e.start <= today } : null;
}

export * from './alerts';
export * from './ics';
export * from './certs';
export * from './today';
export * from './cycle';
export * from './moment';

/**
 * 오늘(today)이 수업 기간(학사일정의 개강~종강, 계절학기 빼고)인 달력 학기. 방학이면 null.
 * 학사일정 파일이 다루지 않는 날짜면 3~6월은 1학기, 9~12월은 2학기 수업 기간으로 본다(학교 일정 확인 필요).
 */
export function sessionTermOf(cal: Calendar, today: string): { year: number; semester: 1 | 2 } | null {
  const regular = cal.events.filter((e) => !e.kind);
  const starts = regular.filter((e) => e.name.includes('개강'));
  const ends = regular.filter((e) => e.name === '종강');
  const first = cal.events[0]?.start;
  const last = cal.events.reduce((m, e) => (e.end > m ? e.end : m), first ?? '');
  if (!first || today < first || today > last) {
    const m = Number(today.slice(5, 7));
    return m >= 3 && m <= 6 ? { year: Number(today.slice(0, 4)), semester: 1 } : m >= 9 ? { year: Number(today.slice(0, 4)), semester: 2 } : null;
  }
  const start = [...starts].reverse().find((e) => e.start <= today);
  if (!start) return null;
  const end = ends.find((e) => e.end >= start.start);
  if (!end || today > end.end) return null;
  return calendarTermOfDateLocal(start.start);
}

/**
 * 이번 학기(AK-2): 오늘까지 개강한 정규 학기 가운데 가장 최근 학기. 방학이면 막 끝난 학기(성적이 나오기 전까지 이번 학기로 본다).
 * 홈 · 로드맵 · 시간표 · 졸업요건이 이 값 하나를 함께 쓴다. 학사일정이 다루지 않는 날짜면 1~2월은 앞 해 2학기, 3~8월은 1학기, 9~12월은 2학기.
 */
export function currentSemester(cal: Calendar, today: string): { year: number; semester: 1 | 2 } {
  const started = cal.events.filter((e) => !e.kind && e.name.includes('개강') && e.start <= today).sort((a, b) => (a.start < b.start ? -1 : 1));
  const last = started[started.length - 1];
  const first = cal.events[0]?.start;
  const end = cal.events.reduce((m, e) => (e.end > m ? e.end : m), first ?? '');
  if (last && first && today >= first && today <= end) return calendarTermOfDateLocal(last.start);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  return m <= 2 ? { year: y - 1, semester: 2 } : m <= 8 ? { year: y, semester: 1 } : { year: y, semester: 2 };
}

const calendarTermOfDateLocal = (date: string): { year: number; semester: 1 | 2 } => ({ year: Number(date.slice(0, 4)), semester: Number(date.slice(5, 7)) <= 6 ? 1 : 2 });
