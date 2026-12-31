// 홈 "오늘 할 일" 허브(M-2)·묶음 허브·알림함·학기 사이클 화면 값.
// 숫자는 각 기능의 계산 결과(엔진 report, 졸업 내비 criticalPath, 학사일정, 알림 모으기 lib/inbox)를 그대로 쓰고,
// 여기서는 문장과 연결 화면만 붙인다. 컴포넌트는 이 값만 그린다(tests/home-hub.test.ts).
import { ko, untilText } from '../../content/ko';
import { simple } from '../../content/simple';
import { vacation } from '../../content/vacation';
import type { CalendarAlert, ChecklistEntry, CycleNow } from '../../lib/calendar';
import type { Report } from '../../lib/engine';
import { collectInbox, DEADLINE_KINDS, unreadCount, type InboxKind } from '../../lib/inbox';
import type { CriticalPath, RegularTerms, Roadmap } from '../../lib/roadmap';
import type { Student } from '../../lib/curriculum/schema';
import type { TopicId } from '../../lib/consult';
import type { Destination } from '../demo/screens';
import { degreeText } from '../navigate/viewModel';
import { creditPair, expectedGraduation } from '../numbers';
import { HUB_GROUPS, type HubGroupId } from '../hub/groups';

const h = ko.hub;

// ---------- 맨 위(hero) ----------

export interface HeroRing {
  key: 'total' | 'major' | 'liberal';
  label: string;
  earned: number;
  required: number;
  percent: number;
  sub: string;
}
export interface HomeHero {
  /** 졸업 학점과 요건을 다 채웠는지(상태 문장의 "다 채웠어요"와 같은 판정). 작은 축하(별)를 한 번 보일지 고른다 */
  allDone: boolean;
  /** "예상 졸업 2028년 2월"(졸업 내비 결과 그대로, features/numbers.ts expectedGraduation과 같은 글자) */
  graduation: string;
  /** 정규 마지막 학기보다 늦으면 "정규보다 n학기 늦어요". 정규 학기 정보를 주지 않았거나 늦지 않으면 null */
  graduationNote: string | null;
  degree: string;
  rings: HeroRing[];
  /** 고리 가운데 숫자: 총학점 고리의 percent 그대로(범례와 같은 값, D-016 P-2) */
  center: number;
  /** 홈 고리 하나(D-016 P-3): 총학점 고리. 전공·교양은 이수 현황에서(누르면 이동) */
  total: HeroRing;
  /** 화면 낭독기 글자: "총학점 75 / 130 · 전공 … · 교양 …"(홈은 총학점 고리 하나만 보인다) */
  ringLabel: string;
  line: { text: string; tone: 'ok' | 'warn' };
}

/** 고리 하나. 넘게 들은 학점은 필요 학점에서 멈추고 "(+초과)"를 붙인다(creditPair: 이수 현황판과 같은 글자) */
const ring = (key: HeroRing['key'], earned: number, required: number): HeroRing => {
  const p = creditPair(earned, required);
  return { key, label: h.rings[key], earned: p.shown, required, percent: p.percent, sub: p.text };
};

/** 한 과목 학점으로 어림하는 값(선택필수교양 영역 과목은 대부분 3학점). 상태 문장 고르기에만 쓴다 */
const AREA_COURSE_CREDITS = 3;

/**
 * 상태 한 문장: 졸업이 밀리면 졸업 내비 문장, 다 채웠으면 끝, 교양이 영역만 남았으면 "선택필수교양 n과목만 더",
 * 그 밖에는 남은 학점(전공·교양). 숫자는 엔진 report 그대로.
 */
export function statusLine(report: Pick<Report, 'remaining' | 'liberal' | 'liberalDetail' | 'slots'>, nav: Pick<CriticalPath, 'delayTerms'>, navLead: string): HomeHero['line'] {
  if (nav.delayTerms > 0) return { text: h.line.late(navLead), tone: 'warn' };
  const liberalLeft = Math.max(0, report.liberal.required - report.liberal.earned);
  const d = report.liberalDetail;
  const liberalDone = liberalLeft === 0 && (d?.done ?? true);
  const majorLeft = report.slots.reduce((a, s) => a + Math.max(0, s.required - s.earned), 0);
  if (report.remaining.credits === 0 && liberalDone && majorLeft === 0) return { text: h.line.done, tone: 'ok' };
  const groupsLeft = d ? d.required.filter((g) => !g.done).length : 0;
  const areasLeft = d?.distribution?.needAreas ?? 0;
  const areaCreditsLeft = d?.distribution?.needCredits ?? 0;
  if (!liberalDone && groupsLeft === 0 && areasLeft > 0 && areaCreditsLeft === 0 && liberalLeft <= areasLeft * AREA_COURSE_CREDITS)
    return { text: h.line.liberalAreas(areasLeft), tone: 'ok' };
  if (majorLeft === 0 && liberalLeft > 0) return { text: h.line.liberalLeft(liberalLeft), tone: 'ok' };
  if (liberalDone && majorLeft > 0 && report.remaining.credits <= majorLeft) return { text: h.line.majorLeft(majorLeft), tone: 'ok' };
  return { text: h.line.creditsLeft(report.remaining.credits, majorLeft, liberalLeft), tone: 'ok' };
}

/** 3겹 고리 값(총학점·전공·교양). 홈 hero와 이수 현황 맨 위가 같은 값을 쓴다(D-014) */
export function progressRings(report: Pick<Report, 'total' | 'slots' | 'liberal'>): HeroRing[] {
  const major = report.slots.reduce((a, s) => ({ earned: a.earned + Math.min(s.earned, s.required), required: a.required + s.required }), { earned: 0, required: 0 });
  return [ring('total', report.total.earned, report.total.required), ring('major', major.earned, major.required), ring('liberal', report.liberal.earned, report.liberal.required)];
}

/** 고리 가운데 숫자 = 총학점 고리의 percent(범례 첫 줄과 같은 값). 고리가 없으면 0 */
export const ringCenter = (rings: readonly HeroRing[]): number => rings.find((r) => r.key === 'total')?.percent ?? 0;

/**
 * 홈 맨 위 숫자. 인사말·날짜 칩은 D-016 P-3에서 뺐다(학생 이름은 상단 칩에만)
 */
export function buildHomeHero(input: { report: Report; nav: Pick<CriticalPath, 'graduation' | 'delayTerms'>; navLead: string; /** 남은 정규 학기. 주면 "정규보다 n학기 늦어요"를 붙인다 */ regular?: Pick<RegularTerms, 'graduation'> }): HomeHero {
  const { report, nav } = input;
  const degree = degreeText(nav.graduation);
  const line = statusLine(report, nav, input.navLead);
  const rings = progressRings(report);
  const total = rings.find((r) => r.key === 'total')!;
  return {
    allDone: line.text === h.line.done,
    graduation: h.graduation(degree),
    graduationNote: input.regular ? expectedGraduation(nav, input.regular).note : null,
    degree,
    rings,
    center: ringCenter(rings),
    total,
    ringLabel: h.ringSummary(rings.map((r) => `${r.label} ${r.sub}`)),
    line,
  };
}

/**
 * 간단히 보기 첫 카드(D-081): 들은 학점과 로드맵에 계획한 학점을 나눠 말한다. 로드맵은 "다 넣었어요", 홈은 "130학점 남음"이라 어긋나 보이던 것을 한 줄로 잇는다.
 * total.left: 판정의 남은 학점(report.remaining.credits). 두 트랙을 다 채워야 해서 총학점의 빈 만큼(130 − 들은 학점)보다 클 수 있으므로 여기서 빼서 만들지 않는다
 * projected: 로드맵대로 다 마쳤을 때의 총학점(checkRoadmap). 모르면 null
 */
export interface CreditSplit {
  left: number;
  earned: number;
  planned: number;
  required: number;
  /** "들은 학점 45 · 계획한 학점 85" */
  text: string;
  /** "남은 학점은 로드맵에 다 넣었어요". 다 들었거나 모르면 null */
  note: string | null;
}
export function creditSplit(total: Pick<HeroRing, 'earned' | 'required'> & { left: number }, projected: number | null, /** 과목을 아직 안 고른 빈칸 수(고를 과목이 있는 것만) */ pick = 0): CreditSplit {
  const { required, left } = total;
  const earned = Math.min(total.earned, required);
  const planned = projected === null ? 0 : Math.min(left, Math.max(0, projected - total.earned));
  const s = simple.home;
  return { left, earned, planned, required, text: s.split(earned, planned), note: left === 0 || projected === null ? null : planned >= left ? (pick > 0 ? s.plannedPick(pick) : s.plannedAll) : s.plannedLeft(left - planned) };
}

// ---------- 지금 할 일(가장 급한 3개) ----------

export interface HomeTodo {
  id: string;
  title: string;
  reason: string;
  to: Destination;
  /** 마감 7일 안 또는 놓치면 1년 밀림 */
  urgent: boolean;
  /** 마감일(YYYY-MM-DD). 학사일정에서 온 할 일만. 홈 "곧 마감"과 겹치는지 볼 때 쓴다(soonRows skip) */
  due?: string;
  /** 줄 오른쪽에 보일 남은 날("시작까지 32일"). 있을 때만 */
  when?: string | null;
  /** 상담 길찾기 주제와 물어볼 것(트랙변경 신청 할 일). 할 일 시트에 "누구에게 물어보지?"·"상담 준비 카드 만들기"(D-016 P-5: 이수 현황에서 옮김) */
  consult?: { topic: TopicId; questions: string[] };
}

/** 졸업 내비에서 놓치면 1년 밀리는 과목 가운데 아직 로드맵에 없거나 늦게 놓은 과목 */
export function oneYearTodos(nav: Pick<CriticalPath, 'nodes'>, nameOf: (id: string) => string): HomeTodo[] {
  return nav.nodes
    .filter((n) => n.oneYear && (n.planned === null || n.late))
    .sort((a, b) => (a.latest ?? 99) - (b.latest ?? 99) || a.id.localeCompare(b.id))
    .map((n) => ({ id: `one-year-${n.id}`, title: h.oneYear(nameOf(n.id)), reason: h.oneYearReason, to: 'navigate' as const, urgent: true }));
}

/**
 * 할 일·놓치면 1년 밀리는 과목·상담 약속에서 가장 급한 3개.
 * 순서: 마감 7일 안의 상담 할 일·학사일정 할 일 → 놓치면 1년 밀리는 과목 → 나머지 상담 할 일 → 나머지 할 일(원래 순서).
 */
export function pickTopTodos(input: {
  consult: readonly { id: string; title: string; reason: string; to: Destination; urgent: boolean }[];
  oneYear: readonly HomeTodo[];
  todos: readonly { id: string; title: string; reason: string; to: Destination; due?: string; consult?: { topic: TopicId; questions: string[] } }[];
  today: string;
  limit?: number;
}): HomeTodo[] {
  const soon = (due?: string) => !!due && due >= input.today && dayGap(input.today, due) <= 7;
  const ranked = [
    ...input.consult.map((t) => ({ t: { ...t }, rank: t.urgent ? 0 : 2 })),
    ...input.todos.map((t) => ({ t: { id: t.id, title: t.title, reason: t.reason, to: t.to, urgent: soon(t.due), ...(t.due ? { due: t.due } : {}), ...(t.consult ? { consult: t.consult } : {}) }, rank: soon(t.due) ? 0 : 3 })),
    ...input.oneYear.map((t) => ({ t, rank: 1 })),
  ];
  const seen = new Set<string>();
  return ranked
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.t)
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .slice(0, input.limit ?? 3);
}

/** 학사일정 신청 할 일(결정 84): 한 달 안에 시작하는 신청을 가까운 순으로 둘까지. */
export function calendarTodos(alerts: readonly CalendarAlert[], opts: { plannedChange: boolean }): { id: string; title: string; reason: string; to: Destination; due: string }[] {
  const t = vacation.todo;
  return alerts
    .flatMap((a) => {
      const period = vacation.period(a.start, a.end);
      const [title, to]: [string | null, Destination] =
        a.kind === 'track-change' ? [opts.plannedChange ? null : t.trackChange(period), 'change']
        : a.kind === 'extra-unit' ? [t.extraUnit(period), 'change']
        : a.kind === 'registration' ? [t.registration(a.grade ?? 1, period), 'timetable']
        : a.kind === 'category-change' ? [t.category(period), 'consult']
        : a.kind === 'drop' ? [t.drop(period), 'roadmap']
        : a.kind === 'early-graduation' ? [t.early(period), 'requirements']
        : a.kind === 'graduation-deferral' ? [t.deferral(period), 'requirements']
        : [null, 'todo'];
      if (!title || a.daysToStart > CALENDAR_TODO_DAYS) return [];
      const why = a.kind === 'category-change' ? t.category2 : a.lastChance ? t.last : t.onlyThen;
      return [{ id: `cal-${a.id}`, title, reason: `${a.ongoing ? t.now(a.daysToEnd) : t.starts(a.daysToStart)} · ${why}`, to, due: a.end }];
    })
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 2);
}
/** 신청 며칠 전부터 할 일로 두는지(알림함 INBOX_CALENDAR_DAYS와 같다) */
const CALENDAR_TODO_DAYS = 30;

const dayGap = (a: string, b: string) => {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
};

// ---------- 알림함 ----------

export interface InboxSources {
  today: string;
  calendar: readonly { id: string; title: string; start: string; end: string; to: Destination }[];
  certs: readonly { id: string; title: string; start: string; end: string }[];
  recruits: readonly { id: string; title: string; start: string; end: string }[];
  consult: readonly { id: string; title: string; due: string; to: Destination }[];
  notices: readonly { id: string; title: string; postedAt: string }[];
  navWarnings: readonly { id: string; title: string; firstSeen: string }[];
  phase: { id: string; title: string; start: string } | null;
}

export interface InboxRow {
  id: string;
  kind: InboxKind;
  kindLabel: string;
  title: string;
  /** "마감까지 3일", "11월 25일 올라옴" … */
  when: string;
  date: string;
  to: Destination;
  unread: boolean;
  /** 마감 이틀 안 */
  urgent: boolean;
  deadline: boolean;
  /** 마감까지 남은 날(마감 알림만, 아니면 null) */
  daysLeft: number | null;
  /** 아직 열리지 않은 기간의 시작까지 남은 날. 열렸거나 없으면 null */
  daysToStart: number | null;
}

export interface InboxView {
  rows: InboxRow[];
  unread: number;
  lead: string;
}

const dotted = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/** 알림 모으기(lib/inbox collectInbox) → 줄마다 문장과 연결 화면. read: 읽은 알림 id */
export function buildInboxView(src: InboxSources, read: readonly string[]): InboxView {
  const items = collectInbox({
    today: src.today,
    calendar: src.calendar,
    certs: src.certs,
    recruits: src.recruits,
    consult: src.consult.map((c) => ({ id: c.id, due: c.due })),
    notices: src.notices.map((n) => ({ id: n.id, postedAt: n.postedAt })),
    navWarnings: src.navWarnings.map((w) => ({ id: w.id, firstSeen: w.firstSeen })),
    phase: src.phase ? { id: src.phase.id, start: src.phase.start } : null,
  });
  const readSet = new Set(read);
  const find = <T extends { id: string }>(list: readonly T[], id: string) => list.find((x) => x.id === id)!;
  const rows = items.map((it): InboxRow => {
    const base = { id: it.id, kind: it.kind, kindLabel: ko.inbox.kind[it.kind], date: it.date, unread: !readSet.has(it.id), deadline: DEADLINE_KINDS.has(it.kind), urgent: it.daysLeft !== null && it.daysLeft <= 2, daysLeft: it.daysLeft, daysToStart: it.daysToStart };
    const left = ko.inbox.left(it.daysLeft ?? 0, it.daysToStart);
    switch (it.kind) {
      case 'calendar-deadline': {
        const c = find(src.calendar, it.ref);
        return { ...base, title: c.title, when: left, to: c.to };
      }
      case 'cert-deadline':
        return { ...base, title: find(src.certs, it.ref).title, when: left, to: 'calendar' };
      case 'recruit-deadline':
        return { ...base, title: find(src.recruits, it.ref).title, when: left, to: 'activities' };
      case 'consult-due': {
        const c = find(src.consult, it.ref);
        return { ...base, title: c.title, when: left, to: c.to };
      }
      case 'notice-new':
        return { ...base, title: find(src.notices, it.ref).title, when: ko.inbox.posted(dotted(it.date)), to: 'notices' };
      case 'recruit-open':
        return { ...base, title: find(src.recruits, it.ref).title, when: ko.inbox.started(dotted(it.date)), to: 'activities' };
      case 'nav-warning':
        return { ...base, title: find(src.navWarnings, it.ref).title, when: ko.inbox.since(dotted(it.date)), to: 'navigate' };
      case 'cycle-phase':
        return { ...base, title: src.phase!.title, when: ko.inbox.since(dotted(it.date)), to: 'todo' };
    }
  });
  const unread = unreadCount(items, read);
  return { rows, unread, lead: ko.inbox.lead(unread, rows.length) };
}

/** 홈 "이번 주 할 일"(옛 곧 마감, V-3) 한 줄(D-016 P-3): 이름 · D-n. ids는 한 줄로 묶인 알림 id 모두 */
export type SoonRow = InboxRow & { ids: string[]; /** "마감까지 3일", "시작까지 5일", "오늘 마감" */ dday: string; /** 누르면 가는 곳: 할 일 화면(학사일정·자격증은 할 일 › 학사일정 탭, 비교과는 비교과 모집) */ go: Destination };

/** 곧 마감 한 줄의 색 구분(W-3): 비교과 일정 · 학사 일정 · 자격증 */
export type SoonTone = 'activity' | 'academic' | 'cert';
export const soonTone = (kind: InboxKind): SoonTone => (kind === 'recruit-deadline' || kind === 'recruit-open' ? 'activity' : kind === 'cert-deadline' ? 'cert' : 'academic');

/** "곧 마감" 카드 맨 위 답: "마감 3개 · 가장 가까운 것 오늘". 없으면 "7일 안에 마감하는 일은 없어요" */
export function soonHeadline(rows: readonly (Pick<SoonRow, 'ids' | 'daysLeft'> & { daysToStart?: number | null })[]): string {
  if (rows.length === 0) return h.soonNone;
  const count = rows.reduce((a, r) => a + r.ids.length, 0);
  const nearest = [...rows].sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))[0];
  return h.soonHead(count, (nearest.daysLeft ?? 0) <= 0 ? h.today : h.dday(nearest.daysToStart ?? null, nearest.daysLeft ?? 0));
}

/** "지금 할 일" 카드 맨 위 답: "할 일 3개 · 급한 것 1개" */
export function todoHeadline(todos: readonly Pick<HomeTodo, 'urgent'>[]): string {
  if (todos.length === 0) return h.todoNone;
  const urgent = todos.filter((t) => t.urgent).length;
  return urgent > 0 ? h.todoHeadUrgent(todos.length, urgent) : h.todoHead(todos.length);
}

/** 이번 주 할 일을 누르면 가는 곳(V-3: 할 일 화면). 비교과 모집은 할 일 화면에 목록이 없어 비교과 화면으로 */
export function weeklyDestination(kind: InboxKind): Destination {
  if (kind === 'calendar-deadline' || kind === 'cert-deadline') return 'calendar';
  if (kind === 'recruit-deadline' || kind === 'recruit-open') return 'activities';
  return 'todo';
}

/**
 * 홈 "곧 마감": 마감 알림만(상담 할 일은 "지금 할 일"에 있다), 가까운 순 limit개. 같은 종류가 같은 날 마감이면 한 줄로 묶는다(D-016 P-2: "오늘 마감" 세 줄이 겹치던 것).
 * 묶은 줄은 맨 앞 알림의 제목 + "외 n건", ids에 묶인 알림 id가 모두 있다.
 * skip(D-016 P-3): 홈 "지금 할 일"에 이미 있는 할 일(같은 화면·같은 마감일)은 곧 마감에서 뺀다. 같은 할 일은 홈에 한 번만
 */
export function soonRows(view: InboxView, limit = 3, skip: readonly Pick<HomeTodo, 'to' | 'due'>[] = []): SoonRow[] {
  const groups: { first: InboxRow; ids: string[]; unread: boolean }[] = [];
  const dup = (r: InboxRow) => skip.some((t) => t.due !== undefined && t.due === r.date && t.to === r.to);
  for (const r of view.rows) {
    if (!r.deadline || r.kind === 'consult-due' || dup(r)) continue;
    const same = groups.find((g) => g.first.kind === r.kind && g.first.date === r.date);
    if (same) {
      same.ids.push(r.id);
      same.unread = same.unread || r.unread;
    } else groups.push({ first: r, ids: [r.id], unread: r.unread });
  }
  return groups
    .slice(0, limit)
    .map((g) => ({ ...g.first, title: g.ids.length > 1 ? h.soonGroup(g.first.title, g.ids.length - 1) : g.first.title, unread: g.unread, ids: g.ids, dday: h.dday(g.first.daysToStart, g.first.daysLeft ?? 0), go: weeklyDestination(g.first.kind) }));
}

/** 알림 수 배지 글자(상단 종): 99를 넘으면 "99+" */
export const badgeText = (n: number): string => (n > 99 ? '99+' : String(n));

/** 졸업 내비 경고(알림함 "졸업 내비 경고가 새로 생김"): 놓치면 1년 밀리는데 로드맵에 없거나 늦은 과목(제때 넣어 둔 과목은 알리지 않는다, D-058). id는 과목마다 하나 */
export function navWarnings(nav: Pick<CriticalPath, 'nodes'>, nameOf: (id: string) => string): { id: string; title: string }[] {
  return nav.nodes.flatMap((n) => [
    ...(n.oneYear && (n.planned === null || n.late) ? [{ id: `${n.id}:one-year`, title: ko.inbox.oneYear(nameOf(n.id)) }] : []),
    ...(n.late ? [{ id: `${n.id}:late`, title: ko.inbox.late(nameOf(n.id), n.delayTerms) }] : []),
  ]);
}

// ---------- 학기 사이클 ----------

export interface CycleRow {
  id: string;
  label: string;
  to: Destination;
  done: boolean;
  /** 붙인 학사일정(예: "수강신청 포기 9.9~9.10") */
  date: string | null;
  /** 붙인 일정이 이미 끝났고 체크하지 않은 항목(AC-1): 홈에서는 빼고, 체크리스트에서는 "지남"으로 접는다 */
  past: boolean;
}
export interface CycleView {
  known: boolean;
  /** "2026-2학기 · 학기 중" */
  title: string;
  phaseLabel: string;
  until: string;
  termKey: string | null;
  /** 알림함 "학기 사이클 단계 바뀜"의 id(학기|시기) */
  phaseId: string | null;
  start: string | null;
  /** text "체크 1 / 4", short "1 / 4"(홈 "이번 학기 체크" 한 줄 옆, D-016 P-3) */
  progress: { done: number; total: number; percent: number; text: string; short: string };
  rows: CycleRow[];
}

const period = (start: string, end: string) => {
  const a = `${Number(start.slice(5, 7))}.${Number(start.slice(8, 10))}`;
  const b = `${Number(end.slice(5, 7))}.${Number(end.slice(8, 10))}`;
  return start === end ? a : `${a}~${b}`;
};

export function buildCycleView(now: CycleNow, entries: readonly ChecklistEntry[]): CycleView {
  const c = ko.cycle;
  if (!now.known) return { known: false, title: c.unknown, phaseLabel: '', until: '', termKey: null, phaseId: null, start: null, progress: { done: 0, total: 0, percent: 0, text: c.progress(0, 0), short: ko.progress(0, 0) }, rows: [] };
  const phaseLabel = c.phase[now.phase];
  // 기간이 지났는데 체크하지 않은 항목은 진행 수에서 뺀다(AC-1, lib/calendar checklistProgress와 같은 셈)
  const live = entries.filter((e) => e.done || !e.past);
  const done = live.filter((e) => e.done).length;
  const total = live.length;
  return {
    known: true,
    title: c.title(now.termKey, phaseLabel),
    phaseLabel,
    until: c.until(dotted(now.end), now.daysLeft),
    termKey: now.termKey,
    phaseId: `${now.termKey}|${now.phase}`,
    start: now.start,
    progress: { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100), text: c.progress(done, total), short: ko.progress(done, total) },
    rows: entries.map((e) => ({ id: e.id, label: c.items[e.id] ?? e.id, to: e.screen as Destination, done: e.done, date: e.event ? c.eventDate(e.event.name, period(e.event.start, e.event.end)) : null, past: e.past && !e.done })),
  };
}

// ---------- 묶음 카드·허브 요약 ----------

export interface GroupCard {
  id: HubGroupId;
  name: string;
  /** 묶음마다 핵심 숫자 하나(글자 한 줄, "남은 학기 2") */
  key: string;
  /** 허브 머리 큰 숫자(D-016 P-3): label + value + unit("남은 학기" 2). 0이어도 숫자로(글자를 큰 숫자 크기로 쓰지 않는다) */
  head: { label: string; value: string; unit?: string };
}

export interface GroupNumbers {
  /** 남은 정규 학기(lib/roadmap regularTerms: 정규 8학기 기준, 다닌 학기·수강 중 학기를 빼고 휴학은 세지 않음) */
  termsLeft: number;
  creditsLeft: number;
  pointsLeft: number;
  consultTodos: number;
}

export function groupNumbers(input: { regular: Pick<RegularTerms, 'count'>; report: Pick<Report, 'remaining' | 'extracurricular'>; consultTodos: number }): GroupNumbers {
  return {
    termsLeft: input.regular.count,
    creditsLeft: input.report.remaining.credits,
    pointsLeft: input.report.extracurricular.remaining,
    consultTodos: input.consultTodos,
  };
}

export function buildGroupCards(numbers: GroupNumbers): GroupCard[] {
  const n: Record<HubGroupId, number> = { plan: numbers.termsLeft, check: numbers.creditsLeft, act: numbers.pointsLeft, help: numbers.consultTodos };
  return HUB_GROUPS.map((id) => {
    const key = h.key[id](n[id]);
    const head = { label: h.head[id].label, value: String(n[id]), ...(h.head[id].unit ? { unit: h.head[id].unit } : {}) };
    return { id, name: h.groups[id].name, key, head };
  });
}

/** 홈의 짧은 체크리스트(D-014): 아직 하지 않은 항목을 원래 순서대로 n개. 체크하면 빠지고 다음 항목이 올라온다 */
export function compactCycleRows(cycle: Pick<CycleView, 'rows'>, n: number): CycleRow[] {
  return cycle.rows.filter((r) => !r.done && !r.past).slice(0, n);
}

/** 체크리스트 전체 보기: 앞으로 할 것(체크한 것 포함)과 기간이 지난 것("지남"으로 접는다)을 나눈다 */
export function splitCycleRows(cycle: Pick<CycleView, 'rows'>): { live: CycleRow[]; past: CycleRow[] } {
  return { live: cycle.rows.filter((r) => !r.past), past: cycle.rows.filter((r) => r.past) };
}

// ---------- 지금 할 일 한 구역(AC-2) ----------

/** 홈 "지금 할 일" 한 줄: 마감(이번 주 할 일) · 할 일 · 이번 학기 체크를 한 목록으로 */
export interface NowRow {
  id: string;
  kind: 'moment' | 'due' | 'todo' | 'check';
  /** 종류 칩의 색(마감은 비교과 · 학사 · 자격증) */
  tone: SoonTone | 'todo' | 'check';
  chip: string;
  title: string;
  /** "D-3", "9.9~9.10" 같은 짧은 날짜. 없으면 null */
  when: string | null;
  urgent: boolean;
  /** 놓치면 안 되는 한 줄(경고 색, 시기별 할 일만) */
  warn?: string | null;
}

/** 시기별 할 일(성적 넣기 · 트랙변경 신청 · 학기 돌아보기 …) 한 줄의 id */
export const MOMENT_ROW = 'moment';

/** 홈 시기별 카드가 고른 내게 맞는 모집 비교과(이름, 마감까지 남은 날) */
export interface NowRecruit {
  name: string;
  daysLeft: number;
}
/** 내게 맞는 모집 줄의 id(누르면 비교과 화면으로) */
export const RECRUIT_ROW = 'due:recruit';

/**
 * 셋을 합쳐 마감 순으로: 마감이 있는 것(가까운 순) → 할 일(급한 것 먼저) → 이번 학기 체크(아직 안 했고 지나지 않은 것).
 * 같은 일을 두 번 보이지 않게, 마감과 같은 날짜의 할 일은 soonRows가 이미 뺀다. total은 모두 합친 수(앞 n개만 rows, 마감이 n개 이상이어도 할 일 한 줄은 남긴다)
 */
export function nowRows(soon: readonly SoonRow[], todos: readonly HomeTodo[], cycle: Pick<CycleView, 'rows'>, n = 3, recruit: NowRecruit | null = null, moment: { row: string; warn: string | null; to: string } | null = null): { rows: NowRow[]; total: number; more: number } {
  const dueRows = soon.map((r) => ({ d: r.daysLeft ?? 0, row: { id: `due:${r.id}`, kind: 'due', tone: soonTone(r.kind), chip: h.soonTone[soonTone(r.kind)], title: r.title, when: r.dday, urgent: r.urgent } satisfies NowRow }));
  // AE-2: 홈 맨 위에 따로 있던 "내게 맞는 비교과 모집" 카드는 이 목록의 마감 한 줄로(이미 마감 줄에 같은 이름이 있으면 한 번만)
  if (recruit && !soon.some((r) => r.title === recruit.name))
    dueRows.push({ d: recruit.daysLeft, row: { id: RECRUIT_ROW, kind: 'due', tone: 'activity', chip: h.soonTone.activity, title: recruit.name, when: h.dday(null, recruit.daysLeft), urgent: recruit.daysLeft <= 2 } });
  const due: NowRow[] = dueRows.sort((a, b) => a.d - b.d).map((x) => x.row);
  // AM-3: 시기별 할 일은 카드로 따로 두지 않고 맨 앞 한 줄로. 같은 화면으로 가는 할 일은 같은 일이라 뺀다
  const lead: NowRow[] = moment ? [{ id: MOMENT_ROW, kind: 'moment', tone: 'academic', chip: h.soonTone.academic, title: moment.row, when: null, urgent: false, warn: moment.warn }] : [];
  const todo: NowRow[] = todos
    .filter((t) => t.to !== moment?.to)
    .sort((a, b) => Number(b.urgent) - Number(a.urgent))
    .map((t) => ({ id: `todo:${t.id}`, kind: 'todo', tone: 'todo', chip: h.nowKind.todo, title: t.title, when: t.when ?? null, urgent: t.urgent }));
  const check: NowRow[] = cycle.rows.filter((r) => !r.done && !r.past).map((r) => ({ id: `check:${r.id}`, kind: 'check', tone: 'check', chip: h.nowKind.check, title: r.label, when: r.date, urgent: false }));
  const all = [...lead, ...due, ...todo, ...check];
  const room = n - lead.length;
  // 모집 마감이 n개를 넘어도 한 줄은 내 할 일로 남긴다(모든 학생에게 같은 마감 세 줄만 보이지 않게). 순서는 그대로 마감 → 할 일
  const rows = due.length >= room && todo.length > 0 ? [...lead, ...due.slice(0, room - 1), todo[0]] : all.slice(0, n);
  return { rows, total: all.length, more: Math.max(0, all.length - rows.length) };
}

// 처음이에요 안내(T-2)는 AK-1에서 한 장이 됐다: 단계 표는 features/howto/steps.ts
/** 안내의 세 단계(목표 · 내 상태 · 로드맵 과목)를 이미 마쳤는지. 마친 학생의 홈에는 안내를 띄우지 않는다(D-037) */
export function firstStepsDone(student: Pick<Student, 'completedTerms' | 'records'>, roadmap: Pick<Roadmap, 'terms'> & { goalJobId?: string }): boolean {
  const planned = roadmap.terms.some((t) => t.term > student.completedTerms && t.items.some((i) => i.kind === 'course'));
  return !!roadmap.goalJobId && student.records.length > 0 && planned;
}

/**
 * 졸업 시기가 바뀐 만큼(AE-3): 지난번 본 늦는 학기 수(lateTerms)와 지금을 비교한다. 처음 보거나 같으면 null.
 * 정규 졸업 학기는 그대로이므로 lateTerms의 차이가 곧 당겨지거나 늦어진 학기 수다
 */
export type PlanShift = { kind: 'earlier' | 'later'; terms: number };
export function planShift(prev: number | null | undefined, now: number): PlanShift | null {
  if (prev === null || prev === undefined || prev === now) return null;
  return prev > now ? { kind: 'earlier', terms: prev - now } : { kind: 'later', terms: now - prev };
}
export const planShiftText = (s: PlanShift): string => (s.kind === 'earlier' ? ko.summary.shift.earlier(s.terms) : ko.summary.shift.later(s.terms));

/**
 * 졸업 카드의 작은 길(AE-3): 1-1부터 지금 학기까지 채운 선, 그다음은 졸업 문까지 점선.
 * total = 정규 학기 수 + 늦는 학기 수(마친 학기보다 짧지 않게), done = 마친 학기, now = 지금(다음) 학기(졸업 학기를 넘지 않게)
 */
export interface GradPath {
  total: number;
  done: number;
  now: number;
}
export function gradPath(completedTerms: number, lateTerms: number, regularCount = 8): GradPath {
  const total = Math.max(regularCount + Math.max(0, lateTerms), completedTerms + 1);
  return { total, done: completedTerms, now: Math.min(total, completedTerms + 1) };
}

// ---------- AF-2 휴대폰 전용 배치 ----------

/** 머리 아래 붙는 한 줄(휴대폰, 졸업 카드가 위로 지나간 뒤): 졸업 시기 글자는 졸업 카드와 같은 값(degree) */
export function miniBarOf(when: { degree: string; lateTerms: number }): { text: string; late: string | null } {
  return { text: h.mobile.mini(when.degree), late: when.lateTerms > 0 ? h.mobile.miniLate(when.lateTerms) : null };
}

/** 밀어서 완료할 수 있는 줄: 완료 상태가 있는 이번 학기 체크만(마감 · 계산한 할 일은 밀어도 없어지지 않으므로 밀지 않는다) */
export const swipeable = (row: Pick<NowRow, 'kind'>): boolean => row.kind === 'check';

/** 왼쪽으로 민 거리(px, 음수) → 완료인지. 줄 폭의 35%(최소 72px) 넘게 밀어야 완료 */
export function swipeDone(dx: number, width: number): boolean {
  return dx < 0 && -dx >= Math.max(72, width * 0.35);
}

/**
 * 1학년(마친 학기 2개 미만)의 할 일(AK-2 → AM-3: 홈 맨 위 카드를 없애고 할 일 한 곳으로 합쳤다).
 * 트랙 고르기 줄에 신청까지 남은 날을 붙이고(줄이 없으면 더한다), 선배 로드맵(예시) 줄이 없으면 맨 뒤에 더한다(AL-2). 그 밖의 학생은 그대로.
 * trackSelect: 학사일정의 다음(또는 지금) 트랙선택 신청 기간(lib/calendar nextPeriod). 오늘 날짜는 인자로 받는다. 다음 기간이 없으면 날짜를 지어내지 않는다.
 */
export function freshmanTodos(input: { completedTerms: number; /** 학과 소속(트랙을 고르지 않는다) */ isDept?: boolean; todos: readonly HomeTodo[]; trackSelect: { start: string; end: string; ongoing: boolean } | null; today: string }): HomeTodo[] {
  if (input.completedTerms >= 2) return [...input.todos];
  const t = ko.home.freshman;
  const p = input.trackSelect;
  const when = p ? untilText(p.ongoing ? 0 : dayGap(input.today, p.start), dayGap(input.today, p.end)) : null;
  const line = !p ? t.trackUnknown : p.ongoing ? t.trackOpen(Number(p.end.slice(5, 7)), Number(p.end.slice(8, 10))) : t.trackDays(Number(p.start.slice(5, 7)), Number(p.start.slice(8, 10)));
  const has = input.todos.some((x) => x.id === TRACK_TODO);
  const track: HomeTodo = { id: TRACK_TODO, title: ko.demoTodo.cond, reason: line, to: 'explore', urgent: false, when };
  const todos = input.isDept ? input.todos.filter((x) => x.id !== TRACK_TODO) : has ? input.todos.map((x) => (x.id === TRACK_TODO ? { ...x, when } : x)) : [...input.todos.slice(0, 1), track, ...input.todos.slice(1)];
  return todos.some((x) => x.to === 'shared') ? todos : [...todos, { id: 'alumni', title: t.shared, reason: ko.demoTodo.alumniReason, to: 'shared', urgent: false }];
}
/** 트랙 고르기 할 일의 id(features/demo/data.ts todosFor와 같다) */
const TRACK_TODO = 'cond';
