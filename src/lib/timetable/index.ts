// 시간표 짜 보기(AF-6)의 계산: 겹침, 좌표 → 학교 시간 칸 · 분반, 요약(학점 · 공강 · 연강 · 1교시 · 저녁), 판 비교.
// 문장은 만들지 않는다(종류와 값만). 시간은 하루의 분(09:00 = 540)으로 센다. 요일은 0 = 월 … 5 = 토.
// 학교 강의시간 표(월 · 수 · 목 75분, 화 · 금 50분)는 src/data/rules/class-periods.json(2026-1 수강신청 안내 p.10).
// React · Next.js · 화면 문구를 가져오지 않는다. 오늘 날짜를 쓰지 않는다.
import { z } from 'zod';
import periodsJson from '../../data/rules/class-periods.json';
import timetable2026_1 from '../../data/timetable/2026-1.json';
import timetable2026_2 from '../../data/timetable/2026-2.json';

export type Day = 0 | 1 | 2 | 3 | 4 | 5;
export const WEEKDAYS: readonly Day[] = [0, 1, 2, 3, 4];

const MeetingSchema = z.object({ day: z.number().int().min(0).max(5), start: z.number().int().min(0).max(1440), end: z.number().int().min(0).max(1440) });
export type Meeting = { day: Day; start: number; end: number };
export interface Section {
  id: string;
  meetings: Meeting[];
}
const CourseSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  category: z.string(),
  credits: z.number().min(0),
  year: z.number().nullable(),
  dayNight: z.string(),
  mode: z.string(),
  sectionCount: z.number().int().min(0),
  sections: z.array(z.object({ id: z.string(), meetings: z.array(MeetingSchema).min(1) })),
});
export type TimetableCourse = Omit<z.infer<typeof CourseSchema>, 'sections'> & { sections: Section[] };
const FileSchema = z.object({ term: z.string(), collected: z.string(), timedCourses: z.number(), courses: z.array(CourseSchema) });
export interface TimetableData {
  term: string;
  collected: string;
  courses: TimetableCourse[];
}

const toMin = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const SlotSchema = z.object({ period: z.number().int().optional(), start: z.string(), end: z.string() });
const PeriodsSchema = z.object({
  updated: z.string(),
  long: z.object({ days: z.array(z.number()), slots: z.array(SlotSchema) }),
  short: z.object({ days: z.array(z.number()), slots: z.array(SlotSchema) }),
  eveningFrom: z.string(),
});

/** 학교 강의시간 표의 한 칸. period는 화 · 금의 교시 번호(월 · 수 · 목 75분 칸은 null) */
export interface Slot {
  day: Day;
  start: number;
  end: number;
  period: number | null;
}

const periods = PeriodsSchema.parse(periodsJson);
export const PERIODS_UPDATED = periods.updated;
/** 저녁 수업으로 세는 시작 시각(18:00) */
export const EVENING_FROM = toMin(periods.eveningFrom);
/** 첫 수업 시각(1교시, 09:00) */
export const FIRST_START = Math.min(...periods.short.slots.map((s) => toMin(s.start)), ...periods.long.slots.map((s) => toMin(s.start)));
/** 마지막 수업이 끝나는 시각(22:30) */
export const LAST_END = Math.max(...periods.short.slots.map((s) => toMin(s.end)), ...periods.long.slots.map((s) => toMin(s.end)));
/** 이어진 수업으로 보는 쉬는 시간의 최댓값(학교 표의 가장 긴 쉬는 시간 15분) */
export const RUN_GAP = 15;

/** 그 요일의 학교 시간 칸(토요일은 학교 표에 없어 빈 배열) */
export function slotsOf(day: Day): Slot[] {
  const kind = periods.long.days.includes(day) ? periods.long : periods.short.days.includes(day) ? periods.short : null;
  if (!kind) return [];
  return kind.slots.map((s) => ({ day, start: toMin(s.start), end: toMin(s.end), period: s.period ?? null }));
}

/** 화 · 금의 시각 → 교시 번호(그 시각에 시작하는 교시). 없으면 null */
export function periodAt(day: Day, minute: number): number | null {
  return slotsOf(day).find((s) => s.start === minute)?.period ?? null;
}

/** 학기(1 · 2)마다 쓰는 학교 시간표. 다음 해 같은 학기 시간표가 나오기 전까지 "지난해 같은 학기 기준 예상"이다(docs/timetable-update.md) */
const TERM_DATA: Record<1 | 2, unknown> = { 1: timetable2026_1, 2: timetable2026_2 };
/** 학교 시간표 조회(시간표 및 수업계획서조회) */
export const TIMETABLE_LOOKUP_URL = 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp';

/** 계획하는 학기(1 · 2학기)의 시간표 자료. 2027-1 계획은 2026-1, 2027-2 계획은 2026-2 시간을 쓴다 */
export function timetableData(semester: 1 | 2 = 1): TimetableData {
  const f = FileSchema.parse(TERM_DATA[semester]);
  return { term: f.term, collected: f.collected, courses: f.courses as TimetableCourse[] };
}

/** 시간 정보가 있는 과목의 비율(0~1) */
export function timedShare(courses: readonly TimetableCourse[]): number {
  return courses.length === 0 ? 0 : courses.filter((c) => c.sections.length > 0).length / courses.length;
}

// ── 겹침 ─────────────────────────────────────────────

/** 두 수업이 겹치는지. 끝과 시작이 같은 시각이면(09:50 끝, 09:50 시작) 겹치지 않는다 */
export const overlaps = (a: Meeting, b: Meeting): boolean => a.day === b.day && a.start < b.end && b.start < a.end;

/** 시간표에 놓은 과목 하나. sectionId가 null이면 학생이 학교 시간 칸에 직접 놓은 시간(시간 정보 없는 과목) */
export interface PlanEntry {
  code: string;
  credits: number;
  sectionId: string | null;
  meetings: Meeting[];
  /** 수강신청 학점 밖(K-MOOC 등): 시간표 학점에 세지 않는다 */
  outsideCap?: boolean;
}

export interface Conflict {
  a: string;
  b: string;
  day: Day;
  /** 겹치는 구간 */
  start: number;
  end: number;
}

/** 놓은 과목들 사이의 겹침(같은 과목끼리는 보지 않는다). a < b 순서로 한 번씩 */
export function conflictsOf(entries: readonly PlanEntry[]): Conflict[] {
  const out: Conflict[] = [];
  for (let i = 0; i < entries.length; i++)
    for (let j = i + 1; j < entries.length; j++) {
      if (entries[i].code === entries[j].code) continue;
      for (const x of entries[i].meetings)
        for (const y of entries[j].meetings)
          if (overlaps(x, y)) out.push({ a: entries[i].code, b: entries[j].code, day: x.day, start: Math.max(x.start, y.start), end: Math.min(x.end, y.end) });
    }
  return out;
}

/** 과목 code를 meetings에 놓으면 겹치는 다른 과목들 */
export function conflictsWith(entries: readonly PlanEntry[], code: string, meetings: readonly Meeting[]): Conflict[] {
  const out: Conflict[] = [];
  for (const e of entries) {
    if (e.code === code) continue;
    for (const x of meetings) for (const y of e.meetings) if (overlaps(x, y)) out.push({ a: code, b: e.code, day: x.day, start: Math.max(x.start, y.start), end: Math.min(x.end, y.end) });
  }
  return out;
}

// ── 좌표 → 칸 ─────────────────────────────────────────

/** 격자 모양: 왼쪽 위 기준 좌표, 요일 칸 너비, 1분당 높이 */
export interface GridBox {
  left: number;
  top: number;
  dayWidth: number;
  pxPerMin: number;
  /** 격자 맨 위 시각(분) */
  startMin: number;
  days: readonly Day[];
}

/** 화면 좌표 → 요일과 시각(분). 격자 밖이면 null */
export function pointToTime(x: number, y: number, g: GridBox): { day: Day; minute: number } | null {
  const col = Math.floor((x - g.left) / g.dayWidth);
  if (col < 0 || col >= g.days.length) return null;
  const minute = g.startMin + (y - g.top) / g.pxPerMin;
  if (minute < g.startMin || minute > LAST_END) return null;
  return { day: g.days[col], minute: Math.round(minute) };
}

/** 구간 [start, end]와 시각 사이의 거리(안이면 0) */
const distance = (m: { start: number; end: number }, minute: number): number => (minute < m.start ? m.start - minute : minute > m.end ? minute - m.end : 0);

/** 그 요일에서 시각에 가장 가까운 학교 시간 칸(거리가 같으면 앞 칸) */
export function slotAt(day: Day, minute: number): Slot | null {
  let best: Slot | null = null;
  let bestD = Infinity;
  for (const s of slotsOf(day)) {
    const d = distance(s, minute);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** 놓은 자리(요일 · 시각)에 가장 가까운 분반. 같은 요일 수업이 있는 분반만, 없으면 null */
export function nearestSection(course: Pick<TimetableCourse, 'sections'>, at: { day: Day; minute: number }): Section | null {
  let best: Section | null = null;
  let bestD = Infinity;
  for (const s of course.sections) {
    for (const m of s.meetings) {
      if (m.day !== at.day) continue;
      const d = distance(m, at.minute);
      if (d < bestD) {
        best = s;
        bestD = d;
      }
    }
  }
  return best;
}

/** 다른 과목과 겹치지 않는 분반(놓은 분반은 뺀다) */
export function alternativeSections(course: Pick<TimetableCourse, 'code' | 'sections'>, entries: readonly PlanEntry[], current: string | null = null): Section[] {
  return course.sections.filter((s) => s.id !== current && conflictsWith(entries, course.code, s.meetings).length === 0);
}

/** 시간 정보 없는 과목: 같은 요일에서 겹치지 않는 가장 가까운 학교 칸(없으면 다른 평일의 같은 시각 근처) */
export function freeSlotNear(entries: readonly PlanEntry[], code: string, at: { day: Day; minute: number }, days: readonly Day[] = WEEKDAYS): Slot | null {
  const order = [at.day, ...days.filter((d) => d !== at.day)];
  for (const day of order) {
    const cand = slotsOf(day)
      .filter((s) => conflictsWith(entries, code, [{ day, start: s.start, end: s.end }]).length === 0)
      .sort((a, b) => distance(a, at.minute) - distance(b, at.minute) || a.start - b.start);
    if (cand[0]) return cand[0];
  }
  return null;
}

/** 겹쳐 놓인 수업을 반씩 나눠 그릴 자리: 같은 요일에서 겹치는 묶음마다 열 번호와 열 수 */
export function lanes<K>(items: readonly { key: K; meeting: Meeting }[]): Map<K, { col: number; cols: number }> {
  const out = new Map<K, { col: number; cols: number }>();
  const byDay = new Map<Day, { key: K; meeting: Meeting }[]>();
  for (const it of items) byDay.set(it.meeting.day, [...(byDay.get(it.meeting.day) ?? []), it]);
  for (const list of byDay.values()) {
    const sorted = [...list].sort((a, b) => a.meeting.start - b.meeting.start || a.meeting.end - b.meeting.end);
    let group: { key: K; meeting: Meeting; col: number }[] = [];
    let groupEnd = -1;
    const flush = () => {
      const cols = Math.max(1, ...group.map((g) => g.col + 1));
      for (const g of group) out.set(g.key, { col: g.col, cols });
      group = [];
    };
    for (const it of sorted) {
      if (group.length > 0 && it.meeting.start >= groupEnd) flush();
      const used = new Set(group.filter((g) => g.meeting.end > it.meeting.start).map((g) => g.col));
      let col = 0;
      while (used.has(col)) col++;
      group.push({ ...it, col });
      groupEnd = Math.max(groupEnd, it.meeting.end);
    }
    if (group.length > 0) flush();
  }
  return out;
}

// ── 추천 시간표로 채우기 ─────────────────────────────

export interface FillCourse {
  code: string;
  credits: number;
  /** 먼저 놓을 과목(전공필수 · 늦으면 졸업이 밀리는 과목) */
  must: boolean;
  sections: readonly Section[];
}

/** 살펴보는 경우의 수 한도. 넘으면 그때까지 찾은 가장 좋은 답을 쓴다(같은 입력이면 늘 같은 답) */
const FILL_STEPS = 60_000;

/**
 * 놓은 과목(entries)은 그대로 두고 남은 과목을 겹치지 않는 분반으로 놓는다. 학점 한도를 넘기지 않는다.
 * 고르는 순서: 먼저 놓을 과목(must) 학점이 많은 것 → 전체 학점이 많은 것 → 저녁 수업이 적은 것 → 공강이 많은 것 → 1교시가 적은 것 → 앞 분반.
 */
export function fillPlan(entries: readonly PlanEntry[], courses: readonly FillCourse[], limit: number): PlanEntry[] {
  const placed = new Set(entries.map((e) => e.code));
  const todo = courses
    .filter((c) => !placed.has(c.code) && c.sections.length > 0)
    .map((c) => {
      // 시간이 똑같은 분반은 앞의 하나만 본다
      const seen = new Set<string>();
      const sections = c.sections.filter((s) => {
        const k = s.meetings.map((m) => `${m.day}-${m.start}-${m.end}`).sort().join('|');
        return seen.has(k) ? false : !!seen.add(k);
      });
      return { ...c, sections };
    })
    .sort((a, b) => Number(b.must) - Number(a.must));
  const rest = (from: number, mustOnly: boolean) => todo.slice(from).reduce((n, c) => n + (mustOnly && !c.must ? 0 : c.credits), 0);
  const mustRest = todo.map((_, i) => rest(i, true)).concat(0);
  const allRest = todo.map((_, i) => rest(i, false)).concat(0);
  const start = summarize(entries, limit).credits;
  let best: { plan: readonly PlanEntry[]; score: number[] } = { plan: entries, score: [-1] };
  const better = (a: readonly number[], b: readonly number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== (b[i] ?? -Infinity)) return a[i] > (b[i] ?? -Infinity);
    return false;
  };
  let steps = 0;
  const visit = (i: number, plan: readonly PlanEntry[], must: number, credits: number) => {
    if (++steps > FILL_STEPS) return;
    if (i === todo.length) {
      const s = summarize(plan, limit);
      const score = [must, credits, -s.evening, s.daysOff.length, -s.firstPeriod];
      if (better(score, best.score)) best = { plan, score };
      return;
    }
    // 남은 과목을 다 놓아도 지금 답보다 못하면 그만 본다
    const mostMust = must + mustRest[i];
    if (mostMust < best.score[0] || (mostMust === best.score[0] && credits + allRest[i] < best.score[1])) return;
    const c = todo[i];
    if (start + credits + c.credits <= limit) {
      for (const section of c.sections) {
        if (conflictsWith(plan, c.code, section.meetings).length > 0) continue;
        visit(i + 1, place(plan, c, { section }), must + (c.must ? c.credits : 0), credits + c.credits);
      }
    }
    visit(i + 1, plan, must, credits);
  };
  visit(0, entries, 0, 0);
  return [...best.plan];
}

// ── 요약 ─────────────────────────────────────────────

export interface TimetableSummary {
  /** 수강신청 학점(K-MOOC 등 한도 밖 제외) */
  credits: number;
  limit: number;
  over: number;
  /** 한도 밖이라 세지 않은 학점(K-MOOC) */
  outsideCredits: number;
  /** 수업 없는 평일(공강 요일) */
  daysOff: Day[];
  /** 가장 길게 이어진 수업(쉬는 시간 15분 이하로 이어지면 한 줄) */
  longestRun: { count: number; day: Day } | null;
  /** 1교시(09:00) 수업 수 */
  firstPeriod: number;
  /** 저녁(18:00부터) 수업 수 */
  evening: number;
  /** 아직 시간표에 놓지 않은 과목 수(시간 정보 없는 과목 포함) */
  unplaced: number;
  conflicts: number;
}

export function summarize(entries: readonly PlanEntry[], limit: number): TimetableSummary {
  const capped = entries.filter((e) => !e.outsideCap);
  const credits = capped.reduce((n, e) => n + e.credits, 0);
  const outsideCredits = entries.filter((e) => e.outsideCap).reduce((n, e) => n + e.credits, 0);
  const meetings = capped.flatMap((e) => e.meetings);
  const daysOff = WEEKDAYS.filter((d) => !meetings.some((m) => m.day === d));
  let longestRun: TimetableSummary['longestRun'] = null;
  for (const d of WEEKDAYS) {
    const list = meetings.filter((m) => m.day === d).sort((a, b) => a.start - b.start);
    let run = 0;
    let end = -Infinity;
    for (const m of list) {
      run = m.start - end <= RUN_GAP ? run + 1 : 1;
      end = Math.max(end, m.end);
      if (!longestRun || run > longestRun.count) longestRun = { count: run, day: d };
    }
  }
  return {
    credits,
    limit,
    over: Math.max(0, credits - limit),
    outsideCredits,
    daysOff,
    longestRun,
    firstPeriod: meetings.filter((m) => m.start === FIRST_START).length,
    evening: meetings.filter((m) => m.start >= EVENING_FROM).length,
    unplaced: capped.filter((e) => e.meetings.length === 0).length,
    conflicts: conflictsOf(capped).length,
  };
}

// ── 판(A · B · C) ─────────────────────────────────────

export const PLAN_IDS = ['A', 'B', 'C'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export interface TimetablePlan {
  id: PlanId;
  entries: PlanEntry[];
}

export interface PlanCompareRow {
  id: PlanId;
  summary: TimetableSummary;
  /** 이 판에만 있는 과목(다른 판과 다른 점) */
  only: string[];
}

/** 판 나란히 비교: 판마다 요약과 그 판에만 있는 과목 */
export function comparePlans(plans: readonly TimetablePlan[], limit: number): PlanCompareRow[] {
  return plans.map((p) => {
    const others = plans.filter((q) => q.id !== p.id);
    const only = p.entries.map((e) => e.code).filter((c) => others.length > 0 && others.every((q) => !q.entries.some((e) => e.code === c)));
    return { id: p.id, summary: summarize(p.entries, limit), only };
  });
}

// ── 판 고치기(원본은 바꾸지 않는다) ──────────────────────

/** 과목을 그 자리에 놓는다. 분반이 있는 과목은 분반의 모든 수업을, 시간 정보 없는 과목은 학교 칸 하나를 더한다 */
export function place(entries: readonly PlanEntry[], course: Pick<TimetableCourse, 'code' | 'credits'>, at: { section: Section } | { slot: Slot }, outsideCap = false): PlanEntry[] {
  const prev = entries.find((e) => e.code === course.code);
  const rest = entries.filter((e) => e.code !== course.code);
  if ('section' in at) return [...rest, { code: course.code, credits: course.credits, sectionId: at.section.id, meetings: at.section.meetings.map((m) => ({ ...m })), ...(outsideCap ? { outsideCap } : {}) }];
  const m: Meeting = { day: at.slot.day, start: at.slot.start, end: at.slot.end };
  const own = prev && prev.sectionId === null ? prev.meetings : [];
  return [...rest, { code: course.code, credits: course.credits, sectionId: null, meetings: [...own, m], ...(outsideCap || prev?.outsideCap ? { outsideCap: true } : {}) }];
}

/** 직접 놓은 수업 하나를 다른 칸으로 옮긴다 */
export function moveMeeting(entries: readonly PlanEntry[], code: string, index: number, slot: Slot): PlanEntry[] {
  return entries.map((e) => (e.code === code ? { ...e, meetings: e.meetings.map((m, i) => (i === index ? { day: slot.day, start: slot.start, end: slot.end } : m)) } : e));
}

/** 시간표에서 빼기: 분반으로 놓은 과목은 과목째, 직접 놓은 수업은 그 수업 하나(남은 수업이 없으면 과목째) */
export function removeMeeting(entries: readonly PlanEntry[], code: string, index: number | null = null): PlanEntry[] {
  return entries.flatMap((e) => {
    if (e.code !== code) return [e];
    if (index === null || e.sectionId !== null) return [];
    const meetings = e.meetings.filter((_, i) => i !== index);
    return meetings.length > 0 ? [{ ...e, meetings }] : [];
  });
}
