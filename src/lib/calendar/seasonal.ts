// 계절학기 시기(AF-5): 오늘(인자)이 계절학기 수업 중인지, 수강신청 달인지, 다음 계절학기가 언제인지.
// 수업 날짜는 학사일정(src/data/calendar, kind: seasonal "여름계절학기 … 개강" · "겨울계절학기 종강")에서, 달 규칙은 src/data/rules/seasonal.json에서 읽는다.
// 학사일정에 그 해 날짜가 없으면 "5월 · 11월 중 학사공지"로만 알린다(날짜를 지어내지 않는다). 문장은 화면(content/ko.ts)이 만든다.
import { z } from 'zod';
import seasonalJson from '../../data/rules/seasonal.json';
import type { Calendar } from './index';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const SeasonalRulesSchema = z.object({
  url: z.string().url(),
  updated: z.string().regex(DATE),
  noticesUrl: z.string().url(),
  maxCredits: z.number().int().positive(),
  eligibleTerms: z.number().int().positive(),
  announceMonths: z.object({ summer: z.number().int().min(1).max(12), winter: z.number().int().min(1).max(12) }),
  registerMonths: z.object({ summer: z.array(z.number().int().min(1).max(12)), winter: z.array(z.number().int().min(1).max(12)) }),
  classDays: z.number().int().positive(),
  /** 희망강좌조사(열렸으면 하는 과목을 적는 조사)의 달과 출처 */
  wish: z.object({ months: z.object({ summer: z.number().int().min(1).max(12), winter: z.number().int().min(1).max(12) }), source: z.string().url(), asOf: z.string().regex(DATE) }),
  minEnrollment: z.object({ major: z.number().int(), liberal: z.number().int() }),
  points: z.array(z.string().min(1)).min(1),
  apply: z.string().min(1),
});
export type SeasonalRules = z.infer<typeof SeasonalRulesSchema>;
export type Season = 'summer' | 'winter';

export function seasonalRules(raw: unknown = seasonalJson): SeasonalRules {
  return SeasonalRulesSchema.parse(raw);
}

export interface SeasonWindow {
  season: Season;
  start: string;
  end: string;
}

/** 학사일정의 계절학기 수업 기간(개강 ~ 종강). 개강만 있거나 종강만 있는 것은 짝을 짓지 못해 뺀다 */
export function seasonWindows(cal: Calendar): SeasonWindow[] {
  const events = cal.events.filter((e) => e.kind === 'seasonal' && /계절학기/.test(e.name));
  const seasonOf = (name: string): Season | null => (name.includes('여름') ? 'summer' : name.includes('겨울') ? 'winter' : null);
  const starts = events.filter((e) => /개강/.test(e.name)).sort((a, b) => a.start.localeCompare(b.start));
  const ends = events.filter((e) => /종강/.test(e.name)).sort((a, b) => a.start.localeCompare(b.start));
  const out: SeasonWindow[] = [];
  for (const s of starts) {
    const season = seasonOf(s.name);
    if (!season) continue;
    const end = ends.find((e) => seasonOf(e.name) === season && e.start >= s.start);
    if (end) out.push({ season, start: s.start, end: end.end });
  }
  return out;
}

export type SeasonalNow =
  /** 계절학기 수업 중 */
  | { kind: 'class'; season: Season; start: string; end: string }
  /** 수강신청 달(여름 5~6월, 겨울 11~12월). start는 학사일정에 있는 그 계절 개강일(없으면 null) */
  | { kind: 'register'; season: Season; start: string | null }
  /** 그 밖: 다음 계절학기. start가 null이면 학사일정에 날짜가 없어 announceMonth 학사공지로 알린다 */
  | { kind: 'next'; season: Season; start: string | null; announceMonth: number };

/** 오늘(YYYY-MM-DD)의 계절학기 시기 */
export function seasonalNow(cal: Calendar, today: string, rules: SeasonalRules = seasonalRules()): SeasonalNow {
  const windows = seasonWindows(cal);
  const on = windows.find((w) => w.start <= today && today <= w.end);
  if (on) return { kind: 'class', ...on };
  const month = Number(today.slice(5, 7));
  const upcoming = (season: Season) => windows.find((w) => w.season === season && w.start > today)?.start ?? null;
  for (const season of ['summer', 'winter'] as const) {
    if (rules.registerMonths[season].includes(month)) return { kind: 'register', season, start: upcoming(season) };
  }
  // 다음 계절: 1~4월이면 여름, 7~10월이면 겨울(수강신청 달 앞)
  const season: Season = month <= 6 ? 'summer' : 'winter';
  return { kind: 'next', season, start: upcoming(season), announceMonth: rules.announceMonths[season] };
}

/** 오늘 달이 희망강좌조사 달이면 그 계절, 아니면 다음 조사의 달 */
export function seasonalWishTime(today: string, rules: SeasonalRules = seasonalRules()): { open: Season | null; nextMonth: number } {
  const month = Number(today.slice(5, 7));
  const { summer, winter } = rules.wish.months;
  const open = month === summer ? 'summer' : month === winter ? 'winter' : null;
  return { open, nextMonth: open ? month : month < summer || month > winter ? summer : winter };
}
