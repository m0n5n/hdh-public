// 한 장 지도(RM-1) 화면 값: 1-1부터 마지막 학기, 졸업, 졸업 후 5년, 목표까지 가로로 이어지는 길과 줄 4개(교과 / 비교과·자격증 / 학사제도 / 교외활동·취업 준비).
// 계산은 하지 않는다: 학점·포인트·경고는 로드맵 점검(checkRoadmap), 놓치면 밀리는 과목은 졸업 내비(criticalPath), 신청 기간은 학사일정 알림(alertsFor),
// 목표와 이어진 항목은 진로 목표 패키지(lib/career goalItemOf) 결과를 그대로 받아 칸에 나눠 담고 문장만 만든다.
import { kmoocItemView } from '../creditSources/kmoocView';
import { ko, termCreditsText } from '../../content/ko';
import type { CareerPackage } from '../../lib/career';
import { goalItemOf } from '../../lib/career';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Area, Student } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine/graduation';
import { ADVISORY_PROBLEMS, calendarLabel, calendarOf, checkRoadmap, hasPendingKmooc, isExtraTerm, semestersBetween, withCombination, type CriticalPath, type PlanItem, type Roadmap, type RoadmapCheck } from '../../lib/roadmap';
import { areaName, courseLabel, courseName, unitName } from '../names';
import type { Destination } from '../demo/screens';
import type { CreditKindKey, ItemPlace } from './checkPanel';

const m = ko.roadmapMap;

export const LANES = ['course', 'activity', 'program', 'external'] as const;
export type LaneId = (typeof LANES)[number];
export type CellState = 'done' | 'enrolled' | 'planned' | 'empty';

export interface MapChip {
  key: string;
  name: string;
  /** 교과: 이수구분 점 색 열쇠(palette creditDotClass). 그 밖의 줄은 null */
  dot: CreditKindKey | null;
  /** 목표와 이어진 항목(목표 데이터에 있는 과목·자격증·활동일 때만) */
  goal: boolean;
  state: CellState;
  /** 학사일정의 신청 기간처럼 학생이 넣은 항목이 아닌 안내 칩 */
  notice: boolean;
  /** 칩 시트에 보일 한 줄(K-MOOC: "자율교양 · 예상 1학점 · 심의 전 · P/F · 수강신청 학점 미포함", AF-5) */
  sub?: string;
}

export interface MapCell {
  lane: LaneId;
  state: CellState;
  /** 칸 머리의 숫자(교과: 학점 합, 비교과: 포인트 합). 없으면 null */
  summary: string | null;
  /** 칸에 보일 대표 항목(교과 3개, 그 밖 2개까지) */
  chips: MapChip[];
  /** 칸에 다 못 보인 항목 수 */
  more: number;
  /** 모든 항목 수(안내 칩 제외) */
  count: number;
  /** 모든 항목 이름(표로 보기·화면 낭독기) */
  names: string[];
  /** 비어 있고 지금 학기 이후라 "+"로 바로 넣을 수 있는지 */
  canAdd: boolean;
  /** 화면 낭독기용 칸 이름("3학년 1학기 교과 · 계획"). 보이는 글자 앞에 읽힌다 */
  label: string;
  /** 누를 수 없는 빈 칸(지난 학기)의 전체 이름 */
  aria: string;
  addAria: string;
}

export type MapFix =
  | { kind: 'add'; term: number; code: string; area: Area; label: string; toast: string }
  | { kind: 'open'; term: number; label: string }
  | { kind: 'go'; to: Destination; label: string };

export interface MapWarning {
  kind: 'over-cap' | 'one-year' | 'late' | 'deadline' | 'problems';
  text: string;
  fix: MapFix;
}

export interface MapTerm {
  term: number;
  /** "3-1", 추가 학기는 "추가" */
  short: string;
  /** "3학년 1학기" */
  title: string;
  /** "2027-1" */
  calendar: string;
  /** 1~4, 추가 학기는 5 */
  year: number;
  past: boolean;
  now: boolean;
  extra: boolean;
  /** 이 학기 앞에서 쉰 학기 수(휴학). 길 위에 쉼표로 그린다 */
  leaveBefore: number;
  leaveText: string | null;
  cells: Record<LaneId, MapCell>;
  /** 길 위 경고는 한 학기에 하나만 */
  warning: MapWarning | null;
  aria: string;
}

export interface RoadmapMapView {
  terms: MapTerm[];
  /** 휴대폰: 학년 단위 카드 */
  years: { key: string; label: string; terms: number[] }[];
  /** 졸업 후 1~5년(비어 있으면 빈 글자) */
  after: { year: number; label: string; text: string }[];
  afterFilled: number;
  /** 목표 이름. 없으면 null */
  goal: string | null;
  /** 지금 학기 순번 */
  current: number;
}

export interface MapNotice {
  /** 그 일정이 해당하는 학기 순번 */
  term: number;
  title: string;
  period: string;
  /** 곧 마감(시작 며칠 전부터 끝 날까지) */
  soon: boolean;
  /** 신청 마감이 있는 일정인지(안내만 하는 일정은 경고로 올리지 않는다) */
  deadline: boolean;
}

export interface MapInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  check: RoadmapCheck;
  /** 과목이 세어지는 자리(checkPanel itemPlaces): "학기:순번" → 자리 */
  places: Record<string, ItemPlace>;
  path: CriticalPath | null;
  /** 목표 이름과 목표 패키지(대응표에 있는 직무일 때만) */
  goal: { name: string | null; pkg: Pick<CareerPackage, 'courses' | 'certs' | 'programs'> | null };
  /** 자격증 이름들(자격증 자료). 교외활동 가운데 이 이름이 든 항목은 "비교과·자격증" 줄에 둔다 */
  certNames: readonly string[];
  /** 이 학생에게 해당하는 학사일정 신청 기간(오늘 뒤에 끝나는 것) */
  notices?: readonly MapNotice[];
  /** 넣을 수 있는 가장 이른 학기(lib/roadmap earliestTermFor). 놓치면 밀리는 과목의 "넣기"에 쓴다 */
  placeOf?: (code: string) => number | null;
}

const CHIP_LIMIT: Record<LaneId, number> = { course: 3, activity: 2, program: 2, external: 2 };
/** 교과 칸의 대표 과목 고르는 순서: 전공필수 → 전공기초 → 전공선택 → 교양필수 → 그 밖 */
const DOT_ORDER: Record<string, number> = { 'major-required': 0, 'major-basic': 1, 'major-elective': 2, 'liberal-required': 3, 'liberal-elective': 4, liberal: 5, source: 6, free: 7 };
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const live = (i: PlanItem) => i.kind === 'credits' || i.status !== 'dropped';

/** 항목이 들어가는 줄. 교외활동 가운데 자격증 이름이 든 것은 비교과·자격증 줄 */
export function laneOf(item: PlanItem, certNames: readonly string[]): LaneId {
  if (item.kind === 'course' || item.kind === 'credits' || item.kind === 'custom') return 'course';
  if (item.kind === 'activity') return 'activity';
  if (item.kind === 'program' || item.kind === 'overseas') return 'program';
  const n = norm(item.name);
  return certNames.some((c) => n.includes(norm(c))) ? 'activity' : 'external';
}

/** 학기 짧은 이름: "3-1", 9학기부터는 "추가" */
export const shortTerm = (term: number): string => (isExtraTerm(term) ? m.extra : `${Math.ceil(term / 2)}-${term % 2 === 1 ? 1 : 2}`);

function itemName(item: PlanItem, cur: Curriculum, roadmap: Roadmap): string {
  if (item.kind === 'course') return courseLabel(cur, item.code);
  if (item.kind === 'credits') return `${item.label ?? areaName(cur, roadmap, item.area)} ${m.credits(item.credits)}`;
  return item.name;
}

export function buildRoadmapMap(input: MapInput): RoadmapMapView {
  const { student, roadmap, cur, check, places, path, goal } = input;
  const s = withCombination(student, roadmap);
  const current = student.completedTerms + 1;
  const last = Math.max(8, ...roadmap.terms.map((t) => t.term));
  const passed = new Set(student.records.map((r) => r.code));
  const notices = input.notices ?? [];

  // 바꾸려는 계획(plannedChange)의 신청 학기: 달력 학기가 같은 학기 순번
  const change = student.plannedChange;
  let changeTerm: number | null = null;
  if (change) for (let t = current; t <= last; t++) if (calendarLabel(calendarOf(s, t)) === change.applyTerm) changeTerm = t;

  // 놓치면 밀리는 과목: 한 학기에만 열려 여유가 없는데 로드맵에 없는 과목은 가장 늦은 학기에, 늦게 넣은 과목은 넣은 학기에
  const oneYear = new Map<number, MapWarning>();
  const late = new Map<number, MapWarning>();
  for (const n of path?.nodes ?? []) {
    const name = courseName(cur, n.code);
    if (n.late && n.planned !== null && n.delayTerms > 0) {
      if (!late.has(n.planned)) late.set(n.planned, { kind: 'late', text: m.warn.late(name, n.delayTerms), fix: { kind: 'open', term: n.planned, label: m.warn.fixOpen } });
    } else if (n.oneYear && n.planned === null && n.latest !== null) {
      const at = Math.max(current, n.latest);
      if (at > last || oneYear.has(at)) continue;
      const to = input.placeOf?.(n.code) ?? null;
      oneYear.set(at, {
        kind: 'one-year',
        text: m.warn.oneYear(name),
        fix: to !== null ? { kind: 'add', term: to, code: n.code, area: n.area, label: m.warn.fixAdd(termLabel(to)), toast: m.warn.added(name, termLabel(to)) } : { kind: 'open', term: at, label: m.warn.fixOpen },
      });
    }
  }

  const terms: MapTerm[] = [];
  for (let term = 1; term <= last; term++) {
    const plan = roadmap.terms.find((t) => t.term === term);
    const sum = check.terms.find((t) => t.term === term);
    const past = term < current;
    const now = term === current;
    const title = termLabel(term);
    const buckets: Record<LaneId, { item: PlanItem; index: number }[]> = { course: [], activity: [], program: [], external: [] };
    (plan?.items ?? []).forEach((item, index) => {
      if (live(item)) buckets[laneOf(item, input.certNames)].push({ item, index });
    });

    const chipOf = (item: PlanItem, index: number): MapChip => {
      const place = places[`${term}:${index}`];
      const state: CellState = past ? 'done' : item.kind === 'credits' ? 'planned' : item.status === 'done' ? 'done' : item.status === 'enrolled' ? 'enrolled' : 'planned';
      return {
        key: `${term}:${index}`,
        name: itemName(item, cur, roadmap),
        dot: place?.key ?? (item.kind === 'course' || item.kind === 'credits' || item.kind === 'custom' ? 'free' : null),
        goal: !!goal.pkg && goalItemOf(item, goal.pkg) !== null,
        state,
        notice: false,
        ...(item.kind === 'custom' && item.source === 'kmooc' && !item.season ? { sub: kmoocItemView(item).sub } : {}),
      };
    };
    const cellOf = (lane: LaneId): MapCell => {
      let chips = buckets[lane].map(({ item, index }) => chipOf(item, index));
      const count = chips.length;
      if (lane === 'course') chips = [...chips].sort((a, b) => Number(b.goal) - Number(a.goal) || (DOT_ORDER[a.dot ?? 'free'] ?? 9) - (DOT_ORDER[b.dot ?? 'free'] ?? 9));
      else chips = [...chips].sort((a, b) => Number(b.goal) - Number(a.goal));
      // 학사제도 줄: 내가그린학기 설계, 바꾸려는 계획의 신청 학기, 이 학생에게 해당하는 학사일정 신청 기간
      if (lane === 'program') {
        if (plan?.mySemester && sum?.mySemester) chips.push({ key: `${term}:my-semester`, name: ko.sources.name['my-semester'] ?? sum.mySemester, dot: null, goal: false, state: past ? 'done' : 'planned', notice: false });
        if (change && changeTerm === term) chips.push({ key: `${term}:planned-change`, name: m.plannedChange(unitName(cur, change.to)), dot: null, goal: false, state: 'planned', notice: true });
        for (const n of notices) if (n.term === term) chips.push({ key: `${term}:notice:${n.title}`, name: `${n.title} ${n.period}`, dot: null, goal: false, state: 'planned', notice: true });
      }
      const own = chips.filter((c) => !c.notice);
      const state: CellState = past ? (own.length > 0 ? 'done' : 'empty') : own.length === 0 ? (chips.length > 0 ? 'planned' : 'empty') : own.every((c) => c.state === 'done') ? 'done' : own.some((c) => c.state === 'enrolled') ? 'enrolled' : 'planned';
      let summary: string | null = null;
      if (lane === 'course' && count > 0) {
        // AL-1: 수강신청 학점과 K-MOOC를 합쳐 적지 않는다(한 장 지도 22 · 졸업요건 21로 달라 보이던 것)
        const credits = past
          ? buckets.course.reduce((a, { item }) => a + (item.kind === 'course' ? (passed.has(item.code) ? (cur.catalog.get(item.code)?.credits ?? 0) : 0) : 0), 0)
          : sum
            ? sum.credits
            : 0;
        summary = termCreditsText(credits, past ? 0 : (sum?.outsideCapCredits ?? 0), hasPendingKmooc(plan?.items ?? []));
      }
      if (lane === 'activity') {
        const points = buckets.activity.reduce((a, { item }) => a + (item.kind === 'activity' ? item.points : 0), 0);
        if (points > 0) summary = m.points(points);
      }
      const limit = CHIP_LIMIT[lane];
      return {
        lane,
        state,
        summary,
        chips: chips.slice(0, limit),
        more: Math.max(0, chips.length - limit),
        count,
        names: chips.map((c) => c.name),
        canAdd: !past && chips.length === 0,
        label: `${title} ${m.lanes[lane]} · ${m.state[state]}`,
        aria: m.cellAria(title, m.lanes[lane], m.state[state], [summary, ...chips.map((c) => c.name)].filter(Boolean).join(', ')),
        addAria: m.addAria(title, m.lanes[lane]),
      };
    };

    // 길 위 경고는 하나만: 학점 초과 → 놓치면 1년 밀리는 과목 → 늦게 넣은 필수 → 신청 마감 → 그 밖에 고칠 곳
    let warning: MapWarning | null = null;
    if (!past) {
      const over = sum?.problems.find((p) => p.kind === 'over-credit-cap');
      const soon = notices.find((n) => n.term === term && n.soon && n.deadline);
      const blocking = (sum?.problems ?? []).filter((p) => !ADVISORY_PROBLEMS.has(p.kind)).length;
      if (over && over.kind === 'over-credit-cap') warning = { kind: 'over-cap', text: m.warn.overCap(over.credits, over.cap), fix: { kind: 'open', term, label: m.warn.fixOpen } };
      else if (oneYear.has(term)) warning = oneYear.get(term)!;
      else if (late.has(term)) warning = late.get(term)!;
      else if (soon) warning = { kind: 'deadline', text: m.warn.deadline(soon.title, soon.period), fix: { kind: 'go', to: 'calendar', label: m.warn.fixCalendar } };
      else if (blocking > 0) warning = { kind: 'problems', text: m.warn.problems(blocking), fix: { kind: 'open', term, label: m.warn.fixOpen } };
    }

    const cal = calendarOf(s, term);
    const gap = term > 1 ? Math.max(0, semestersBetween(calendarOf(s, term - 1), cal) - 1) : 0;
    terms.push({
      term,
      short: shortTerm(term),
      title,
      calendar: calendarLabel(cal),
      year: Math.min(5, Math.ceil(term / 2)),
      past,
      now,
      extra: isExtraTerm(term),
      leaveBefore: gap,
      leaveText: gap > 0 ? m.leave(gap) : null,
      cells: { course: cellOf('course'), activity: cellOf('activity'), program: cellOf('program'), external: cellOf('external') },
      warning,
      aria: m.termAria(title),
    });
  }

  const years: RoadmapMapView['years'] = [];
  for (const t of terms) {
    const key = t.extra ? 'extra' : `y${t.year}`;
    const found = years.find((y) => y.key === key);
    if (found) found.terms.push(t.term);
    else years.push({ key, label: t.extra ? m.extraCard : m.yearCard(t.year), terms: [t.term] });
  }
  // AK-2: 지도에도 적은 해와 첫 빈 해 하나만(빈 칸을 다섯 개 늘어놓지 않는다)
  const after = afterRows(roadmap.afterGraduation, 0).rows.map(({ year, text }) => ({ year, label: m.afterYear(year), text }));
  return { terms, years, after, afterFilled: after.filter((a) => a.text.trim()).length, goal: goal.name, current };
}

// ---------- 나란히 보기 · 한 장 내보내기(RM-3) ----------

/**
 * 다른 화면(선배 로드맵 나란히 보기, 내 로드맵 여러 개, 포트폴리오·상담 카드의 한 장)이 쓰는 지도 값: 로드맵 점검만 돌리고 나머지(자리 색, 졸업 내비 경고, 신청 기간)는 비운다.
 * 칸의 학점·포인트·항목은 로드맵 화면의 지도와 같은 함수(buildRoadmapMap)가 만든다
 */
export function simpleMap(student: Student, roadmap: Roadmap, cur: Curriculum, certNames: readonly string[], goalName: string | null = null, check: RoadmapCheck = checkRoadmap(student, roadmap, cur)): RoadmapMapView {
  return buildRoadmapMap({ student, roadmap, cur, check, places: {}, path: null, goal: { name: goalName, pkg: null }, certNames });
}

/** 칸 이름표: "학기:줄" */
export const cellKey = (term: number, lane: LaneId): string => `${term}:${lane}`;

/**
 * 두 지도에서 내용이 다른 칸(항목 이름이 다르면 다른 칸). 한쪽에만 있는 학기의 비어 있지 않은 칸도 다르다.
 * fromTerm: 이 학기부터만 견준다(선배 로드맵을 가져온 안에는 지난 학기 기록이 없어, 지금 학기부터 견준다)
 */
export function mapDiff(a: RoadmapMapView, b: RoadmapMapView, fromTerm = 1): Set<string> {
  const out = new Set<string>();
  const names = (v: RoadmapMapView, term: number, lane: LaneId) => [...(v.terms.find((t) => t.term === term)?.cells[lane].names ?? [])].sort().join('|');
  const last = Math.max(a.terms.length, b.terms.length);
  for (let term = fromTerm; term <= last; term++) for (const lane of LANES) if (names(a, term, lane) !== names(b, term, lane)) out.add(cellKey(term, lane));
  return out;
}

/** 로드맵의 한 칸(학기 × 줄)에 든 항목(접은 것 제외) */
export function cellItems(roadmap: Pick<Roadmap, 'terms'>, term: number, lane: LaneId, certNames: readonly string[]): PlanItem[] {
  return (roadmap.terms.find((t) => t.term === term)?.items ?? []).filter((i) => live(i) && laneOf(i, certNames) === lane);
}

const sameItem = (a: PlanItem, b: PlanItem): boolean => {
  if (a.kind === 'course' && b.kind === 'course') return a.code === b.code;
  if (a.kind === 'credits' || b.kind === 'credits' || a.kind === 'course' || b.kind === 'course') return false;
  return a.kind === b.kind && norm(a.name) === norm(b.name);
};

/**
 * "이것만 가져오기"(RM-3): other의 한 칸에 든 항목 가운데 내 로드맵에 아직 없는 것만 같은 학기에 넣는다(과목은 코드, 그 밖은 이름으로 견준다).
 * 과목을 정하지 않은 학점 칸은 가져오지 않는다(내 요건에 맞는지 알 수 없다). 지난 학기 칸은 가져오지 않는다. 원본은 바꾸지 않는다
 */
export function importCell(mine: Roadmap, other: Pick<Roadmap, 'terms'>, term: number, lane: LaneId, certNames: readonly string[], current: number): { roadmap: Roadmap; added: PlanItem[] } {
  if (term < current) return { roadmap: mine, added: [] };
  const have = mine.terms.flatMap((t) => t.items.filter(live));
  const added = cellItems(other, term, lane, certNames)
    .filter((i) => i.kind !== 'credits' && !have.some((h) => sameItem(h, i)))
    .map((i) => (i.kind === 'credits' ? i : ({ ...i, status: 'planned' } as PlanItem)));
  if (added.length === 0) return { roadmap: mine, added };
  const terms = mine.terms.some((t) => t.term === term) ? mine.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, ...added] } : t)) : [...mine.terms, { term, items: added }].sort((a, b) => a.term - b.term);
  return { roadmap: { ...mine, terms }, added };
}

/**
 * 졸업 후 5년 칸(AK-2): 적은 해는 모두 보이고, 빈 칸은 첫 빈 해 하나만(+ "더하기"로 연 만큼). 5년 차까지.
 * extra: "더하기"를 누른 횟수
 */
export function afterRows(entries: readonly { year: number; text: string }[], extra: number): { rows: { year: number; text: string }[]; canAdd: boolean } {
  const text = (y: number) => entries.find((a) => a.year === y)?.text ?? '';
  const years = [1, 2, 3, 4, 5];
  let empties = 1 + Math.max(0, extra);
  const rows = years.flatMap((year) => {
    if (text(year)) return [{ year, text: text(year) }];
    if (empties > 0) {
      empties--;
      return [{ year, text: '' }];
    }
    return [];
  });
  return { rows, canAdd: rows.length < years.length };
}
