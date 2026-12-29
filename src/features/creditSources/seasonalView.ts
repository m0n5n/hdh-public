// 계절학기 한눈에(AF-5) 화면 값: 지금 시기, 알아 둘 것, 신청, 링크, 최근 공지 3건(제목 · 날짜 · 링크만), 졸업을 얼마나 당기는지.
// 시기는 lib/calendar/seasonal(오늘은 인자), 당김은 lib/roadmap/seasonal(seasonalPullForward)이 센 값. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import type { Calendar } from '../../lib/calendar';
import { seasonalNow, seasonalRules, seasonalWishTime, type SeasonalRules } from '../../lib/calendar/seasonal';
import { academicNotices, type NoticeData } from '../../lib/notices';
import { SEASONAL_ELIGIBLE_TERMS, nextCustomId, type PlanItem, type Roadmap, type SeasonalPull, type SeasonalWish } from '../../lib/roadmap';

const t = ko.seasonal;

export interface SeasonalCardView {
  title: string;
  /** 맨 위 한 줄: "겨울 계절학기 수강신청 시기 · 학사공지 확인(2026-12-21 개강)" */
  now: string;
  /** 수강신청 · 수업 중이면 강조 */
  live: boolean;
  /** 졸업 당김 한 줄(없으면 null) */
  pull: string | null;
  points: string[];
  apply: string;
  links: { id: 'source' | 'notices' | 'calendar'; label: string; href: string }[];
  notices: { id: string; date: string; title: string; url: string }[];
  noticesEmpty: string | null;
  basis: string;
}

export function buildSeasonalCard(input: {
  calendar: Calendar;
  today: string;
  notices: NoticeData;
  pull: SeasonalPull | null;
  /** 당김 학기의 학위수여 연월 문장(예: "2028년 2월") */
  degree?: string;
  /** 앞으로 다닐 학기가 모두 8학기를 넘겼는지(계절학기 불가) */
  overLimit?: boolean;
  rules?: SeasonalRules;
}): SeasonalCardView {
  const rules = input.rules ?? seasonalRules();
  const now = seasonalNow(input.calendar, input.today, rules);
  const season = t.season[now.season];
  // 날짜는 "12월 21일"(해가 바뀌면 "2027년 1월 12일")
  const day = (iso: string | null) => {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return `${y === Number(input.today.slice(0, 4)) ? '' : `${y}년 `}${m}월 ${d}일`;
  };
  const nowText = now.kind === 'class' ? t.now.class(season, day(now.end)!) : now.kind === 'register' ? t.now.register(season, day(now.start)) : t.now.next(season, day(now.start), now.announceMonth);
  const recent = academicNotices(input.notices.notices, 3);
  return {
    title: t.title,
    now: nowText,
    live: now.kind !== 'next',
    pull: seasonalPullText(input.pull, input.degree, input.overLimit),
    points: rules.points,
    apply: rules.apply,
    links: [
      { id: 'source', label: t.links.source, href: rules.url },
      { id: 'notices', label: t.links.notices, href: rules.noticesUrl },
      { id: 'calendar', label: t.links.calendar, href: '/todo?tab=calendar' },
    ],
    notices: recent.map((n) => ({ id: n.id, date: n.postedAt, title: n.title, url: n.url })),
    noticesEmpty: recent.length === 0 ? t.noticesEmpty(input.notices.asOf) : null,
    basis: t.basis(rules.updated),
  };
}

/** 희망강좌조사에 적을 과목(D-060): 급한 것부터 셋까지. 없으면 null */
export function seasonalWishView(wishes: readonly SeasonalWish[], nameOf: (code: string) => string, today: string): { title: string; why: string; courses: string[]; more: string | null; when: string } | null {
  if (wishes.length === 0) return null;
  const w = t.wish;
  const time = seasonalWishTime(today);
  return {
    title: w.title,
    why: w.why,
    courses: wishes.slice(0, 3).map((x) => w.course(nameOf(x.code), x.semester, x.urgent)),
    more: wishes.length > 3 ? w.more(wishes.length - 3) : null,
    when: time.open ? w.now : w.next(time.nextMonth),
  };
}

/** 졸업 카드 "다른 방법" 한 줄: "계절학기 6학점이면 졸업이 1학기 당겨져요(2028년 2월)" */
export function seasonalPullText(pull: SeasonalPull | null, degree?: string, overLimit = false): string {
  if (overLimit) return t.pullOver(SEASONAL_ELIGIBLE_TERMS);
  return pull && degree ? t.pull(pull.credits, pull.terms, degree) : t.noPull;
}

/** 로드맵 학기 뒤 계절학기 칸(AF-5): 지금 넣은 학점 / 한도, 더 넣을 수 있는지, 8학기를 넘겼는지 */
export function seasonalSlotView(input: { term: number; season: 'summer' | 'winter'; credits: number; cap: number }): { text: string; add: string | null; blocked: string | null } {
  const season = t.season[input.season];
  if (input.term > SEASONAL_ELIGIBLE_TERMS) return { text: t.slot(season, input.credits, input.cap), add: null, blocked: t.pullOver(SEASONAL_ELIGIBLE_TERMS) };
  const room = input.cap - input.credits;
  return { text: t.slot(season, input.credits, input.cap), add: room > 0 ? t.slotAdd(season) : null, blocked: room > 0 ? null : t.slotFull(input.cap) };
}

/** 계절학기 칸 하나(과목 미정 3학점, 일반선택으로 센다. 한도 6학점에 남은 만큼) */
export function seasonalSlotItem(roadmap: Pick<Roadmap, 'terms'>, term: number, season: 'summer' | 'winter', room: number): Extract<PlanItem, { kind: 'custom' }> {
  return {
    kind: 'custom',
    id: nextCustomId(roadmap, 'seasonal', term),
    name: t.slotName,
    credits: Math.max(1, Math.min(3, room)),
    source: 'regular',
    recognition: 'free',
    majorApproved: false,
    slot: 'primary',
    season,
    status: 'planned',
  };
}
