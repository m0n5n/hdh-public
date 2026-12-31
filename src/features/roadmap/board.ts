// 짜는 보드(AM-2, D-045) 화면 값: 남은 학점 막대 · 고칠 점 한 줄 · 학년 × 학기 보드 · 옮길 학기 단추 · 과목 고르기 목록.
// 판정은 계산 모듈(checkRoadmap · reviewRoadmap · movePlan · courseOptions)이 하고 여기서는 자리와 문장만 만든다. 컴포넌트는 이 값만 그린다.
import { careerGoal } from '../../content/careerGoal';
import { courseRows } from '../../content/courseRows';
import { records as recordText } from '../../content/records';
import { kmoocGuide } from '../../content/kmoocGuide';
import { ko } from '../../content/ko';
import { classHoursOf } from '../../lib/curriculum/class-hours';
import type { Curriculum } from '../../lib/curriculum/load';
import { courseYearOf } from '../../lib/curriculum/course-year';
import type { CategoryHue } from '../../lib/curriculum/hues';
import { CATEGORIES, type Area, type Category, type Student } from '../../lib/curriculum/schema';
import { hasPassed, passedCodes } from '../../lib/engine/evaluate';
import { termLabel } from '../../lib/engine/graduation';
import type { Report } from '../../lib/engine';
import { ADVISORY_PROBLEMS, calendarOf, checkRoadmap, isKmooc, type CourseOptionsOptions, capCredits, courseOptions, fillSlot, inSession, isExtraTerm, movePlan, semestersBetween, withCombination, type MoveBlock, type PlanItem, type PlanProblem, type ReviewAction, type Roadmap, type RoadmapCheck, type RoadmapReview } from '../../lib/roadmap';
import { HEAVY_TERM } from '../entry/viewModel';
import { shiftOpen, type ProfessorFile } from '../../lib/timetable/professors';
import { remainingMajors, shortOf } from '../../lib/roadmap/remaining';
import { courseLabel, courseName, areaName } from '../names';
import { buildCreditsBoard } from '../status/boardViewModel';
import type { ItemPlace } from './checkPanel';
import type { ReviewCard, ReviewView } from './review';
import { problemText } from './viewModel';

const b = ko.roadmapBoard;

/** 칸 색: 트랙 · 학과는 이수 현황과 같은 색(hues), 교양 · 일반선택은 정해진 색 */
export type BoardTone = CategoryHue | 'free';
/** 교양 색. 전공 색에 이미 초록이 있으면(부전공) 청록 */
const liberalTone = (hues: readonly (CategoryHue | null)[]): CategoryHue => (hues.includes('green') ? 'teal' : 'green');

// ---------- 남은 학점 막대 ----------
export interface NeedBar {
  /** primary · secondary · minor … (막대를 누르면 이 자리의 과목만 진하게) */
  id: string;
  tone: BoardTone;
  name: string;
  /** "정한 학점/필요한 학점" */
  text: string;
  note: string;
  /** 전공 자리: note가 필수 · 선택마다 남은 학점이다(D-069). 휴대폰에서도 보인다 */
  split: boolean;
  done: number;
  fixed: number;
  open: number;
  required: number;
  /** 막대 길이(%): 마침 · 정한 과목(마침 빼고) · 못 고른 칸 */
  parts: [number, number, number];
  aria: string;
  /** 전공 자리의 이수구분마다: 필요한 학점과, 정한 과목을 다 들어도 모자란 학점. 교양 · 일반선택은 비움 */
  kinds: { name: Category; required: number; short: number }[];
}

const isSlot = (i: PlanItem) => i.kind === 'credits' && !i.practicum;
/** 과목을 고르지 않은 칸을 뺀 로드맵 */
const withoutSlots = (r: Roadmap): Roadmap => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => !isSlot(i)) })) });

/**
 * 막대 값은 졸업요건 화면의 "로드맵대로"와 같은 함수(buildCreditsBoard 'plan')로 센다.
 * 정한 학점은 못 고른 칸을 뺀 로드맵으로 한 번 더 센 값이고, 둘의 차이가 "골라야 할 학점"이다(정한 + 고를 = 졸업요건의 숫자).
 */
export function needBars(student: Student, roadmap: Roadmap, cur: Curriculum, check: RoadmapCheck, hues: Record<string, CategoryHue>): NeedBar[] {
  if (check.combinationError || !check.projected) return [];
  const all = buildCreditsBoard(student, roadmap, cur, 'plan');
  const fixed = buildCreditsBoard(student, withoutSlots(roadmap), cur, 'plan');
  const pairOf = (board: typeof all, id: 'liberal' | 'free') => {
    const [earned, required, over = 0] = (board.summary.find((x) => x.id === id)?.text ?? '0/0').match(/\d+/g)!.map(Number);
    return { earned, required, over };
  };
  const now = buildCreditsBoard(student, roadmap, cur, 'now');
  // 이수구분마다 남은 학점: 아직 듣지 않은 학점(남은 과목 목록과 같은 값)과, 그 가운데 로드맵에 과목을 넣어 둔 만큼. 못 고른 칸은 넣은 것이 아니다
  const sureReport = checkRoadmap(student, withoutSlots(roadmap), cur).projected?.report;
  const leftOf = remainingMajors(student, roadmap, cur, check);
  const byOf = (role: string, unitId: string) => sureReport?.slots.find((x) => x.role === role && x.unitId === unitId)?.byCategory ?? sureReport?.additions.find((x) => x.type === role && x.unitId === unitId)?.byCategory;
  const kindsOf = (role: string, unitId: string): NeedBar['kinds'] => {
    const by = byOf(role, unitId);
    return by ? CATEGORIES.map((name) => ({ name, required: by[name].required, short: shortOf(by, name) })) : [];
  };
  const splitOf = (role: string, unitId: string): string | null => {
    const by = byOf(role, unitId);
    const left = leftOf.find((x) => x.area === role && x.unitId === unitId)?.left;
    if (!by || !left) return null;
    const parts = CATEGORIES.map((c) => ({ c, name: b.need.splitName[c], left: Math.max(left[c], shortOf(by, c)), short: shortOf(by, c) })).map((p) => ({ ...p, put: p.left - p.short }));
    // 다 정했으면 "과목을 모두 정했어요"
    if (parts.every((p) => p.short === 0)) return null;
    // 기초는 남았을 때만 적는다. 필수 · 선택은 0이어도 적어야 다 채운 것을 안다
    return b.need.split(parts.filter((p) => p.left > 0 || (p.c !== '전공기초' && by[p.c].required > 0)));
  };
  const bar = (id: string, tone: BoardTone, name: string, total: number, sure: number, done: number, required: number, split: string | null = null, kinds: NeedBar['kinds'] = []): NeedBar => {
    const open = Math.max(0, total - sure);
    const max = Math.max(required, total, 1);
    const pct = (n: number) => Math.round((n / max) * 1000) / 10;
    const mark = Math.min(done, sure);
    const short = Math.max(0, required - total);
    const text = b.need.pair(sure, required);
    const note = split ? split : open > 0 ? b.need.left(open) : short > 0 ? b.need.short(short) : b.need.done;
    return {
      id,
      tone,
      name,
      text,
      note,
      split: split !== null,
      done: mark,
      fixed: sure,
      open,
      required,
      parts: [pct(mark), pct(sure - mark), pct(open)],
      aria: b.need.aria(name, text, note, mark),
      kinds,
    };
  };
  const units = all.cards.map((c, i) => {
    const at = c.id.indexOf(':');
    const unitId = c.id.slice(at + 1);
    return bar(c.id.slice(0, at), hues[unitId] ?? c.hue, c.unitName, c.shownEarned, fixed.cards[i]?.shownEarned ?? 0, now.cards.find((x) => x.id === c.id)?.shownEarned ?? 0, c.required, splitOf(c.id.slice(0, at), unitId), kindsOf(c.id.slice(0, at), unitId));
  });
  const tone = liberalTone(units.map((u) => (u.tone === 'free' ? null : u.tone)));
  const rest = (id: 'liberal' | 'free') => {
    const p = pairOf(all, id);
    const x = bar(id, id === 'liberal' ? tone : 'free', b.need[id], p.earned, pairOf(fixed, id).earned, pairOf(now, id).earned, p.required);
    // 교양을 넘게 들었는데 일반선택이 모자라면 까닭을 적는다(결정 87)
    const over = pairOf(fixed, 'liberal').over;
    if (id === 'liberal' || over === 0 || x.fixed >= x.required) return x;
    const note = b.need.overLiberal(x.note, over);
    return { ...x, note, split: true, aria: b.need.aria(x.name, x.text, note, x.done) };
  };
  return [...units, rest('liberal'), rest('free')].filter((x) => x.required > 0 || x.fixed > 0 || x.open > 0);
}

// ---------- 선택필수교양 ----------
/** 교양 과목이 졸업요건에서 어디에 세어졌는지: 교필 · 선필교 영역 · 그 밖의 교양. 세부 요건이 없는 학번이면 null */
function liberalTags(check: RoadmapCheck): ((code: string) => string) | null {
  const d = check.projected?.report.liberalDetail;
  if (!d) return null;
  const t = recordText.liberal;
  const area = new Map((d.distribution?.areas ?? []).flatMap((a) => a.courses.map((c) => [c, t.tag(t.short[a.name] ?? a.name)] as const)));
  const required = new Set(d.required.flatMap((g) => (g.taken ? [g.taken] : [])));
  return (code) => (required.has(code) ? t.required : (area.get(code) ?? t.other));
}

export interface LiberalLine {
  done: boolean;
  /** 이 계획대로 해도 모자란다(영역 칸조차 없다). 보드 위에 보인다 */
  short: boolean;
  /** "2/3개 영역" · "6/15학점" */
  counts: string[];
  note: string;
  /** 교양 막대에 적는 한 줄: 남은 영역의 이름(D-069). 영역을 다 채웠으면 센 개수만 */
  brief: string;
  /** 과목이 아직 없는 영역이 남았는지 */
  areasLeft: boolean;
  areas: { name: string; short: string; state: 'done' | 'planned' | 'slot' | 'empty'; stateText: string; courses: string[] }[];
  /** 영역으로 세지 않은 교양 */
  others: string | null;
  legacy: string | null;
  basis: string;
}
/** 선택필수교양 한 줄: 영역마다 들었는지 · 넣었는지 · 비었는지. 판정은 졸업요건과 같은 값(liberalDetail)이다 */
export function buildLiberalLine(now: Report, check: RoadmapCheck, cur: Curriculum, legacyCodes: ReadonlySet<string>): LiberalLine | null {
  const plan = check.projected?.report.liberalDetail;
  const dist = plan?.distribution;
  if (!plan || !dist) return null;
  const t = recordText.liberal;
  const before = now.liberalDetail?.distribution;
  const areas = dist.areas.map((a) => {
    const state = before?.areas.find((x) => x.name === a.name)?.done ? 'done' : a.courses.length > 0 ? 'planned' : a.done ? 'slot' : 'empty';
    return { name: a.name, short: t.short[a.name] ?? a.name, state, stateText: t.state[state], courses: a.courses.map((c) => courseName(cur, c)) } as const;
  });
  const slots = areas.filter((a) => a.state === 'slot').length;
  // 과목을 고르지 않은 칸은 채운 것으로 세지 않는다
  const sure = areas.filter((a) => a.state === 'done' || a.state === 'planned').length;
  const need = dist.needAreas;
  const moreAreas = Math.max(0, dist.minAreas - sure);
  const toPick = Math.min(slots, Math.max(0, dist.minAreas - sure - need));
  const note = need > 0 ? t.needAreas(need) : toPick > 0 ? t.toPick(toPick) : dist.needCredits > 0 ? t.needCredits(dist.needCredits) : t.ok;
  const counted = new Set([...dist.areas.flatMap((a) => a.courses), ...plan.required.flatMap((g) => (g.taken ? [g.taken] : []))]);
  const others = [...new Set(now.trace.entries.flatMap((e) => (e.to.area === 'liberal' && e.code && !counted.has(e.code) ? [courseName(cur, e.code)] : [])))];
  return {
    done: note === t.ok,
    short: need > 0 || dist.needCredits > 0,
    counts: [t.count(Math.min(sure, dist.minAreas), dist.minAreas), ...(dist.minCredits !== null ? [t.credits(Math.min(dist.earnedCredits, dist.minCredits), dist.minCredits)] : [])],
    note,
    brief: moreAreas > 0 ? t.left(sure, dist.minAreas, areas.filter((a) => a.state === 'slot' || a.state === 'empty').map((a) => a.short), moreAreas) : t.brief(t.count(dist.minAreas, dist.minAreas)),
    areasLeft: moreAreas > 0,
    areas,
    others: others.length > 0 ? t.others(others) : null,
    legacy: dist.areas.some((a) => a.courses.some((c) => legacyCodes.has(c))) ? t.legacy : null,
    basis: t.basis(plan.label, dist.minAreas, dist.areas.length),
  };
}

// ---------- 들은 과목이 이상한 학기 ----------
export interface RecordDoubt {
  term: number;
  text: string;
}
/** 성적표를 잘못 읽었을 때 나타나는 두 가지: 한 학기 학점이 너무 많음 · 수강 중 과목이 마친 학기에도 있음 */
export function recordDoubts(student: Student, roadmap: Pick<Roadmap, 'terms'>, cur: Curriculum): RecordDoubt[] {
  const current = student.completedTerms + 1;
  const codes = (term: number) => roadmap.terms.find((t) => t.term === term)?.items.flatMap((i) => (i.kind === 'course' ? [i] : [])) ?? [];
  const taking = new Set(codes(current).flatMap((i) => (i.status === 'enrolled' && !i.retake && !i.season ? [i.code] : [])));
  const out: RecordDoubt[] = [];
  for (let term = 1; term < current; term++) {
    const items = codes(term).filter((i) => !i.season);
    const credits = items.reduce((n, i) => n + (cur.catalog.get(i.code)?.credits ?? 0), 0);
    const twice = term === current - 1 ? items.filter((i) => taking.has(i.code)).length : 0;
    if (credits > HEAVY_TERM) out.push({ term, text: recordText.fix.heavy(termLabel(term), credits) });
    else if (twice > 0) out.push({ term, text: recordText.fix.twice(termLabel(term), twice) });
  }
  return out;
}

// ---------- 보드 ----------
export type CellState = 'done' | 'missed' | 'enrolled' | 'planned' | 'dropped';

export interface BoardCell {
  term: number;
  index: number;
  name: string;
  /** 이름 옆 글자: 전공의 이수구분 "기초" · "필수" · "선택"(또는 재수강 · 미이수). 교양 · 일반선택 · 못 고른 칸은 비움 */
  tag: string | null;
  /** 졸업에 꼭 필요한 이수구분(전공기초 · 전공필수)이면 진하게 */
  strong: boolean;
  tone: BoardTone;
  /** 막대를 눌렀을 때 진하게 볼 자리 */
  need: string;
  state: CellState;
  slot: boolean;
  /** 목표와 이름이 이어진 과목(D-055) */
  goal: boolean;
  /** 지난 학기 과목: 누르면 들은 과목 고치기 */
  fix?: string;
  /** 누르면 시트가 열리는지(지난 학기는 학기 ⋯에서 본다) */
  open: boolean;
  aria: string;
}

export interface BoardEtc {
  text: string;
  aria: string;
  items: { index: number; name: string; note: string | null }[];
  /** 접혀 있어도 보이는 진로 활동(목표와 이어진 비교과 · 자격증 · 학사제도 · 직접 할 일) */
  career: string[];
}

export interface BoardTerm {
  term: number;
  /** "3학년 1학기" */
  label: string;
  /** "1학기" */
  short: string;
  now: boolean;
  past: boolean;
  state: string;
  credits: string;
  over: boolean;
  /** 학점 옆에 붙는 다른 제도: "+ K-MOOC 1" */
  plus: string[];
  cells: BoardCell[];
  etc: BoardEtc | null;
  /** 확인할 것 수(학기 ⋯ 단추) */
  checks: number;
  menuAria: string;
  /** 이 학기 앞에 쉬는 학기("휴학 4학기"). 없으면 null */
  leave: string | null;
}

export interface BoardYear {
  key: string;
  label: string;
  terms: BoardTerm[];
  /** 다 마친 학년: 좁은 열로 접는다 */
  finished: { text: string; aria: string } | null;
  /** 지금 학기가 있는 학년(휴대폰에서 처음 보이는 탭) */
  now: boolean;
}

export interface BoardInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  check: RoadmapCheck;
  places: Record<string, ItemPlace>;
  /** 들은 과목을 고칠 수 있는 학생(내 정보)인지: 지난 학기 과목을 누르면 고치기가 열린다 */
  canFix?: boolean;
  /** 수강 중인 학기가 종강했는지 */
  ended?: boolean;
  /** 목표와 이어진 항목의 자리("학기:순서") */
  goalMarks?: ReadonlySet<string>;
}

/** 칸 이름: 과목 이름, 못 고른 칸은 "교양 고르기 3학점", 교과 밖은 적은 이름 */
export function itemName(item: PlanItem, roadmap: Roadmap, cur: Curriculum, past = false): string {
  if (item.kind === 'course') return courseLabel(cur, item.code);
  if (item.kind !== 'credits') return item.name;
  if (item.practicum) return ko.practicum.itemName(item.label ?? '', item.credits);
  const area = slotArea(item, roadmap, cur);
  return past ? `${area} ${b.credits(item.credits)}` : b.slot(area, item.credits);
}

const slotArea = (item: Extract<PlanItem, { kind: 'credits' }>, roadmap: Roadmap, cur: Curriculum): string => item.label ?? areaName(cur, roadmap, item.area);

const isStudy = (i: PlanItem): i is Extract<PlanItem, { kind: 'course' | 'credits' | 'custom' | 'overseas' }> => i.kind === 'course' || i.kind === 'credits' || i.kind === 'custom' || i.kind === 'overseas';

/** 좁은 줄에 넣을 이름: 앞의 운영 연도 · 학기를 뺀다("2026년 1학기 현직자 …" → "현직자 …") */
const shortName = (name: string) => name.replace(/^\[?20\d\d(학년도|년도|년)?(-\d(학기)?)?\]?\s*(\d학기\s+)?/, '') || name;
const NO_MARKS: ReadonlySet<string> = new Set();
/** 막 마친 학기 뒤의 계절학기에 넣은 과목(아직 성적이 없다, 결정 85) */
const comingSeason = (i: PlanItem, term: number, current: number) => i.kind === 'course' && !!i.season && i.status !== 'done' && term === current - 1;

export function buildBoard({ student, roadmap, cur, check, places, canFix = false, ended = false, goalMarks = NO_MARKS }: BoardInput): BoardYear[] {
  const s = withCombination(student, roadmap);
  const passed = passedCodes(cur, student);
  const current = student.completedTerms + 1;
  const last = Math.max(8, ...roadmap.terms.map((t) => t.term));
  const tone = liberalTone(Object.values(places).map((p) => p.hue ?? null));
  const counted = liberalTags(check);
  const doubts = canFix ? recordDoubts(student, roadmap, cur) : [];
  const years: BoardYear[] = [];
  for (let term = 1; term <= last; term++) {
    const items = roadmap.terms.find((t) => t.term === term)?.items ?? [];
    const sum = check.terms.find((t) => t.term === term);
    const past = term < current;
    const now = term === current;
    const label = termLabel(term);
    const cells = items.flatMap((item, index): BoardCell[] => {
      if (!isStudy(item)) return [];
      const place = places[`${term}:${index}`];
      const slot = isSlot(item);
      const area: Area | null = item.kind === 'course' || item.kind === 'credits' ? item.area : null;
      const kind = !place || place.key === 'free' || place.key === 'source' ? 'free' : place.key.startsWith('liberal') ? 'liberal' : 'unit';
      const state: CellState =
        item.kind === 'course' && past
          ? hasPassed(cur, passed, item.code)
            ? 'done'
            : comingSeason(item, term, current)
              ? 'enrolled'
              : 'missed'
          : item.kind === 'credits'
            ? past
              ? 'done'
              : 'planned'
            : item.status === 'enrolled' || item.status === 'done' || item.status === 'dropped'
              ? item.status
              : past
                ? 'done'
                : 'planned';
      const name = itemName(item, roadmap, cur, past);
      const credits = item.kind === 'course' ? (cur.catalog.get(item.code)?.credits ?? 0) : item.kind === 'overseas' ? item.terms.reduce((n, t) => n + t.credits.reduce((m, c) => m + c.credits, 0), 0) : item.credits;
      const retake = item.kind === 'course' && !past && item.retake === true;
      const tag = state === 'missed' ? b.missed : state === 'dropped' ? (isKmooc(item) && item.kmoocStep === 'missed' ? kmoocGuide.missedTag : b.dropped) : item.kind === 'course' && item.season ? recordText.season.tag(ko.seasonal.season[item.season]) : retake ? ko.retake.roadmapTag : place && !slot ? (courseRows.kind[place.chip] ?? (kind === 'liberal' && item.kind === 'course' ? (counted?.(item.code) ?? null) : null)) : slot && !past && item.kind === 'credits' && item.liberalArea ? recordText.liberal.tag(recordText.liberal.short[item.liberalArea] ?? item.liberalArea) : null;
      const stateText = { done: b.state.done, missed: b.missed, enrolled: b.state.enrolled, planned: '', dropped: b.dropped }[state];
      return [
        {
          term,
          index,
          name,
          tag,
          strong: tag !== courseRows.kind.전공선택 && !(item.kind === 'course' && item.season) && kind !== 'liberal',
          tone: kind === 'free' ? 'free' : kind === 'liberal' ? tone : (place?.hue ?? 'free'),
          need: kind === 'unit' && area ? area : kind,
          state,
          slot: slot && !past,
          goal: goalMarks.has(`${term}:${index}`),
          open: !past || (canFix && (isKmooc(item) || (state === 'enrolled' && item.kind === 'course'))),
          ...(past && canFix && item.kind === 'course' && state !== 'enrolled' ? { fix: recordText.fix.cell(name, tag, label) } : {}),
          aria: past && isKmooc(item) ? recordText.kmooc.cell(name, label) : slot && !past ? b.slotCell(slotArea(item as Extract<PlanItem, { kind: 'credits' }>, roadmap, cur), credits, tag) : b.cell(name, tag, place?.place ?? '', credits, stateText === tag ? '' : stateText),
        },
      ];
    });
    const rest = items.flatMap((item, index) => (isStudy(item) ? [] : [{ item, index }]));
    const points = rest.reduce((n, { item }) => n + (item.kind === 'activity' && item.status !== 'dropped' ? item.points : 0), 0);
    const others = rest.filter(({ item }) => item.kind !== 'activity').length;
    const etcText = [points > 0 || others === 0 ? b.points(points) : null, others > 0 ? b.others(others) : null].filter(Boolean).join(' · ');
    const pastCredits = items.reduce((n, i) => n + (i.kind === 'course' && hasPassed(cur, passed, i.code) ? (cur.catalog.get(i.code)?.credits ?? 0) : 0), 0);
    const credits = past ? pastCredits : (sum?.credits ?? 0);
    const cap = sum?.creditCap ?? 0;
    const over = !past && cap > 0 && credits > cap;
    const plus = past || !sum
      ? [...(sum?.sources.kmooc ? [b.plus(ko.sources.name.kmooc, sum.sources.kmooc)] : []), ...(sum && sum.seasonalCredits > 0 ? [b.plus(b.seasonal, sum.seasonalCredits)] : [])]
      : [
          ...Object.entries(sum.sources).flatMap(([id, n]) => (n && id !== 'cyber' ? [id === 'kmooc' ? b.plus(ko.sources.name[id] ?? id, n) : b.within(ko.sources.name[id] ?? id, n)] : [])),
          ...(sum.seasonalCredits > 0 ? [b.plus(b.seasonal, sum.seasonalCredits)] : []),
        ];
    const checks = past ? doubts.filter((d) => d.term === term).length : (sum?.problems ?? []).filter((p) => !ADVISORY_PROBLEMS.has(p.kind)).length;
    const gap = term > 1 ? Math.max(0, semestersBetween(calendarOf(s, term - 1), calendarOf(s, term)) - 1) : 0;
    const view: BoardTerm = {
      term,
      label,
      short: b.semester(term % 2 === 1 ? 1 : 2),
      now,
      past,
      state: past ? b.state.done : now ? (cells.some((c) => c.state === 'enrolled') ? (ended ? recordText.closed.state : b.state.enrolled) : b.state.now) : '',
      credits: over ? b.overCredits(credits, cap) : b.credits(credits),
      over,
      plus,
      cells,
      etc: rest.length > 0 ? { text: etcText, aria: b.etcAria(etcText, label), items: rest.map(({ item, index }) => ({ index, name: itemName(item, roadmap, cur), note: item.kind === 'activity' ? `${item.points}점` : null })), career: past ? [] : rest.filter(({ index }) => goalMarks.has(`${term}:${index}`)).sort((x, y) => Number(x.item.kind === 'activity') - Number(y.item.kind === 'activity')).map(({ item }) => shortName(itemName(item, roadmap, cur))) } : null,
      checks,
      menuAria: b.termMenu(label, checks),
      leave: gap > 0 ? b.leave(gap) : null,
    };
    const extra = isExtraTerm(term);
    const key = extra ? 'extra' : `y${Math.ceil(term / 2)}`;
    const found = years.find((y) => y.key === key);
    if (found) found.terms.push(view);
    else years.push({ key, label: extra ? b.extraYear : b.year(Math.ceil(term / 2)), terms: [view], finished: null, now: false });
  }
  for (const y of years) {
    y.now = y.terms.some((t) => t.now);
    if (!y.terms.every((t) => t.past)) continue;
    const credits = roadmap.terms.filter((t) => y.terms.some((x) => x.term === t.term)).reduce((n, t) => n + t.items.reduce((m, i) => m + (i.kind === 'course' && hasPassed(cur, passed, i.code) ? (cur.catalog.get(i.code)?.credits ?? 0) : 0), 0), 0);
    y.finished = { text: b.credits(credits), aria: b.yearOpen(y.label, credits, y.terms.slice(1).flatMap((t) => (t.leave ? [t.leave] : []))) };
  }
  return years;
}

// ---------- 고칠 점 ----------
export type NextRun =
  | ReviewAction
  | { kind: 'calendar' }
  /** 과목(못 고른 칸) 시트를 바로 연다 */
  | { kind: 'open-item'; term: number; index: number };

export interface NextIssue {
  id: string;
  text: string;
  detail: string | null;
  action: { label: string; run: NextRun; toast?: string } | null;
}

export interface NextView {
  /** 급한 순서. 첫 번째 하나만 처음부터 보인다 */
  issues: NextIssue[];
  /** 좋아요인 항목 */
  good: { name: string; text: string }[];
}

const REVIEW_BEFORE = ['graduation', 'critical'] as const;
// 졸업 뒤 계획은 고칠 점이 아니다(AO-2: 적고 싶은 학생만 보드 아래에서 적는다)
const REVIEW_AFTER = ['load', 'early', 'points', 'open', 'goal'] as const;

export interface NextInput {
  roadmap: Roadmap;
  cur: Curriculum;
  check: RoadmapCheck;
  review: RoadmapReview;
  view: ReviewView;
  /** 곧 마감인 신청(학사일정) */
  notices: readonly { title: string; period: string; soon: boolean }[];
  current: number;
}

/** 고칠 점: 졸업이 늦어짐 → 신청 마감 → 계획 오류 → 몰림 · 학년 → 과목 못 고른 칸 → 그 밖 */
export function buildNext({ roadmap, cur, check, review, view, notices, current }: NextInput): NextView {
  const indexOf = (term: number, test: (i: PlanItem) => boolean): number => (roadmap.terms.find((t) => t.term === term)?.items ?? []).findIndex(test);
  const lastIndexOf = (term: number, codes: (code: string) => boolean): number => (roadmap.terms.find((t) => t.term === term)?.items ?? []).findLastIndex((i) => i.kind === 'course' && i.status === 'planned' && codes(i.code));
  const openCourse = (term: number, code: string) => {
    const index = indexOf(term, (i) => i.kind === 'course' && i.code === code);
    return index >= 0 ? { kind: 'open-item' as const, term, index } : null;
  };
  /** 학기만 여는 동작은 옮길 과목 · 고를 칸을 바로 여는 동작으로 바꾼다 */
  const actionOf = (c: ReviewCard): NextIssue['action'] => {
    const raw = review.items.find((i) => i.id === c.id);
    if (raw?.id === 'open' && raw.slots > 0) {
      // 진단이 센 칸과 같게: 수강신청이 끝난 이번 학기의 칸은 건너뛴다
      const from = inSession({ completedTerms: current - 1 }, roadmap) ? current + 1 : current;
      for (const t of roadmap.terms) {
        if (t.term < from) continue;
        const index = t.items.findIndex(isSlot);
        if (index >= 0) return { label: b.next.pickSlot, run: { kind: 'open-item', term: t.term, index } };
      }
    }
    if (raw?.id === 'early' && raw.courses[0]) {
      const run = openCourse(raw.courses[0].term, raw.courses[0].code);
      if (run) return { label: b.next.moveIt, run };
    }
    if (raw?.id === 'load' && raw.overCap.length === 0 && !raw.uneven && raw.requiredHeavy) {
      const { term } = raw.requiredHeavy;
      const index = lastIndexOf(term, () => true);
      if (index >= 0) return { label: b.next.moveIt, run: { kind: 'open-item', term, index } };
    }
    if (raw?.id === 'critical' && raw.late[0]) {
      const run = openCourse(raw.late[0].planned, raw.late[0].code);
      if (run) return { label: b.next.moveIt, run };
    }
    return c.action;
  };
  const cardIssue = (id: string): NextIssue[] => {
    const c = view.cards.find((x) => x.id === id);
    return c && c.status !== 'good' ? [{ id: c.id, text: c.text, detail: c.detail, action: actionOf(c) }] : [];
  };
  const load = review.items.find((i) => i.id === 'load');
  const listed = load?.id === 'load' ? new Set(load.overCap) : new Set<number>();
  const problems = check.problems.filter((p: PlanProblem) => p.term >= current && !ADVISORY_PROBLEMS.has(p.kind) && !(p.kind === 'over-credit-cap' && listed.has(p.term)));
  const issues: NextIssue[] = [
    ...REVIEW_BEFORE.flatMap(cardIssue),
    ...notices.filter((n) => n.soon).slice(0, 1).map((n) => ({ id: 'deadline', text: b.next.deadline(n.title, n.period), detail: null, action: { label: b.next.calendar, run: { kind: 'calendar' as const } } })),
    ...cardIssue('timing'),
    ...problems.slice(0, 3).map((p, i) => {
      const run = 'code' in p ? openCourse(p.term, p.code) : null;
      return {
        id: `problem-${i}`,
        text: `${termLabel(p.term)}: ${problemText(p, cur, roadmap, check.creditRules)}`,
        detail: null,
        action: run ? { label: b.next.moveIt, run } : { label: b.next.openTerm, run: { kind: 'open-term' as const, term: p.term } },
      };
    }),
    ...REVIEW_AFTER.flatMap(cardIssue),
    ...confirmIssue(cur, check, current, openCourse),
  ];
  return { issues, good: view.cards.filter((c) => c.status === 'good' && c.id !== 'after').map((c) => ({ name: c.name, text: c.text })) };
}

/** 학과에 확인할 과목(AN-1): 최근 시간표에 없는 과목과, 과목표의 필수가 모자라 비워 둔 칸. 졸업 판정을 막지 않는다 */
function confirmIssue(cur: Curriculum, check: RoadmapCheck, current: number, openCourse: (term: number, code: string) => NextRun | null): NextIssue[] {
  const list = check.problems.filter((p): p is Extract<PlanProblem, { kind: 'not-recently-offered' | 'required-confirm' }> => p.term >= current && (p.kind === 'not-recently-offered' || p.kind === 'required-confirm'));
  if (list.length === 0) return [];
  const names = list.map((p) => (p.kind === 'required-confirm' ? b.next.confirmSlot(p.category) : courseLabel(cur, p.code)));
  const first = list.find((p) => p.kind === 'not-recently-offered');
  const run = first && first.kind === 'not-recently-offered' ? openCourse(first.term, first.code) : null;
  return [{ id: 'confirm', text: b.next.confirm(list.length), detail: b.next.confirmDetail([...new Set(names)]), action: run ? { label: b.next.confirmOpen, run } : null }];
}

// ---------- 옮기기 ----------
export interface MoveChoice {
  term: number;
  label: string;
  note: string;
  /** ok 옮기기 · swap 자리 바꾸기 · same 지금 자리 · no 갈 수 없음 */
  state: 'ok' | 'swap' | 'same' | 'no';
  swapIndex: number | null;
}

export interface MoveView {
  choices: MoveChoice[];
  /** 갈 수 있는 학기가 하나도 없을 때의 안내와 할 수 있는 일 */
  stuck: { text: string; extra: { term: number; label: string } | null } | null;
}

export function blockText(r: MoveBlock, cur: Curriculum): string {
  const t = b.sheet.block;
  switch (r.kind) {
    case 'past':
      return t.past;
    case 'in-session':
      return t.session;
    case 'semester':
      return t.semester(r.semester);
    case 'cap':
      return t.cap(r.credits, r.cap);
    case 'prerequisite':
      return t.prerequisite(courseName(cur, r.code));
    case 'dependent':
      return t.dependent(courseName(cur, r.code));
    case 'abroad':
      return t.abroad;
  }
}

/** 바꿀 상대의 이름: 과목 이름 또는 "교양 빈칸" */
export function partnerName(item: PlanItem, roadmap: Roadmap, cur: Curriculum): string {
  return item.kind === 'credits' && !item.practicum ? b.sheet.slotName(slotArea(item, roadmap, cur)) : itemName(item, roadmap, cur);
}

export function buildMove(input: { student: Student; roadmap: Roadmap; cur: Curriculum; check: RoadmapCheck }, term: number, index: number): MoveView {
  const { roadmap, cur } = input;
  const plan = movePlan(input, term, index);
  const choices = plan.options.map((o): MoveChoice => {
    const base = { term: o.term, label: isExtraTerm(o.term) ? `${b.extraYear} ${o.term - 8}` : termLabel(o.term), swapIndex: null };
    if (o.state === 'same') return { ...base, state: 'same', note: b.sheet.here };
    if (o.state === 'ok') return { ...base, state: 'ok', note: b.sheet.go };
    if (o.state === 'swap') return { ...base, state: 'swap', swapIndex: o.index, note: b.sheet.swap(partnerName(roadmap.terms.find((t) => t.term === o.term)!.items[o.index], roadmap, cur)) };
    return { ...base, state: 'no', note: blockText(o.reason, cur) };
  });
  const stuck = choices.length > 0 && !choices.some((c) => c.state === 'ok' || c.state === 'swap');
  return {
    choices,
    stuck: stuck ? { text: [b.sheet.stuck, plan.options.some((o) => o.state === 'blocked' && o.reason.kind === 'cap') ? b.sheet.stuckSeasonal : null].filter(Boolean).join(' '), extra: plan.extraTerm ? { term: plan.extraTerm, label: b.sheet.stuckExtra(termLabel(plan.extraTerm)) } : null } : null,
  };
}

// ---------- 과목 고르기 ----------
export interface PickChoice {
  code: string;
  name: string;
  credits: number;
  area: Area;
  liberalArea: string | null;
  category: string | null;
  /** 왜 이 과목인지 한마디 */
  reason: string;
  /** "전공선택 · 3학점 · 목표 직무와 맞아요" */
  line: string;
  /** "대면 1.5시간 · 온라인 1.5시간". 시간표에 없으면 null */
  hours: string | null;
}

export interface PickView {
  title: string;
  lead: string;
  choices: PickChoice[];
}

/** 이름에 적은 글자가 든 과목만(띄어쓰기 · 대소문자는 보지 않는다) */
export function matchName<T extends { name: string }>(items: readonly T[], text: string): T[] {
  const flat = (x: string) => x.replace(/\s/g, '').toLowerCase();
  const word = flat(text);
  return word ? items.filter((c) => flat(c.name).includes(word)) : [...items];
}

/**
 * 칸(term의 index번째)에 넣을 수 있는 과목. 못 고른 칸이면 채울 과목, 과목 칸이면 바꿀 과목이다.
 * 같은 자리(전공 · 교양 · 일반선택)의 그 학기에 열리는 과목 가운데 선수과목이 끝났고 학기 한도를 넘지 않는 것만.
 * 순서는 졸업에 꼭 필요한 것 → 목표 직무와 맞는 것 → 안 채운 영역 → 그 밖(같으면 계산 모듈의 순서).
 */
export function buildPick(input: { student: Student; roadmap: Roadmap; cur: Curriculum; check: RoadmapCheck; goalCodes?: ReadonlySet<string>; /** 과목 이름에 목표의 낱말이 있는지(교양 · 일반선택) */ goalWord?: (name: string) => boolean; /** 내 공부 스타일(같은 요건 안에서만 위로) */ style?: CourseOptionsOptions; /** 담당 교수와 주야. 받기 전이면 비운다 */ teachers?: ProfessorFile | null }, term: number, index: number): PickView | null {
  const { student, roadmap, cur, check, goalCodes = new Set(), goalWord } = input;
  const items = roadmap.terms.find((t) => t.term === term)?.items ?? [];
  const item = items[index];
  if (!item || (item.kind !== 'credits' && item.kind !== 'course')) return null;
  const sum = check.terms.find((t) => t.term === term);
  const room = (sum?.creditCap ?? 18) - (sum?.credits ?? 0);
  const category = item.kind === 'credits' ? (item.category ?? null) : (check.combinationError ? null : (courseOptions(student, { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((_, i) => i !== index) } : t)) }, term, cur).find((g) => g.area === item.area)?.options.find((o) => o.code === item.code)?.category ?? null));
  let groups;
  try {
    groups = courseOptions(student, roadmap, term, cur, { ...input.style, open: (code, sem) => shiftOpen(code, sem, student.shift, input.teachers ?? null) });
  } catch {
    return null;
  }
  const minorUnits = groups.filter((g) => g.area === item.area);
  const after = (code: string): number => {
    if (item.kind === 'course') return (cur.catalog.get(code)?.credits ?? 0) - capCredits(item, cur);
    const next = fillSlot(roadmap, term, index, code, cur).terms.find((t) => t.term === term)?.items ?? [];
    return next.reduce((n, i) => n + capCredits(i, cur), 0) - items.reduce((n, i) => n + capCredits(i, cur), 0);
  };
  const need = category === '전공기초' || category === '전공필수' ? category : null;
  const area = item.kind === 'credits' ? slotArea(item, roadmap, cur) : areaName(cur, roadmap, item.area);
  const rank = (c: { must: boolean; goal: boolean; open: boolean; same: boolean; word: boolean }) => (c.must ? 0 : c.goal || (c.word && (c.open || item.area === 'free')) ? 1 : c.open ? (c.same ? 2 : 3) : c.word ? 4 : 5);
  const choices = minorUnits
    .flatMap((g) => g.options)
    .filter((o) => o.blockedBy.length === 0 && (need === null || o.category === need) && after(o.code) <= Math.max(0, room))
    .map((o, i) => ({ o, i, must: o.category === '전공필수' || o.category === '전공기초', goal: goalCodes.has(o.code), word: !!goalWord?.(o.name), open: !!o.fillsOpenArea, same: item.kind === 'credits' && !!item.liberalArea && o.liberalArea === item.liberalArea }))
    .sort((x, y) => rank(x) - rank(y) || x.i - y.i)
    .map(({ o, must, goal, open }): Omit<PickChoice, 'line' | 'hours'> => ({
      code: o.code,
      name: o.name,
      credits: o.credits,
      area: o.area,
      liberalArea: o.liberalArea ?? null,
      category: o.category ?? null,
      reason: must ? b.pick.reason.required : goal ? b.pick.reason.goal : open && o.liberalArea ? b.pick.reason.area(o.liberalArea) : b.pick.reason.plain[o.area === 'liberal' || o.area === 'free' ? o.area : 'major'],
    }))
    .map((c) => (goalWord?.(c.name) && c.reason !== b.pick.reason.goal && c.reason !== b.pick.reason.required ? { ...c, reason: careerGoal.pickWord(c.reason) } : c))
    .map((c) => ({ ...c, line: b.pick.line(c.category ?? (c.area === 'free' ? b.need.free : b.need.liberal), c.credits, c.reason), hours: courseRows.hours(classHoursOf(c.code)) }));
  return { title: item.kind === 'credits' ? b.pick.title(area, item.credits) : b.sheet.replace, lead: b.pick.lead(termLabel(term)), choices };
}

/** 과목 시트의 한 줄: "역사문화큐레이션 전공필수 · 3학점 · 2026년 시간표의 이수 학년 3학년 · 1학기에만 열려요" */
export function courseFacts(item: PlanItem, place: ItemPlace | undefined, cur: Curriculum): string {
  if (item.kind !== 'course') return [place?.place, 'credits' in item ? b.credits(item.credits as number) : null].filter(Boolean).join(' · ');
  const c = cur.catalog.get(item.code);
  const year = courseYearOf(item.code);
  return [place?.place, c ? b.credits(c.credits) : null, year ? b.sheet.year(year) : null, c && c.offered.length === 1 ? b.sheet.only(c.offered[0]) : null, c?.recentOffering ? b.sheet.confirm : null].filter(Boolean).join(' · ');
}
