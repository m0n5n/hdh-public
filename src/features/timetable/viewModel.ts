// 시간표 짜 보기(AF-6)의 화면 값: 넣을 과목 카드(순서: 전공필수 → 늦으면 졸업이 밀리는 과목 → 목표 과목), 요약 줄, 겹침 문장, 판 비교, 수강신청 목록.
// 계산은 lib/timetable. 여기서는 로드맵 · 졸업 내비 값을 모아 순서를 정하고 문장을 만든다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { CriticalPath, Roadmap, RoadmapCheck } from '../../lib/roadmap';
import { comparePlans, conflictsWith, fillPlan, TIMETABLE_LOOKUP_URL, periodAt, summarize, timedShare, type Day, type Meeting, type PlanEntry, type TimetableCourse, type TimetableData, type TimetablePlan } from '../../lib/timetable';

const t = ko.timetable;

export type CardBadge = 'required' | 'late' | 'goal' | 'outside';
export interface TimetableCard {
  code: string;
  name: string;
  credits: number;
  badges: CardBadge[];
  /** 분반 시간이 있는 과목 */
  timed: boolean;
  course: TimetableCourse | null;
  /** "시간 정보 없음" 밑줄 또는 "분반 n개" */
  sub: string;
  /** 시간표에 놓은 수업 수 */
  placed: number;
  /** 수강신청 밖(K-MOOC): 시간표에 놓지 않는다 */
  outsideCap: boolean;
  /** 로드맵 밖에서 목록에 더한 과목 */
  extra: boolean;
}

export interface CardsInput {
  roadmap: Pick<Roadmap, 'terms'>;
  term: number;
  cur: Pick<Curriculum, 'catalog'>;
  data: TimetableData;
  path: Pick<CriticalPath, 'nodes' | 'mustNow'> | null;
  goalCodes: readonly string[];
  extra: readonly string[];
  entries: readonly PlanEntry[];
}

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** 수업 한 번 → "화 3교시" / "월 10:30" */
export const whenText = (m: Pick<Meeting, 'day' | 'start'>): string => t.slot(t.days[m.day], periodAt(m.day as Day, m.start), hhmm(m.start));

/** 넣을 과목 카드: 학기의 과목(빠진 것 빼고) + 더한 과목. 전공필수 → 늦으면 졸업 밀림 → 목표 과목 → 나머지, 수강신청 밖은 맨 뒤 */
export function timetableCards(input: CardsInput): TimetableCard[] {
  const items = input.roadmap.terms.find((x) => x.term === input.term)?.items ?? [];
  const byCode = new Map(input.data.courses.map((c) => [c.code, c]));
  const nodes = new Map((input.path?.nodes ?? []).map((n) => [n.code, n]));
  const must = new Set(input.path?.mustNow ?? []);
  const goal = new Set(input.goalCodes);
  const out: TimetableCard[] = [];
  const seen = new Set<string>();
  const card = (code: string, extra: boolean, outside: { name: string; credits: number } | null): TimetableCard => {
    const course = outside ? null : (byCode.get(code) ?? null);
    const node = nodes.get(code);
    const badges: CardBadge[] = [];
    if (outside) badges.push('outside');
    else {
      if (node?.category === '전공필수' || course?.category === '전필') badges.push('required');
      if (node && (node.late || node.slack === 0 || must.has(node.id))) badges.push('late');
      if (goal.has(code)) badges.push('goal');
    }
    const timed = !!course && course.sections.length > 0;
    const entry = input.entries.find((e) => e.code === code);
    return {
      code,
      name: outside?.name ?? input.cur.catalog.get(code)?.name ?? course?.name ?? code,
      credits: outside?.credits ?? input.cur.catalog.get(code)?.credits ?? course?.credits ?? 0,
      badges,
      timed,
      course,
      sub: outside ? t.badge.outside : timed ? t.sections(course!.sections.length) : t.noTimeSub(input.data.term, course?.sectionCount ?? 0),
      placed: entry?.meetings.length ?? 0,
      outsideCap: !!outside,
      extra,
    };
  };
  for (const i of items) {
    if (i.kind === 'course' && i.status !== 'dropped' && !seen.has(i.code)) {
      seen.add(i.code);
      out.push(card(i.code, false, null));
    } else if (i.kind === 'custom' && i.source === 'kmooc' && i.status !== 'dropped') out.push(card(i.id, false, { name: i.name, credits: i.credits }));
  }
  for (const code of input.extra) {
    if (seen.has(code) || !byCode.has(code)) continue;
    seen.add(code);
    out.push(card(code, true, null));
  }
  const rank = (c: TimetableCard) => (c.outsideCap ? 4 : c.badges.includes('required') ? 0 : c.badges.includes('late') ? 1 : c.badges.includes('goal') ? 2 : 3);
  return out.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}

/** 판의 수강신청 밖 과목(K-MOOC)을 학점 칸으로 더한 전체(요약이 따로 센다) */
export function withOutside(entries: readonly PlanEntry[], cards: readonly TimetableCard[]): PlanEntry[] {
  return [...entries.filter((e) => !e.outsideCap), ...cards.filter((c) => c.outsideCap).map((c) => ({ code: c.code, credits: c.credits, sectionId: null, meetings: [], outsideCap: true }))];
}

export interface SummaryView {
  items: { id: string; text: string; warn: boolean }[];
}

/** 요약 줄: 학점/한도(K-MOOC 빼고) · 공강 · 최장 연강 · 1교시 · 저녁 · 안 놓은 과목 · 겹침 */
export function summaryView(entries: readonly PlanEntry[], limit: number): SummaryView {
  const s = summarize(entries, limit);
  const placed = entries.some((e) => e.meetings.length > 0);
  const items: SummaryView['items'] = [
    { id: 'credits', text: t.summary.credits(s.credits, s.limit), warn: s.over > 0 },
    ...(s.over > 0 ? [{ id: 'over', text: t.summary.over(s.over), warn: true }] : []),
    ...(s.outsideCredits > 0 ? [{ id: 'outside', text: t.summary.outside(s.outsideCredits), warn: false }] : []),
    // AL-5: 놓은 수업이 없으면 공강 · 연강 · 1교시 · 저녁을 적지 않는다(빈 시간표의 "공강 월~금"은 답이 아니다)
    ...(placed
      ? [
          { id: 'daysOff', text: t.summary.daysOff(s.daysOff.map((d) => t.days[d]).join(' · ')), warn: false },
          { id: 'longest', text: t.summary.longest(s.longestRun?.count ?? 0, s.longestRun ? t.days[s.longestRun.day] : ''), warn: (s.longestRun?.count ?? 0) >= 4 },
          { id: 'first', text: t.summary.first(s.firstPeriod), warn: false },
          { id: 'evening', text: t.summary.evening(s.evening), warn: false },
        ]
      : []),
    ...(s.unplaced > 0 ? [{ id: 'unplaced', text: t.summary.unplaced(s.unplaced), warn: false }] : []),
    ...(s.conflicts > 0 ? [{ id: 'conflicts', text: t.summary.conflicts(s.conflicts), warn: true }] : []),
  ];
  return { items };
}

/** 처음 열었을 때(모든 판이 비었을 때) 보일 추천 미리보기: 채우기와 같은 계산이고 저장하지 않는다. 놓을 것이 없으면 null */
export function previewView(plans: readonly TimetablePlan[], cards: readonly TimetableCard[], limit: number): { entries: PlanEntry[]; text: string } | null {
  if (plans.some((p) => p.entries.length > 0)) return null;
  const f = fillView([], cards, limit);
  return f.added > 0 ? { entries: f.entries, text: t.preview(f.added, f.entries.reduce((n, e) => n + e.credits, 0)) } : null;
}

/** 추천 시간표로 채우기: 시간 있는 카드만 놓는다. 놓을 것이 없으면 text만 알린다 */
export function fillView(entries: readonly PlanEntry[], cards: readonly TimetableCard[], limit: number): { entries: PlanEntry[]; added: number; text: string } {
  const open = cards.filter((c) => !c.outsideCap && c.placed === 0);
  const timed = open.filter((c) => c.timed && c.course);
  const next = fillPlan(entries, timed.map((c) => ({ code: c.code, credits: c.credits, must: c.badges.includes('required') || c.badges.includes('late'), sections: c.course!.sections })), limit);
  const before = new Set(entries.map((e) => e.code));
  const news = next.filter((e) => !before.has(e.code));
  const left = timed.length - news.length;
  const noTime = open.length - timed.length;
  const text = [
    news.length > 0 ? t.filled(news.length, news.reduce((n, e) => n + e.credits, 0)) : t.fillNone,
    ...(news.length > 0 && left > 0 ? [t.fillLeft(left)] : []),
    ...(noTime > 0 ? [t.fillNoTime(noTime)] : []),
  ].join('. ');
  return { entries: next, added: news.length, text };
}

/** 과목 code가 다른 과목과 겹치면 첫 겹침 문장: "운영체제와 화 3교시가 겹쳐요" */
export function conflictText(entries: readonly PlanEntry[], code: string, nameOf: (code: string) => string): string | null {
  const mine = entries.find((e) => e.code === code);
  if (!mine) return null;
  const c = conflictsWith(entries, code, mine.meetings)[0];
  return c ? t.conflict(nameOf(c.b), whenText({ day: c.day, start: c.start })) : null;
}

/** 판 나란히 보기 표 */
export function compareView(plans: readonly TimetablePlan[], limit: number, nameOf: (code: string) => string) {
  return comparePlans(plans, limit).map((r) => ({
    id: r.id,
    name: t.planName(r.id),
    credits: t.summary.credits(r.summary.credits, r.summary.limit),
    daysOff: !plans.find((p) => p.id === r.id)!.entries.some((e) => e.meetings.length > 0) ? t.none : r.summary.daysOff.length > 0 ? r.summary.daysOff.map((d) => t.days[d]).join(' · ') : t.none,
    longest: r.summary.longestRun ? `${t.days[r.summary.longestRun.day]} ${r.summary.longestRun.count}개` : t.none,
    first: `${r.summary.firstPeriod}번`,
    evening: `${r.summary.evening}번`,
    conflicts: `${r.summary.conflicts}곳`,
    only: r.only.length > 0 ? r.only.map(nameOf).join(', ') : t.none,
    empty: plans.find((p) => p.id === r.id)!.entries.length === 0,
  }));
}

/** 수강신청 목록(코드 · 분반, 수강신청 밖 과목은 뺀다) */
export function registrationLines(entries: readonly PlanEntry[], nameOf: (code: string) => string): string[] {
  return entries.filter((e) => !e.outsideCap).map((e) => t.listLine(e.code, nameOf(e.code), e.sectionId, e.credits));
}

/** 머리 기준 줄 */
export function basisView(data: TimetableData, target: string) {
  return {
    line: t.basis(data.term, data.collected),
    detail: t.basisDetail(target, Math.round(timedShare(data.courses) * 100)),
    share: Math.round(timedShare(data.courses) * 100),
    link: { label: t.basisLink, href: TIMETABLE_LOOKUP_URL },
  };
}

/** 학기 한도(로드맵 점검의 학기 수강 한도 18 · 21) */
export const limitOf = (check: Pick<RoadmapCheck, 'terms'>, term: number, fallback = 18): number => check.terms.find((x) => x.term === term)?.creditCap ?? fallback;
