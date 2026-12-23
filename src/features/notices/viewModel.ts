// 공지 모아 보기: 분류 칩, 마감 임박 순, 내 트랙 관련 먼저, 원문 바로가기, 기준일.
// 계산(마감 해석, 정렬)은 lib/notices, 문장은 content/ko.ts.
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { NOTICE_CATEGORIES, STALE_DAYS, arrangeNotices, recentNotices, type NoticeCategory, type NoticeData, type NoticeView } from '../../lib/notices';
import { ko } from '../../content/ko';

export type NoticeFilter = NoticeCategory | 'all';

export interface NoticeItemViewModel {
  id: string;
  category: NoticeCategory;
  title: string;
  /** 부서(기업기관) · 게시일 */
  meta: string;
  deadlineText: string;
  /** 마감 전이고 7일 안에 마감 */
  soon: boolean;
  closed: boolean;
  /** 마감을 모르고 올라온 지 오래된 공지 */
  stale: boolean;
  related: boolean;
  url: string;
}

export interface NoticesViewModel {
  headline: string;
  chips: { id: NoticeFilter; label: string; count: number }[];
  items: NoticeItemViewModel[];
  /** 오래된 공지 묶음의 머리(없으면 null) */
  staleTitle: string | null;
  staleSub: string;
  /** 접어 둔 오래된 공지를 펴는 단추 글자(다 보이면 null) */
  staleMore: string | null;
  /** 마감 전 공지가 하나도 없을 때 학교 게시판으로 보내는 한 줄(있으면 null) */
  askBoard: string | null;
  empty: string | null;
  relatedLabel: string;
  basis: string;
  sources: { label: string; url: string }[];
}

const SOON_DAYS = 7;
/** 오래된 공지는 처음에 이만큼만 보인다 */
export const STALE_FIRST = 3;

/** 학생의 트랙·학과에서 관련 공지를 찾을 낱말: 단위 이름에서 트랙·학과·전공을 뗀 것과 단위 키워드 */
export function relatedTerms(student: Pick<Student, 'slots' | 'additions'>, cur: Curriculum): string[] {
  const ids = [student.slots.primary, student.slots.secondary, student.slots.minor, ...student.additions.map((a) => a.unit)].filter((x): x is string => !!x);
  const terms = ids.flatMap((id) => {
    const u = cur.units.get(id);
    if (!u || u.kind === 'md') return [];
    return [u.name.replace(/\s*(트랙|학과|전공)$/, ''), ...u.keywords];
  });
  return [...new Set(terms)].filter((t) => t.length >= 2);
}

function deadlineText(v: NoticeView, refYear: number): string {
  const d = v.deadline;
  if (d.kind === 'until-filled') return ko.notices.untilFilled;
  if (d.kind === 'none') return v.state === 'stale' ? ko.notices.staleDeadline : ko.notices.noDeadline;
  const on = ko.notices.deadlineOn(d.date, refYear, d.fromTitle);
  return v.state === 'closed' ? `${on} · ${ko.notices.closed}` : `${on} · ${ko.notices.daysLeft(v.daysLeft!)}`;
}

export function buildNoticesViewModel(
  data: NoticeData,
  opts: { today: string; terms: string[]; filter: NoticeFilter; includeClosed: boolean; isDept: boolean; /** 오래된 공지를 모두 펼쳤나 */ staleAll?: boolean },
): NoticesViewModel {
  const refYear = Number(opts.today.slice(0, 4));
  // 마감 전 개수에는 지난 공지일 수 있는 것(stale)을 세지 않는다
  const open = arrangeNotices(data.notices, { today: opts.today, includeClosed: false }).filter((v) => v.state !== 'stale');
  const count = (c: NoticeFilter) => open.filter((v) => c === 'all' || v.notice.category === c).length;
  const views = arrangeNotices(data.notices, {
    today: opts.today,
    terms: opts.terms,
    categories: opts.filter === 'all' ? undefined : [opts.filter],
    includeClosed: opts.includeClosed,
  });
  const staleCount = views.filter((v) => v.state === 'stale').length;
  let staleShown = 0;
  const shown = views.filter((v) => v.state !== 'stale' || opts.staleAll || staleShown++ < STALE_FIRST);
  const items = shown.map(
    (v): NoticeItemViewModel => ({
      id: v.notice.id,
      category: v.notice.category,
      title: v.notice.title,
      meta: [v.notice.organization ? `${v.notice.department} · ${v.notice.organization}` : v.notice.department, ko.notices.posted(v.notice.postedAt, refYear)].filter(Boolean).join(' · '),
      deadlineText: deadlineText(v, refYear),
      soon: v.state === 'open' && v.daysLeft! < SOON_DAYS,
      closed: v.state === 'closed',
      stale: v.state === 'stale',
      related: v.related,
      url: v.notice.url,
    }),
  );
  return {
    headline: ko.notices.headline(open.length, open.filter((v) => v.state === 'open' && v.daysLeft! < SOON_DAYS).length),
    chips: [
      { id: 'all' as const, label: ko.notices.all, count: count('all') },
      // 학사(계절학기 · K-MOOC · 학점교류)는 모은 공지가 없어도 칩을 둔다(AF-5): 누르면 빈 안내와 학교 공지사항 링크
      ...NOTICE_CATEGORIES.map((c) => ({ id: c, label: ko.notices.categoryLabel[c] ?? c, count: count(c) })).filter((c) => c.id === '학사' || c.count > 0 || data.notices.some((n) => n.category === c.id)),
    ],
    items,
    staleTitle: staleCount > 0 ? ko.notices.staleTitle(staleCount) : null,
    staleSub: ko.notices.staleSub(STALE_DAYS),
    staleMore: !opts.staleAll && staleCount > STALE_FIRST ? ko.notices.staleMore(staleCount - STALE_FIRST) : null,
    askBoard: open.length === 0 ? ko.notices.askBoard : null,
    empty: items.length === 0 ? (opts.filter === '학사' ? ko.notices.emptyAcademic(data.asOf) : ko.notices.empty) : null,
    relatedLabel: ko.notices.related(opts.isDept),
    basis: ko.notices.basis(data.asOf),
    sources: data.sources,
  };
}

/** 이수 현황 위의 한 줄 요약: 최근 7일 새 현장실습·IPP·추천채용 공지 */
export const SUMMARY_CATEGORIES = ['현장실습', 'IPP', '추천채용'] as const satisfies readonly NoticeCategory[];
export function buildNoticeSummary(data: NoticeData, today: string): { count: number; text: string; sub: string; button: string } {
  const count = recentNotices(data.notices, { today, days: 7, categories: SUMMARY_CATEGORIES }).length;
  return { count, text: ko.notices.summary(count), sub: ko.notices.summarySub(data.asOf), button: ko.notices.summaryButton };
}
