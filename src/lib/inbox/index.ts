// 알림함(M-2): 곧 마감(학사일정·자격증 접수·비교과 모집), 상담 할 일 마감, 새 공지, 비교과 모집 시작, 졸업 내비 경고가 새로 생김,
// 학기 사이클 단계 바뀜을 한 목록으로 모은다. 읽음 상태도 여기서 바꾼다.
// 각 기능이 이미 계산한 값(날짜·id)만 받는다. 오늘 날짜는 인자다. 다른 lib를 가져오지 않고, 문장은 만들지 않는다(viewModel이 만든다).
// 브라우저 푸시 알림은 만들지 않는다.

export * from './since';

export type InboxKind = 'calendar-deadline' | 'cert-deadline' | 'recruit-deadline' | 'consult-due' | 'notice-new' | 'recruit-open' | 'nav-warning' | 'cycle-phase';

/** 마감이 있는 알림(곧 마감·상담 할 일)인지 */
export const DEADLINE_KINDS: ReadonlySet<InboxKind> = new Set<InboxKind>(['calendar-deadline', 'cert-deadline', 'recruit-deadline', 'consult-due']);

/** 곧 마감으로 모으는 기간(마감 또는 시작 며칠 전부터). 학사일정 "곧 마감"과 같은 D-7 */
export const INBOX_SOON_DAYS = 7;
/** 학사일정 신청(트랙변경 · 다전공 · 수강신청)은 한 달 전부터 알린다(결정 84): 기간이 짧아 일주일 전에 알면 준비할 수 없다 */
export const INBOX_CALENDAR_DAYS = 30;
/** 새 공지·모집 시작으로 보는 기간(올라온 뒤·시작한 뒤 며칠까지) */
export const INBOX_NEW_DAYS = 7;
/** 한 종류에서 모으는 최대 수(비교과 모집처럼 많은 것이 목록을 덮지 않게) */
export const INBOX_PER_KIND = 5;

export interface DatedRef {
  /** 그 기능 안에서 하나뿐인 id */
  id: string;
  start: string;
  end: string;
}

export interface InboxInput {
  /** 기준 날짜 YYYY-MM-DD */
  today: string;
  /** 학생에게 해당하는 학사일정 신청 기간(안내 일정 제외) */
  calendar: readonly DatedRef[];
  /** 고른 자격증의 접수 기간 */
  certs: readonly DatedRef[];
  /** 신청할 수 있는 비교과 모집(신청 기간) */
  recruits: readonly DatedRef[];
  /** 상담에서 정한 할 일(마감일) */
  consult: readonly { id: string; due: string }[];
  /** 공지(올라온 날) */
  notices: readonly { id: string; postedAt: string }[];
  /** 지금 졸업 내비 경고(놓치면 1년 밀리는 과목, 늦은 과목)와 처음 본 날(firstSeen) */
  navWarnings: readonly { id: string; firstSeen: string }[];
  /** 지금 학기 사이클 시기 */
  phase: { id: string; start: string } | null;
}

export interface InboxItem {
  /** 알림함 안에서 하나뿐인 id(종류|원래 id). 읽음 상태의 열쇠 */
  id: string;
  kind: InboxKind;
  /** 원래 기능의 id */
  ref: string;
  /** 정렬·표시 날짜: 마감이면 마감일, 아니면 생긴 날 */
  date: string;
  /** 마감까지 남은 날(마감 알림만, 오늘 마감이면 0) */
  daysLeft: number | null;
  /** 신청 기간이 아직 시작하지 않았으면 시작까지 남은 날 */
  daysToStart: number | null;
}

/** "YYYY-MM-DD" 두 날짜 사이의 날 수(b - a) */
export function inboxDayDiff(a: string, b: string): number {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

const byDue = (a: InboxItem, b: InboxItem) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
const byNewest = (a: InboxItem, b: InboxItem) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

/**
 * 알림 모으기. 순서: 마감 알림(마감이 가까운 순) → 그 밖의 알림(최근 순).
 * - 곧 마감: 끝 날이 오늘 뒤이고 시작이 INBOX_SOON_DAYS일 안(학사일정은 INBOX_CALENDAR_DAYS일 안)
 * - 상담 할 일: 마감일이 오늘부터 INBOX_SOON_DAYS일 안(지난 것은 "지남"으로 남긴다: daysLeft 음수)
 * - 새 공지·모집 시작: 올라온 날·시작한 날이 오늘 전 INBOX_NEW_DAYS일 안
 * - 졸업 내비 경고: 지금 있는 경고(처음 본 날이 최근인 순 INBOX_PER_KIND개)
 * - 학기 사이클: 지금 시기(시작한 날)
 */
export function collectInbox(input: InboxInput): InboxItem[] {
  const { today } = input;
  const diff = (d: string) => inboxDayDiff(today, d);
  const deadline = (kind: InboxKind, list: readonly DatedRef[], days = INBOX_SOON_DAYS): InboxItem[] =>
    list
      .filter((x) => x.end >= today && diff(x.start) <= days && diff(x.end) >= 0)
      .map((x) => ({ id: `${kind}|${x.id}`, kind, ref: x.id, date: x.end, daysLeft: diff(x.end), daysToStart: x.start > today ? diff(x.start) : null }))
      .sort(byDue)
      .slice(0, INBOX_PER_KIND);
  const fresh = (kind: InboxKind, list: readonly { id: string; date: string }[]): InboxItem[] =>
    list
      .filter((x) => x.date <= today && diff(x.date) >= -INBOX_NEW_DAYS)
      .map((x) => ({ id: `${kind}|${x.id}`, kind, ref: x.id, date: x.date, daysLeft: null, daysToStart: null }))
      .sort(byNewest)
      .slice(0, INBOX_PER_KIND);
  const consult: InboxItem[] = input.consult
    .filter((c) => diff(c.due) <= INBOX_SOON_DAYS)
    .map((c) => ({ id: `consult-due|${c.id}`, kind: 'consult-due' as const, ref: c.id, date: c.due, daysLeft: diff(c.due), daysToStart: null }))
    .sort(byDue);
  const due = [...deadline('calendar-deadline', input.calendar, INBOX_CALENDAR_DAYS), ...deadline('cert-deadline', input.certs), ...deadline('recruit-deadline', input.recruits), ...consult].sort(byDue);
  const recruitOpen = fresh(
    'recruit-open',
    input.recruits.filter((r) => r.end >= today && r.start <= today).map((r) => ({ id: r.id, date: r.start })),
  );
  const info = [
    ...fresh('notice-new', input.notices.map((n) => ({ id: n.id, date: n.postedAt }))),
    ...recruitOpen,
    ...input.navWarnings
      .map((w) => ({ id: `nav-warning|${w.id}`, kind: 'nav-warning' as const, ref: w.id, date: w.firstSeen, daysLeft: null, daysToStart: null }))
      .sort(byNewest)
      .slice(0, INBOX_PER_KIND),
    ...(input.phase ? [{ id: `cycle-phase|${input.phase.id}`, kind: 'cycle-phase' as const, ref: input.phase.id, date: input.phase.start, daysLeft: null, daysToStart: null }] : []),
  ].sort(byNewest);
  return [...due, ...info];
}

/** 안 읽은 알림 수 */
export function unreadCount(items: readonly Pick<InboxItem, 'id'>[], read: readonly string[]): number {
  const set = new Set(read);
  return items.filter((i) => !set.has(i.id)).length;
}

/** 하나 읽음(이미 읽었으면 그대로) */
export function markRead(read: readonly string[], id: string): string[] {
  return read.includes(id) ? [...read] : [...read, id];
}

/** 하나 안 읽음으로 */
export function markUnread(read: readonly string[], id: string): string[] {
  return read.filter((x) => x !== id);
}

/**
 * 모두 읽음: 지금 목록의 알림을 모두 읽음에 넣는다. 목록에서 사라진 알림의 읽음 기록은 지운다(저장소가 끝없이 커지지 않게).
 */
export function markAllRead(items: readonly Pick<InboxItem, 'id'>[], read: readonly string[]): string[] {
  return pruneRead(items, [...read, ...items.map((i) => i.id)]);
}

/** 지금 목록에 없는 읽음 기록을 지운다(순서는 처음 읽은 순, 겹치지 않게) */
export function pruneRead(items: readonly Pick<InboxItem, 'id'>[], read: readonly string[]): string[] {
  const live = new Set(items.map((i) => i.id));
  return [...new Set(read)].filter((id) => live.has(id));
}

/**
 * 졸업 내비 경고를 처음 본 날 기록 갱신: 새 경고는 오늘, 이미 본 경고는 그날 그대로, 사라진 경고는 지운다.
 * 바뀐 것이 없으면 같은 객체를 돌려준다(화면이 저장을 건너뛸 수 있게).
 */
export function trackFirstSeen(prev: Readonly<Record<string, string>>, current: readonly string[], today: string): Readonly<Record<string, string>> {
  const next: Record<string, string> = {};
  for (const id of current) next[id] = prev[id] ?? today;
  const same = Object.keys(next).length === Object.keys(prev).length && Object.entries(next).every(([k, v]) => prev[k] === v);
  return same ? prev : next;
}
