// 학교 공지(현장실습·IPP·추천채용·교환학생·해외연수) 읽기, 마감 계산, 정렬.
// 오늘 날짜는 인자로 받는다(이 모듈 안에서 날짜를 읽지 않는다). 문장은 features/notices/viewModel이 만든다.
import { z } from 'zod';
import noticesJson from '../../data/notices/notices.json';

export const NOTICE_CATEGORIES = ['현장실습', 'IPP', '추천채용', '교환학생', '해외연수', '학사', '기타'] as const;
/** 학사 공지 낱말(계절학기 · K-MOOC · 학점교류, AF-5). scripts/notices/import-csv.mts의 ACADEMIC_KEYWORDS와 같다 */
export const ACADEMIC_KEYWORDS = ['계절학기', 'K-MOOC', 'KMOOC', '학점교류'] as const;

/** 계절학기 카드 아래 최근 학사 공지(제목에 낱말이 든 것, 게시일 늦은 순). 제목 · 날짜 · 링크만 쓴다 */
export function academicNotices<N extends Pick<Notice, 'title' | 'postedAt' | 'category' | 'id'>>(notices: readonly N[], limit = 3): N[] {
  return notices
    .filter((n) => n.category === '학사' || ACADEMIC_KEYWORDS.some((k) => n.title.toUpperCase().includes(k)))
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt) || a.id.localeCompare(b.id))
    .slice(0, limit);
}
export type NoticeCategory = (typeof NOTICE_CATEGORIES)[number];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const NoticeSchema = z.object({
  id: z.string(),
  category: z.enum(NOTICE_CATEGORIES),
  detail: z.string(),
  title: z.string().min(1),
  department: z.string(),
  organization: z.string().nullable(),
  postedAt: z.string().regex(DATE),
  deadline: z.string().regex(DATE).nullable(),
  deadlineInTitle: z.string().nullable(),
  url: z.string().url(),
  board: z.string(),
  checkedAt: z.string().regex(DATE),
});
export type Notice = z.infer<typeof NoticeSchema>;
export const NoticesSchema = z.object({
  asOf: z.string().regex(DATE),
  sources: z.array(z.object({ label: z.string(), url: z.string().url() })),
  notices: z.array(NoticeSchema),
});
export type NoticeData = z.infer<typeof NoticesSchema>;

export function loadNotices(raw: unknown = noticesJson): NoticeData {
  return NoticesSchema.parse(raw);
}

/** 마감: 날짜(게시판 마감일 또는 제목의 월/일), 채용 시 마감, 알 수 없음 */
export type Deadline = { kind: 'date'; date: string; fromTitle: boolean } | { kind: 'until-filled' } | { kind: 'none' };

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 마감일이 있으면 그 날짜. 없으면 제목의 마감(월/일)을 게시일의 연도로 보고, 게시월보다 앞선 달이면 다음 해로 본다
 * (예: 2026-12-20 게시, "~1/9" → 2027-01-09). "채용시"는 채용 시 마감.
 */
export function deadlineOf(n: Pick<Notice, 'postedAt' | 'deadline' | 'deadlineInTitle'>): Deadline {
  if (n.deadline) return { kind: 'date', date: n.deadline, fromTitle: false };
  const t = n.deadlineInTitle?.trim() ?? '';
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec(t);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    const [py, pm] = n.postedAt.split('-').map(Number);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return { kind: 'date', date: `${month < pm ? py + 1 : py}-${pad(month)}-${pad(day)}`, fromTitle: true };
  }
  if (/채용\s*시/.test(t)) return { kind: 'until-filled' };
  return { kind: 'none' };
}

/** 두 날짜(YYYY-MM-DD) 사이의 날 수(b - a) */
export function daysBetween(a: string, b: string): number {
  const ms = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

/** 마감을 모르는 공지를 "지난 공지일 수 있음"으로 보는 날 수(HDH가 정한 값, 학교 기준 아님) */
export const STALE_DAYS = 45;

/** open 마감 전 · unknown 마감을 모르는 최근 공지 · stale 마감을 모르고 올라온 지 오래된 공지 · closed 마감 지남 */
export type NoticeState = 'open' | 'closed' | 'unknown' | 'stale';
export interface NoticeView {
  notice: Notice;
  deadline: Deadline;
  state: NoticeState;
  /** 마감까지 남은 날(오늘 마감이면 0). 날짜를 모르면 null */
  daysLeft: number | null;
  /** 내 트랙·학과와 관련 있는 공지(제목·기업기관·부서에 낱말이 들어 있음) */
  related: boolean;
}

/** 낱말(트랙 이름의 핵심, 키워드)이 제목·기업기관·부서에 들어 있으면 관련 공지 */
export function isRelated(n: Notice, terms: string[]): boolean {
  const text = `${n.title} ${n.organization ?? ''} ${n.department}`.normalize('NFC').replace(/[\sㆍ·]/g, '');
  return terms.some((t) => t.length >= 2 && text.includes(t.normalize('NFC').replace(/[\sㆍ·]/g, '')));
}

export function viewNotice(n: Notice, today: string, terms: string[] = []): NoticeView {
  const deadline = deadlineOf(n);
  const daysLeft = deadline.kind === 'date' ? daysBetween(today, deadline.date) : null;
  const state: NoticeState = daysLeft === null ? (daysBetween(n.postedAt, today) > STALE_DAYS ? 'stale' : 'unknown') : daysLeft >= 0 ? 'open' : 'closed';
  return { notice: n, deadline, state, daysLeft, related: isRelated(n, terms) };
}

/**
 * 공지 늘어놓기: 지금 볼 공지 → 지난 공지일 수 있는 것(stale) → 마감 지남. 묶음마다 내 트랙 관련 먼저,
 * 그 안에서 마감 임박 순(마감 전 → 날짜 모름(최근 게시 순)). 관련 공지라도 오래됐거나 마감이 지났으면 위로 올리지 않는다.
 * categories를 주면 그 분류만, includeClosed가 false면 마감 지난 공지를 뺀다.
 */
export function arrangeNotices(
  notices: Notice[],
  opts: { today: string; terms?: string[]; categories?: readonly NoticeCategory[]; includeClosed?: boolean },
): NoticeView[] {
  const rank: Record<NoticeState, number> = { open: 0, unknown: 1, stale: 2, closed: 3 };
  const group = (s: NoticeState) => (s === 'open' || s === 'unknown' ? 0 : rank[s]);
  return notices
    .filter((n) => !opts.categories || opts.categories.includes(n.category))
    .map((n) => viewNotice(n, opts.today, opts.terms))
    .filter((v) => opts.includeClosed !== false || v.state !== 'closed')
    .sort((a, b) => {
      if (group(a.state) !== group(b.state)) return group(a.state) - group(b.state);
      if (a.related !== b.related) return a.related ? -1 : 1;
      if (a.state !== b.state) return rank[a.state] - rank[b.state];
      if (a.state === 'open') return a.daysLeft! - b.daysLeft! || b.notice.postedAt.localeCompare(a.notice.postedAt);
      if (a.state === 'closed') return b.daysLeft! - a.daysLeft! || b.notice.postedAt.localeCompare(a.notice.postedAt);
      return b.notice.postedAt.localeCompare(a.notice.postedAt);
    });
}

/** 최근 days일(오늘 포함) 안에 올라왔고 마감이 지나지 않은 공지 */
export function recentNotices(notices: Notice[], opts: { today: string; days: number; categories: readonly NoticeCategory[] }): Notice[] {
  return notices.filter((n) => {
    if (!opts.categories.includes(n.category)) return false;
    const age = daysBetween(n.postedAt, opts.today);
    return age >= 0 && age < opts.days && viewNotice(n, opts.today).state !== 'closed';
  });
}
