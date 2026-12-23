// 자료 신뢰(/sources, M-4) 화면 값: scripts/sources-index.mts가 데이터 파일에서 만든 목록(src/data/sources/sources.json)에
// 오늘 날짜(인자)로 "다시 받을 때가 지났는지"를 붙이고 문장을 만든다.
import { ko } from '../../content/ko';
import raw from '../../data/sources/sources.json';
import haksa from '../../data/calendar/haksa-2026-2027.json';
import { addDays, freshness, FRESH_KINDS, type CalendarEventLike, type FreshKind } from '../../lib/freshness';

export type Refresh = 'days7' | 'term' | 'year' | 'change';
export interface Dataset {
  id: string;
  name: string;
  files: string[];
  count: number;
  unit: string;
  checkedAt: string | null;
  estimate: number;
  unverified: number;
  refresh: Refresh;
  dueAt: string | null;
  links: string[];
  moreLinks: number;
}

export const DATASETS: readonly Dataset[] = raw.datasets as Dataset[];

/** 자료 신뢰 화면 주소 조각(#src-…). 체험 바로가기(#kim 등)와 겹치지 않게 앞에 src-를 붙인다 */
export const datasetAnchor = (id: string): string => `src-${id}`;
export const datasetHref = (id: string): string => `/sources#${datasetAnchor(id)}`;

export interface SourceRow {
  id: string;
  anchor: string;
  name: string;
  count: string;
  checkedAt: string;
  estimate: string | null;
  unverified: string | null;
  refresh: string;
  due: string | null;
  late: boolean;
  links: string[];
  moreLinks: string | null;
  files: string;
  /** 기준일 관리(M-6): 이 자료로 만든 화면 배지 중 기간이 지난 것이 있으면 "새로 받아야 해요" */
  refreshNow: string | null;
}

export interface SourcesView {
  summary: string;
  rows: SourceRow[];
}

const t = ko.trust;

const EVENTS: readonly CalendarEventLike[] = haksa.events;

/** 기준일 배지 종류 → 자료 신뢰의 자료(기준일은 그 자료의 확인일) */
export const FRESH_DATASET: Record<FreshKind, string> = {
  notice: 'notices',
  recruit: 'operated',
  cert: 'certifications',
  timetable: 'timetable',
  syllabus: 'course-style',
  calendar: 'calendar',
};

export interface FreshBadgeView {
  kind: FreshKind;
  /** "공지 기준 11.26" */
  text: string;
  stale: boolean;
  /** 기간이 지났으면 "새로 받아야 해요" */
  staleText: string | null;
  /** 화면 낭독기용 한 문장(언제까지 쓰는지 포함) */
  aria: string;
  href: string;
}

const md = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;

/** 기준일 배지(공지·모집 중 비교과·시간표·수업계획서·학사일정·자격증 일정이 같은 모양으로 쓴다) */
export function buildFreshBadge(kind: FreshKind, today: string, datasets: readonly Dataset[] = DATASETS, events: readonly CalendarEventLike[] = EVENTS): FreshBadgeView {
  const d = datasets.find((x) => x.id === FRESH_DATASET[kind]);
  const basis = kind === 'calendar' ? null : (d?.checkedAt ?? null);
  const f = freshness(kind, basis, today, events);
  const name = ko.fresh.kinds[kind];
  const text = kind === 'calendar' ? ko.fresh.until(name, f.staleFrom ? md(addDays(f.staleFrom, -1)) : null) : ko.fresh.basis(name, basis ? md(basis) : null);
  return {
    kind,
    text,
    stale: f.stale,
    staleText: f.stale ? ko.fresh.stale : null,
    aria: ko.fresh.aria(text, f.staleFrom, f.stale),
    href: datasetHref(FRESH_DATASET[kind]),
  };
}

export function buildSourcesView(today: string, datasets: readonly Dataset[] = DATASETS): SourcesView {
  const staleSets = new Set(FRESH_KINDS.filter((k) => buildFreshBadge(k, today, datasets).stale).map((k) => FRESH_DATASET[k]));
  const rows = datasets.map((d) => {
    const late = (d.dueAt !== null && d.dueAt <= today) || staleSets.has(d.id);
    return {
      id: d.id,
      anchor: datasetAnchor(d.id),
      name: d.name,
      count: t.count(d.count, d.unit),
      checkedAt: t.checkedAt(d.checkedAt),
      estimate: d.estimate > 0 ? t.estimate(d.estimate) : null,
      unverified: d.unverified > 0 ? t.unverified(d.unverified) : null,
      refresh: t.refresh[d.refresh],
      due: d.dueAt ? t.due(d.dueAt, late) : null,
      late,
      links: d.links,
      moreLinks: d.moreLinks > 0 ? t.linksMore(d.moreLinks) : null,
      files: t.files(d.files.length),
      refreshNow: late ? ko.fresh.stale : null,
    };
  });
  return {
    summary: t.summary(datasets.length, datasets.reduce((a, d) => a + d.unverified, 0), rows.filter((r) => r.late).length),
    rows,
  };
}
