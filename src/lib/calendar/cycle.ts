// 학기 사이클(M-2): 학사일정으로 오늘이 학기의 어느 시기인지 정하고, 시기마다 체크리스트(src/data/cycle/checklist.json)를 고른다.
// 오늘 날짜(today, YYYY-MM-DD)는 인자로 받는다. data와 타입만 쓰고, 문장은 만들지 않는다(문구는 content/ko.ts의 cycle).
//
// 시기 경계(학사일정 데이터에서 찾는다)
// - 수강신청 준비(registration): 그 학기 학년별 수강신청 첫날의 2주 전 ~ 수강신청 정정(2차) 끝 날
// - 학기 중(in-term): 정정(2차) 다음 날 ~ 기말고사 시작 전날
// - 학기 마무리(wrap-up): 기말고사·보강 주 첫날 ~ 방학 시작 뒤 2주(WRAP_UP_DAYS) 또는 다음 학기 수강신청 준비 전날 가운데 이른 날
// - 방학·계절학기(break): 그다음 날 ~ 다음 학기 수강신청 준비 전날
// 학사일정이 다루지 않는 날(정정 2차·기말이 아직 없는 학기 포함)은 unknown이다(화면은 "학사일정 확인"을 보인다).
import checklistJson from '../../data/cycle/checklist.json';
import { z } from 'zod';
import type { Calendar, CalendarEvent, CalendarKind } from './index';
import { dayDiff } from './alerts';

export const CYCLE_PHASES = ['registration', 'in-term', 'wrap-up', 'break'] as const;
export type CyclePhase = (typeof CYCLE_PHASES)[number];

/** 수강신청 준비는 학년별 수강신청 첫날의 며칠 전부터인가(M-2 지시: 2주 전) */
export const REGISTRATION_LEAD_DAYS = 14;
/**
 * 학기 마무리를 방학 시작 뒤 며칠까지로 볼까. 성적 입력·학기 결산을 할 시간으로 2주를 잡았다.
 * 학사일정에 성적 공개일이 없어 정한 값이다(확인 필요: 학교 성적 공개·정정 기간).
 */
export const WRAP_UP_DAYS = 14;

export interface CycleWindow {
  phase: CyclePhase;
  /** 이 시기가 속한 달력 학기. 방학은 막 끝난 학기에 붙인다 */
  term: { year: number; semester: 1 | 2 };
  /** 체크 상태를 저장하는 열쇠(예: "2026-2") */
  termKey: string;
  start: string;
  end: string;
}

export type CycleNow = (CycleWindow & { known: true; daysLeft: number }) | { known: false; phase: null; termKey: null };

const addDays = (date: string, days: number): string => {
  const d = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + days));
  return d.toISOString().slice(0, 10);
};
const termOf = (date: string): { year: number; semester: 1 | 2 } => {
  const m = Number(date.slice(5, 7));
  // 1·2월 수강신청은 그해 1학기, 7·8월 수강신청은 그해 2학기
  return { year: Number(date.slice(0, 4)), semester: m <= 6 ? 1 : 2 };
};
const keyOf = (t: { year: number; semester: 1 | 2 }) => `${t.year}-${t.semester}`;
const regular = (e: CalendarEvent) => !e.kind;

/**
 * 학사일정 전체를 시기 구간으로 나눈다(시작일 순). 다음 학기의 정정(2차)·기말이 아직 없으면 거기서 끊는다.
 * 같은 학사일정이면 늘 같은 구간이 나온다.
 */
export function cycleWindows(cal: Calendar): CycleWindow[] {
  const ev = cal.events;
  // 학기마다 학년별 수강신청 묶음(같은 학기 = 같은 달력 학기)
  const regByTerm = new Map<string, CalendarEvent[]>();
  for (const e of ev) {
    if (e.kind !== 'registration') continue;
    const k = keyOf(termOf(e.start));
    regByTerm.set(k, [...(regByTerm.get(k) ?? []), e]);
  }
  const terms = [...regByTerm.entries()].map(([termKey, regs]) => {
    const regStart = regs.map((r) => r.start).sort()[0];
    const prepStart = addDays(regStart, -REGISTRATION_LEAD_DAYS);
    const opening = ev.find((e) => regular(e) && e.name.includes('개강') && e.start > regStart && dayDiff(regStart, e.start) <= 60) ?? null;
    const fix2 = ev.find((e) => regular(e) && /정정\s*\(2차\)/.test(e.name) && e.start > regStart && dayDiff(regStart, e.start) <= 60) ?? null;
    const final = opening ? (ev.find((e) => e.kind === 'final' && e.start > opening.start) ?? null) : null;
    const vacation = final ? (ev.find((e) => regular(e) && /방학\s*시작/.test(e.name) && e.start >= final.start) ?? null) : null;
    return { termKey, term: termOf(regStart), prepStart, fix2, final, vacation };
  });
  terms.sort((a, b) => a.prepStart.localeCompare(b.prepStart));
  const out: CycleWindow[] = [];
  terms.forEach((t, i) => {
    const nextPrep = terms[i + 1]?.prepStart ?? null;
    const push = (phase: CyclePhase, start: string, end: string) => {
      if (end >= start) out.push({ phase, term: t.term, termKey: t.termKey, start, end });
    };
    if (!t.fix2) return;
    push('registration', t.prepStart, t.fix2.end);
    if (!t.final) return;
    push('in-term', addDays(t.fix2.end, 1), addDays(t.final.start, -1));
    const wrapLimit = t.vacation ? addDays(t.vacation.start, WRAP_UP_DAYS - 1) : t.final.end;
    const wrapEnd = nextPrep && addDays(nextPrep, -1) < wrapLimit ? addDays(nextPrep, -1) : wrapLimit;
    push('wrap-up', t.final.start, wrapEnd);
    if (nextPrep) push('break', addDays(wrapEnd, 1), addDays(nextPrep, -1));
  });
  return out;
}

/** 오늘이 어느 시기인지. 남은 날(daysLeft)은 그 시기 끝 날까지(오늘이 끝 날이면 0) */
export function cycleNow(cal: Calendar, today: string): CycleNow {
  const w = cycleWindows(cal).find((x) => x.start <= today && today <= x.end);
  if (!w) {
    // 다음 학기 수강신청 준비가 시작됐지만 정정(2차)이 아직 학사일정에 없으면: 준비 시기로 보되 끝 날은 학사일정의 마지막 날
    const pending = pendingRegistration(cal, today);
    return pending ? { ...pending, known: true, daysLeft: dayDiff(today, pending.end) } : { known: false, phase: null, termKey: null };
  }
  return { ...w, known: true, daysLeft: dayDiff(today, w.end) };
}

function pendingRegistration(cal: Calendar, today: string): CycleWindow | null {
  const regs = cal.events.filter((e) => e.kind === 'registration');
  const last = cal.events.reduce((m, e) => (e.end > m ? e.end : m), cal.events[0]?.end ?? today);
  const windows = cycleWindows(cal);
  for (const r of regs) {
    const t = termOf(r.start);
    const key = keyOf(t);
    if (windows.some((w) => w.termKey === key && w.phase === 'registration')) continue;
    const first = regs.filter((x) => keyOf(termOf(x.start)) === key).map((x) => x.start).sort()[0];
    const start = addDays(first, -REGISTRATION_LEAD_DAYS);
    if (start <= today && today <= last) return { phase: 'registration', term: t, termKey: key, start, end: last };
  }
  return null;
}

// ---------- 체크리스트 ----------

/** 항목이 언제 보이는지: change-period는 그 시기에 트랙변경·트랙선택·전과·다전공 신청 기간이 있을 때만 */
export const ChecklistItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  phase: z.enum(CYCLE_PHASES),
  /** 연결 화면(ScreenId). 화면 이름 확인은 tests/cycle.test.ts가 한다 */
  screen: z.string().min(1),
  /** 이 항목에 날짜를 붙일 학사일정 종류(그 시기 안의 첫 일정) */
  events: z.array(z.string()).default([]),
  when: z.enum(['always', 'change-period']).default('always'),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export const ChecklistSchema = z.object({ _note: z.string().optional(), items: z.array(ChecklistItemSchema).min(1) });

export function loadChecklist(raw: unknown = checklistJson): ChecklistItem[] {
  return ChecklistSchema.parse(raw).items;
}

/** 다전공·트랙 관련 신청 기간(체크리스트 change-period 항목이 보일 조건) */
export const CHANGE_KINDS: readonly CalendarKind[] = ['track-change', 'track-select', 'transfer', 'extra-unit'];

/** 체크리스트 항목에 일정을 붙일 때 시기 끝 뒤로 더 보는 날 */
export const EVENT_REACH_DAYS = 14;

export interface ChecklistEntry {
  id: string;
  screen: string;
  /** 붙인 학사일정(그 시기 안의 첫 일정). 없으면 null */
  event: { name: string; kind: string; start: string; end: string } | null;
  done: boolean;
  /** 붙인 일정이 오늘보다 앞서 끝났는지(AC-1). today를 주지 않았거나 붙인 일정이 없으면 false. 화면은 지난 항목을 할 일에서 빼고 "지남"으로 접는다 */
  past: boolean;
}

/**
 * 이 시기의 체크리스트. checked는 이 학기(termKey)에 체크한 항목 id.
 * 일정은 시기 구간(끝난 뒤 EVENT_REACH_DAYS일까지) 안에 걸치는 것만 붙인다. today를 주면 아직 끝나지 않은 일정을 먼저 고른다(모두 지났으면 마지막 것).
 */
export function checklistFor(items: readonly ChecklistItem[], cal: Calendar, window: Pick<CycleWindow, 'phase' | 'start' | 'end'>, checked: readonly string[], today?: string): ChecklistEntry[] {
  const inWindow = (e: CalendarEvent) => e.end >= window.start && e.start <= window.end;
  // 날짜를 붙일 때는 시기가 끝난 뒤 EVENT_REACH_DAYS일 안에 시작하는 일정까지 본다(학기 중에 다가올 기말고사를 미리 보이게)
  const reachEnd = addDays(window.end, EVENT_REACH_DAYS);
  const inReach = (e: CalendarEvent) => e.end >= window.start && e.start <= reachEnd;
  const hasChange = cal.events.some((e) => e.kind && CHANGE_KINDS.includes(e.kind as CalendarKind) && inWindow(e));
  return items
    .filter((i) => i.phase === window.phase && (i.when === 'always' || hasChange))
    .map((i) => {
      const matches = cal.events.filter((x) => x.kind && i.events.includes(x.kind) && inReach(x));
      const e = (today ? matches.find((x) => x.end >= today) : undefined) ?? (today ? matches[matches.length - 1] : matches[0]);
      return { id: i.id, screen: i.screen, event: e ? { name: e.name, kind: e.kind!, start: e.start, end: e.end } : null, done: checked.includes(i.id), past: !!today && !!e && e.end < today };
    });
}

/** 체크 진행: 한 항목 = 같은 무게 */
export function checklistProgress(entries: readonly (Pick<ChecklistEntry, 'done'> & Partial<Pick<ChecklistEntry, 'past'>>)[]): { done: number; total: number; percent: number } {
  // 기간이 지났는데 체크하지 않은 항목은 더는 할 수 없는 일이라 세지 않는다(AC-1)
  const live = entries.filter((e) => e.done || !e.past);
  const done = live.filter((e) => e.done).length;
  return { done, total: live.length, percent: live.length === 0 ? 0 : Math.round((done / live.length) * 100) };
}

/** 체크 상태 바꾸기(학기별 저장 값 → 새 값). 같은 입력에는 같은 결과 */
export function toggleCheck(saved: Readonly<Record<string, readonly string[]>>, termKey: string, id: string): Record<string, string[]> {
  const list = saved[termKey] ?? [];
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  return { ...Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, [...v]])), [termKey]: next };
}
