// "졸업까지 할 일"(AL-3): 못 채운 요건마다 무엇이 모자란지 → 왜 → 해결 방법 하나.
// 새 판정을 만들지 않는다: 못 채운 요건은 화면이 고른 기준의 판정(Report), 로드맵이 채우는지는 checkRoadmap, 놓치면 밀리는지는 criticalPath가 센 값이다.
// 해결로 권하는 과목은 모두 실제로 넣어 본 뒤 로드맵 점검에 새 문제가 없을 때만 내놓는다. 계산이 모르는 까닭은 null로 둔다(지어내지 않는다).
import { matchInVersion, selectBundle, type Curriculum } from '../curriculum/load';
import { CATEGORIES, type Area, type Category, type Student, type UnitVersion } from '../curriculum/schema';
import type { AdditionReport, Report, SlotReport } from '../engine/evaluate';
import { hasPassed, latestRecordsOf, passedCodes } from '../engine/evaluate';
import { suggestReassignment, type Move } from '../engine/reassign';
import { ADVISORY_PROBLEMS, checkRoadmap, withCombination, type PlanProblem, type RoadmapCheck } from './check';
import { criticalPath, type CriticalPath } from './critical-path';
import { courseOptions } from './options';
import { earliestTermFor, plannedTerms, withCourse } from './place';
import type { PlanItem, Roadmap } from './schema';
import { isOffered, semesterOf } from './terms';

/** 로드맵에 넣을 과목 한 가지(넣어 보고 확인한 것). replaces면 과목을 정하지 않은 학점 칸을 이 과목으로 바꾼다 */
export interface GapPick {
  code: string;
  area: Area;
  term: number;
  retake: boolean;
  /** 채울 이수구분(전공)과 교양 영역: 같은 자리의 빈 학점 칸만 이 과목으로 바꾼다 */
  category?: Category;
}

export type GapReason =
  /** 다른 전공(또는 일반선택)의 학점으로 들어가 있어 여기서는 세지 않은 과목 */
  | { kind: 'counted-elsewhere'; codes: string[]; countedIn: string }
  /** 들은 전공 과목이 지금 조합에서 인정되지 않아 일반선택으로 넘어감(트랙 변경 등) */
  | { kind: 'converted'; codes: string[] }
  /** 이 전공 과목인데 일반선택으로 신청해 들은 과목 */
  | { kind: 'free-recorded'; codes: string[] }
  /** 한 학기에만 열리는 필수 과목 */
  | { kind: 'one-semester'; code: string; semester: 1 | 2 }
  /** 아직 비어 있는 선택필수교양 영역 */
  | { kind: 'areas'; names: string[] }
  /** 비교과는 한 학기에 인정되는 포인트가 정해져 있음 */
  | { kind: 'point-cap'; cap: number; terms: number };

export type GapAction =
  | { kind: 'put'; pick: GapPick }
  | { kind: 'pick'; picks: GapPick[] }
  /** 이수구분 변경신청: 과목을 다른 트랙 학점으로 옮기면 남은 학점이 준다 */
  | { kind: 'reassign'; moves: Move[] }
  | { kind: 'activities' }
  /** 이미 로드맵에 있음(가장 이른 학기) */
  | { kind: 'view'; terms: number[] }
  /** 계산으로 풀 수 없어 학교에 물어볼 것 */
  | { kind: 'ask' };

export type GapKind = 'major' | 'liberal-group' | 'liberal-area' | 'liberal' | 'free' | 'total' | 'points' | 'gpa' | 'exam';

export interface RequirementGap {
  id: string;
  kind: GapKind;
  /** 전공이면 전공 이름과 이수구분, 필수교양이면 묶음 이름 */
  unitName: string | null;
  category: Category | null;
  /** 모자란 양: 학점(points는 포인트, liberal-area는 영역 수가 있으면 areas) */
  amount: number;
  areas: number;
  /** 아직 로드맵에 없는 필수 과목(put이면 그 과목이 맨 앞) */
  courses: string[];
  reason: GapReason | null;
  action: GapAction;
  /** 놓치면 졸업이 밀림 → 이번에 신청할 것 → 나머지 */
  urgency: 'delay' | 'apply' | 'rest';
}

const MAX_PICKS = 3;
const problemKey = (p: PlanProblem) => JSON.stringify(p);

/** 과목을 정하지 않은 학점 칸(현장실습 칸 제외) */
const isOpenSlot = (i: PlanItem): i is Extract<PlanItem, { kind: 'credits' }> => i.kind === 'credits' && !i.practicum;

interface Need {
  area: Area;
  category?: Category;
}
const slotFits = (i: Extract<PlanItem, { kind: 'credits' }>, need: Need): boolean =>
  i.area === need.area && (!need.category || !i.category || i.category === need.category);

/** 고른 과목을 넣은 로드맵: 같은 영역의 빈 학점 칸이 그 학기에 있으면 그 칸을 과목으로 바꾸고, 없으면 더한다 */
export function withGapPick(roadmap: Roadmap, pick: GapPick, cur: Curriculum): Roadmap {
  const need: Need = { area: pick.area, category: pick.category };
  const credits = cur.catalog.get(pick.code)?.credits ?? 0;
  const items = roadmap.terms.find((t) => t.term === pick.term)?.items ?? [];
  const index = items.findIndex((i) => isOpenSlot(i) && slotFits(i, need));
  if (index < 0) return withCourse(roadmap, pick.term, pick.code, pick.area, pick.retake);
  const slot = items[index] as Extract<PlanItem, { kind: 'credits' }>;
  const rest = slot.credits - credits;
  const left: PlanItem[] = [...items.slice(0, index), ...(rest > 0 ? [{ ...slot, credits: rest }] : []), ...items.slice(index + 1)];
  return withCourse({ ...roadmap, terms: roadmap.terms.map((t) => (t.term === pick.term ? { ...t, items: left } : t)) }, pick.term, pick.code, pick.area, pick.retake);
}

/** 넣어 본 결과가 괜찮은지: 새 문제가 없고(권장 선수과목 안내만 허용), 모자란 학점과 졸업 학기가 나빠지지 않는다 */
function isSafe(before: RoadmapCheck, after: RoadmapCheck, allowAdvice: boolean): boolean {
  const known = new Set(before.problems.map(problemKey));
  const fresh = after.problems.filter((p) => !known.has(problemKey(p)));
  if (fresh.some((p) => !(allowAdvice && p.kind === 'recommended-prerequisite' && ADVISORY_PROBLEMS.has(p.kind)))) return false;
  return (after.shortfall?.credits ?? 0) <= (before.shortfall?.credits ?? 0) && after.graduationTerm <= before.graduationTerm;
}

export interface GapInput {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  /** 화면이 보여 주는 기준의 판정 */
  report: Report;
  /** 이번 학기에 다니는 중이면 그 학기에는 새 과목을 넣지 않는다 */
  attending: boolean;
  nav?: CriticalPath;
  /** 이 줄(gap id)은 후보를 세 개에서 멈추지 않고 넣을 수 있는 과목을 모두 찾는다("과목 고르기"를 펼쳤을 때) */
  allFor?: string;
}

export function requirementGaps({ student, roadmap, cur, report, attending, nav = criticalPath(student, roadmap, cur), allFor }: GapInput): RequirementGap[] {
  const check = nav.check;
  if (check.combinationError) return [];
  const s = withCombination(student, roadmap);
  const bundle = selectBundle(cur, s);
  const passed = passedCodes(cur, s);
  const planned = plannedTerms(s, roadmap);
  const first = s.completedTerms + (attending ? 2 : 1);
  const projected = check.projected?.report ?? report;
  const latest = latestRecordsOf(cur, s.records);
  const failed = new Set(latest.filter((r) => !hasPassed(cur, passed, r.code)).map((r) => r.code));
  const futureItems = roadmap.terms.filter((t) => t.term >= first).flatMap((t) => t.items.map((item) => ({ term: t.term, item })));
  const nodeOf = new Map(nav.nodes.map((n) => [n.code, n]));

  const tryPick = (code: string, need: Need, allowAdvice: boolean): GapPick | null => {
    if (planned.has(code) || hasPassed(cur, passed, code)) return null;
    const retake = failed.has(code);
    const slotTerms = futureItems.filter(({ item }) => isOpenSlot(item) && slotFits(item, need)).map((x) => x.term);
    const place = earliestTermFor(student, roadmap, code, cur);
    const terms = [...new Set([...slotTerms, ...(place.ok && place.term >= first ? [place.term] : [])])];
    for (const term of terms) {
      if (!isOffered(cur, code, semesterOf(s, term))) continue;
      const pick: GapPick = { code, area: need.area, term, retake, ...(need.category ? { category: need.category } : {}) };
      if (isSafe(check, checkRoadmap(student, withGapPick(roadmap, pick, cur), cur), allowAdvice)) return pick;
    }
    return null;
  };

  /** 지금 세는 줄. allFor와 같으면 후보를 모두 찾는다 */
  let counting = '';
  /** 골라야 하는 요건의 후보 3개(allFor 줄은 모두): 과목 담기 목록(courseOptions)과 같은 순서에서 넣을 수 있는 것만 */
  const candidates = (need: Need, only?: (code: string) => boolean): GapPick[] => {
    const out: GapPick[] = [];
    const seen = new Set<string>();
    const terms = [...new Set([...futureItems.filter(({ item }) => isOpenSlot(item) && slotFits(item, need)).map((x) => x.term), first, first + 1])];
    for (const term of terms) {
      for (const g of courseOptions(student, roadmap, term, cur).filter((x) => x.area === need.area)) {
        for (const o of g.options) {
          if (counting !== allFor && out.length >= MAX_PICKS) return out;
          if (seen.has(o.code) || o.blockedBy.length > 0 || o.recentOffering || !o.credits) continue;
          if (need.category && o.category !== need.category) continue;
          if (only && !only(o.code)) continue;
          seen.add(o.code);
          const pick = tryPick(o.code, need, false);
          if (pick) out.push(pick);
        }
      }
    }
    return out;
  };
  const pickOrAsk = (picks: GapPick[]): GapAction => (picks.length === 1 ? { kind: 'put', pick: picks[0] } : picks.length > 0 ? { kind: 'pick', picks } : { kind: 'ask' });
  /** 로드맵이 이 요건을 과목으로 채우는 학기들. 빈 학점 칸으로만 채우면 null(과목을 골라야 함) */
  const plannedFor = (need: Need, codes?: (code: string) => boolean): { terms: number[]; open: boolean } => {
    const terms = futureItems.flatMap(({ term, item }) => (item.kind === 'course' && item.status !== 'dropped' && item.area === need.area && (!codes || codes(item.code)) ? [term] : []));
    const open = futureItems.some(({ item }) => isOpenSlot(item) && slotFits(item, need));
    return { terms: [...new Set(terms)].sort((a, b) => a - b), open };
  };
  /** 로드맵대로면 채워지는 요건은 새로 할 일이 아니라 로드맵에서 보는 일. 빈 칸이 남아 있으면 고른다 */
  const resolve = (covered: boolean, need: Need, codes: ((code: string) => boolean) | undefined, otherwise: () => GapAction): GapAction => {
    const p = plannedFor(need, codes);
    if (!covered) return otherwise();
    if (p.open) {
      const picks = candidates(need, codes);
      if (picks.length > 0) return pickOrAsk(picks);
    }
    return { kind: 'view', terms: p.terms };
  };

  const gaps: RequirementGap[] = [];
  const add = (g: Omit<RequirementGap, 'urgency' | 'areas' | 'courses' | 'unitName' | 'category' | 'reason'> & Partial<RequirementGap>) =>
    gaps.push({ urgency: 'rest', areas: 0, courses: [], unitName: null, category: null, reason: null, ...g });

  // ---------- 전공(트랙·학과·부전공·마이크로디그리) ----------
  const short = (by: SlotReport['byCategory'], c: Category): number => {
    const over = (x: Category) => Math.max(0, by[x].earned - by[x].required);
    return Math.max(0, by[c].required - by[c].earned - (c === '전공선택' ? over('전공기초') + over('전공필수') : 0));
  };
  const reassign = suggestReassignment(cur, s);
  const saved = reassign.improved && (reassign.after.remaining < reassign.before.remaining || reassign.after.majorRemaining < reassign.before.majorRemaining || reassign.after.unfillable < reassign.before.unfillable);
  const versionIn = (version: UnitVersion, code: string) => matchInVersion(cur, version, code);
  const majorReason = (unit: { unitName: string }, version: UnitVersion, category: Category, area: Area, left: string[]): GapReason | null => {
    const elsewhere = report.issues.flatMap((i) => (i.kind === 'counted-elsewhere' && i.unitName === unit.unitName && versionIn(version, i.code)?.category === category ? [i] : []));
    if (elsewhere.length > 0) return { kind: 'counted-elsewhere', codes: [...new Set(elsewhere.map((i) => i.code))], countedIn: elsewhere[0].countedIn };
    const free = report.trace.entries.flatMap((e) => (e.kind === 'record' && e.code && e.to.area === 'free' && e.to.reason === 'free' && versionIn(version, e.code)?.category === category ? [e.code] : []));
    if (free.length > 0) return { kind: 'free-recorded', codes: [...new Set(free)] };
    const once = left.map((c) => ({ code: c, offered: cur.catalog.get(c)?.offered ?? [] })).find((x) => x.offered.length === 1);
    if (once) return { kind: 'one-semester', code: once.code, semester: once.offered[0] };
    const converted = category === '전공선택' ? report.issues.flatMap((i) => (i.kind === 'converted-to-free' && (i.unitName === unit.unitName || (i.unitName === null && area === 'secondary')) ? [i.code] : [])) : [];
    return converted.length > 0 ? { kind: 'converted', codes: [...new Set(converted)] } : null;
  };
  const major = (unit: Pick<SlotReport, 'unitId' | 'unitName' | 'byCategory' | 'missingRequired'>, after: Pick<SlotReport, 'byCategory'> | undefined, version: UnitVersion, area: Area) => {
    for (const category of CATEGORIES) {
      const amount = short(unit.byCategory, category);
      if (amount <= 0) continue;
      counting = `major:${unit.unitId}:${category}`;
      const covered = !!after && short(after.byCategory, category) <= 0;
      const inCategory = (code: string) => versionIn(version, code)?.category === category;
      const need: Need = { area, category };
      const missing = unit.missingRequired.filter(inCategory);
      const left = missing.filter((c) => !planned.has(c));
      const move = saved && reassign.moves.some((m) => m.to === area && m.toCategory === category);
      const action: GapAction = move
        ? { kind: 'reassign', moves: reassign.moves.filter((m) => m.to === area && m.toCategory === category) }
        : resolve(covered, need, inCategory, () => {
            if (category === '전공선택') return pickOrAsk(candidates(need, inCategory));
            // 필수는 놓치면 밀리는 과목부터 넣어 본다
            const order = [...left].sort((a, b) => (nodeOf.get(a)?.slack ?? 99) - (nodeOf.get(b)?.slack ?? 99));
            for (const code of order) {
              const pick = tryPick(code, need, true);
              if (pick) return { kind: 'put', pick };
            }
            return { kind: 'ask' };
          });
      const shown = action.kind === 'put' ? [action.pick.code, ...left.filter((c) => c !== action.pick.code)] : covered ? [] : left;
      // 놓치면 밀림: 졸업 내비가 여유 0(1년 밀림) 또는 이미 늦음으로 센 이 이수구분의 과목
      const late = missing.some((c) => nodeOf.get(c)?.late || nodeOf.get(c)?.oneYear);
      add({
        id: `major:${unit.unitId}:${category}`,
        kind: 'major',
        unitName: unit.unitName,
        category,
        amount,
        courses: shown,
        reason: majorReason(unit, version, category, area, action.kind === 'put' ? [action.pick.code] : missing.filter((c) => (covered ? planned.has(c) : !planned.has(c)))),
        action,
        urgency: late ? 'delay' : move ? 'apply' : 'rest',
      });
    }
  };
  report.slots.forEach((slot, i) => major(slot, projected.slots.find((x) => x.unitId === slot.unitId), bundle.slots[i].version, slot.role as Area));
  report.additions.forEach((a: AdditionReport) => {
    if (a.remaining <= 0) return;
    counting = `addition:${a.unitId}`;
    const version = bundle.additions.find((x) => x.unit.id === a.unitId)?.version;
    const after = projected.additions.find((x) => x.unitId === a.unitId);
    const covered = !!after && after.remaining <= 0;
    const inUnit = (code: string) => !!version && !!versionIn(version, code);
    const need: Need = { area: 'minor' };
    const missing = a.missingRequired;
    const left = missing.filter((c) => !planned.has(c));
    const action =
      a.type === 'minor'
        ? resolve(covered, need, inUnit, () => {
            for (const code of left) {
              const pick = tryPick(code, need, true);
              if (pick) return { kind: 'put', pick };
            }
            return pickOrAsk(candidates(need, inUnit));
          })
        : ({ kind: covered ? 'view' : 'ask', ...(covered ? { terms: [...new Set(futureItems.flatMap(({ term, item }) => (item.kind === 'course' && inUnit(item.code) ? [term] : [])))] } : {}) } as GapAction);
    add({ id: `addition:${a.unitId}`, kind: 'major', unitName: a.unitName, amount: a.remaining, courses: action.kind === 'put' ? [action.pick.code] : covered ? [] : left, action });
  });

  // ---------- 교양 ----------
  const detail = report.liberalDetail;
  const after = projected.liberalDetail;
  let liberalShown = 0;
  for (const g of detail?.required ?? []) {
    if (g.done) continue;
    counting = `liberal:${g.label}`;
    const covered = !!after?.required.find((x) => x.label === g.label)?.done;
    const options = new Set(g.options);
    const action = resolve(covered, { area: 'liberal' }, (c) => options.has(c), () => pickOrAsk(candidates({ area: 'liberal' }, (c) => options.has(c))));
    const node = nav.nodes.find((n) => n.group === g.label);
    const amount = Math.max(0, g.credits - g.earned);
    liberalShown += amount;
    add({ id: `liberal:${g.label}`, kind: 'liberal-group', unitName: g.label, amount, action, urgency: node?.late || node?.oneYear ? 'delay' : 'rest' });
  }
  const dist = detail?.distribution;
  if (dist && (dist.needAreas > 0 || dist.needCredits > 0)) {
    const open = dist.areas.filter((a) => !a.done).map((a) => a.name);
    const d = after?.distribution;
    const covered = !!d && d.needAreas === 0 && d.needCredits === 0;
    const areaOf = (code: string) => cur.catalog.get(code)?.liberalArea;
    const names = new Set(dist.areas.map((a) => a.name));
    const inOpen = (code: string) => (dist.needAreas > 0 ? open.includes(areaOf(code) ?? '') : names.has(areaOf(code) ?? ''));
    const amount = Math.max(dist.needCredits, 0);
    counting = 'liberal:areas';
    liberalShown += amount;
    add({
      id: 'liberal:areas',
      kind: 'liberal-area',
      amount,
      areas: dist.needAreas,
      reason: dist.needAreas > 0 && open.length > 0 ? { kind: 'areas', names: open } : null,
      action: resolve(covered, { area: 'liberal' }, inOpen, () => pickOrAsk(candidates({ area: 'liberal' }, inOpen))),
    });
  }
  const liberalLeft = Math.max(0, report.liberal.required - report.liberal.earned);
  counting = 'liberal:credits';
  if (liberalLeft > liberalShown)
    add({
      id: 'liberal:credits',
      kind: 'liberal',
      amount: liberalLeft - liberalShown,
      action: resolve(projected.liberal.earned >= projected.liberal.required, { area: 'liberal' }, undefined, () => pickOrAsk(candidates({ area: 'liberal' }))),
    });

  // ---------- 일반선택 · 총 학점 ----------
  const freeLeft = Math.max(0, report.free.required - report.free.earned);
  const sum = report.slots.reduce((a, x) => a + x.remaining, 0) + Math.max(liberalLeft, liberalShown) + freeLeft;
  counting = 'free';
  if (freeLeft > 0)
    add({ id: 'free', kind: 'free', amount: freeLeft, action: resolve(projected.free.earned >= projected.free.required, { area: 'free' }, undefined, () => pickOrAsk(candidates({ area: 'free' }))) });
  const totalLeft = Math.max(0, report.total.required - report.total.earned);
  counting = 'total';
  if (totalLeft > sum)
    add({ id: 'total', kind: 'total', amount: totalLeft - sum, action: resolve(projected.total.earned >= projected.total.required, { area: 'free' }, undefined, () => pickOrAsk(candidates({ area: 'free' }))) });

  // ---------- 비교과 · 평점 · 졸업시험 ----------
  const ex = report.extracurricular;
  if (ex.remaining > 0) add({ id: 'points', kind: 'points', amount: ex.remaining, reason: { kind: 'point-cap', cap: ex.perTermCap, terms: ex.minTermsNeeded }, action: { kind: 'activities' }, urgency: 'apply' });
  if (report.gpa.ok === false) add({ id: 'gpa', kind: 'gpa', amount: report.gpa.min, action: { kind: 'ask' } });
  if (bundle.common.manualChecks.length > 0) add({ id: 'exam', kind: 'exam', amount: 0, action: { kind: 'ask' } });

  const U = { delay: 0, apply: 1, rest: 2 } as const;
  // 같은 급함 안에서는 아직 로드맵이 채우지 못한 것 → 과목을 골라야 하는 것 → 이미 계획한 것 → 학교에 물을 것
  const A: Record<GapAction['kind'], number> = { put: 0, pick: 1, reassign: 1, activities: 1, view: 2, ask: 3 };
  const rank = (g: RequirementGap) => U[g.urgency] * 10 + A[g.action.kind] + (g.kind === 'exam' ? 5 : 0);
  return gaps.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i).map((x) => x.g);
}

/** 넣은 뒤 달라진 값(졸업 학기, 계획을 다 마쳐도 모자란 학점). 달라지지 않았으면 null */
export interface GapEffect {
  term: { before: number; after: number } | null;
  credits: { before: number; after: number } | null;
}
export function gapEffect(student: Student, before: Roadmap, after: Roadmap, cur: Curriculum): GapEffect | null {
  const [a, b] = [criticalPath(student, before, cur), criticalPath(student, after, cur)];
  const term = a.graduation.term !== b.graduation.term ? { before: a.graduation.term, after: b.graduation.term } : null;
  const [x, y] = [a.check.shortfall?.credits ?? 0, b.check.shortfall?.credits ?? 0];
  const credits = x !== y ? { before: x, after: y } : null;
  return term || credits ? { term, credits } : null;
}
