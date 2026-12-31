// 로드맵 옆 시간표(D-087) 화면 값: 한 학기에 넣은 과목을 한 주에 놓아 본다. 새 계산은 없다. 카드와 놓는 순서는 시간표 짜 보기(viewModel.ts)와 같아 두 화면의 답이 같다.
// 시간표 짜 보기에서 학생이 놓아 둔 과목이 있으면 그 자리를 먼저 쓴다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { simple } from '../../content/simple';
import { FIRST_START, WEEKDAYS, lanes, type Day, type PlanEntry } from '../../lib/timetable';
import { fillView, timetableCards, whenText, type CardsInput } from './viewModel';

const t = simple.road.week;

export interface WeekBlock {
  key: string;
  code: string;
  name: string;
  day: Day;
  start: number;
  end: number;
  col: number;
  cols: number;
}
export interface WeekView {
  days: readonly Day[];
  /** 격자의 처음과 끝(분) */
  from: number;
  to: number;
  blocks: WeekBlock[];
  /** 화면 낭독기가 읽는 줄: "미시경제학, 월 2교시 · 수 2교시" */
  lines: { code: string; text: string }[];
  /** 놓지 못한 과목과 까닭 */
  left: { code: string; name: string; why: string }[];
}

/** 수업이 일찍 끝나도 오후 6시까지는 그린다 */
const SHOW_TO = 18 * 60;

export function buildWeek({ saved, limit, ...input }: Omit<CardsInput, 'extra' | 'entries'> & { /** 시간표 짜 보기에서 고른 판 */ saved: readonly PlanEntry[]; limit: number }): WeekView {
  const kept = saved.filter((e) => !e.outsideCap && e.meetings.length > 0);
  const cards = timetableCards({ ...input, extra: [], entries: kept });
  const mine = new Set(cards.map((c) => c.code));
  const { entries } = fillView(kept.filter((e) => mine.has(e.code)), cards, limit);
  const placed = entries.filter((e) => e.meetings.length > 0);
  const nameOf = new Map(cards.map((c) => [c.code, c.name]));
  const at = lanes(placed.flatMap((e) => e.meetings.map((meeting, i) => ({ key: `${e.code}-${i}`, meeting }))));
  const blocks = placed.flatMap((e) =>
    e.meetings.map((m, i): WeekBlock => {
      const key = `${e.code}-${i}`;
      return { key, code: e.code, name: nameOf.get(e.code) ?? e.code, day: m.day as Day, start: m.start, end: m.end, ...(at.get(key) ?? { col: 0, cols: 1 }) };
    }),
  );
  const done = new Set(placed.map((e) => e.code));
  return {
    days: blocks.some((b) => b.day === 5) ? [...WEEKDAYS, 5] : WEEKDAYS,
    from: FIRST_START,
    to: Math.max(SHOW_TO, ...blocks.map((b) => b.end)),
    blocks,
    lines: placed.map((e) => ({ code: e.code, text: `${nameOf.get(e.code) ?? e.code}, ${e.meetings.map(whenText).join(' · ')}` })),
    left: cards.filter((c) => !done.has(c.code)).map((c) => ({ code: c.code, name: c.name, why: c.outsideCap ? ko.timetable.badge.outside : c.timed ? t.clash : t.noTime })),
  };
}
