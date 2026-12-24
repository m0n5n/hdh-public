// 자동 배치(P-1)의 기준 만들기와 "이 계획을 내 로드맵으로".
// 기준 학생은 트랙 바꾸면?·졸업 전망(graduationOutlook)과 같은 가정이다: 이번 학기 수강 중 과목을 마쳤다고 보고(성적 P),
// 바꾸면 일반선택으로 들은 새 전공 과목을 새 전공 학점으로 옮긴다(changedStudent). 그래서 시작 숫자(남은 학점·남은 전공)가 졸업 전망과 같다.
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { autoPlan, mergeTerms, pickPlan, planOnce, type AutoPlan, type AutoPlanOptions, type AutoPlanResult, type ShownPlan } from '../roadmap/auto-plan';
import { checkRoadmap } from '../roadmap/check';
import { inProgressOf, withInProgress } from '../roadmap/inprogress';
import { rebaseRoadmap } from '../roadmap/rebase';
import { regularTerms } from '../roadmap/regular';
import type { PlanItem, Roadmap } from '../roadmap/schema';
import { changedStudent, plannedRequest, type ChangeRequest } from './index';

export type AutoBasisId = 'now' | 'change';

export interface AutoBasis {
  id: AutoBasisId;
  /** change일 때 바꾸기 요청 */
  request: ChangeRequest | null;
  /** 기준을 적용한 학생(수강 중 과목을 마친 뒤) */
  student: Student;
}

/** 자동 배치 기준 두 개: 지금 조합, 바꾸려는 계획(plannedChange)이 있으면 그 조합. request를 주면 그것을 "바꾸면" 기준으로 쓴다 */
export function autoBases(student: Student, roadmap: Roadmap, cur: Curriculum, request: ChangeRequest | null = plannedRequest(student)): AutoBasis[] {
  const done = withInProgress(student, inProgressOf(student, roadmap), cur);
  const out: AutoBasis[] = [{ id: 'now', request: null, student: done }];
  if (request && cur.units.has(request.unit)) out.push({ id: 'change', request, student: changedStudent(done, request, cur) });
  return out;
}

/** 앞으로 학기의 교과 밖 항목(비교과·학사제도·교외활동): 자동 배치 판정과 로드맵으로 옮길 때 그대로 둔다 */
export function keptItems(student: Pick<Student, 'completedTerms'>, roadmap: Roadmap) {
  return roadmap.terms
    .filter((t) => t.term > student.completedTerms)
    .map((t) => ({ term: t.term, goal: t.goal, items: t.items.filter((i) => i.kind === 'activity' || i.kind === 'program' || i.kind === 'external') }))
    .filter((t) => t.items.length > 0 || t.goal);
}

/** 기준 하나로 자동 배치. 목표 학기 기본은 정규 마지막 학기(regularTerms.target) */
export function autoPlanFor(student: Student, roadmap: Roadmap, basis: AutoBasis, cur: Curriculum, opts: AutoPlanOptions = {}): AutoPlanResult {
  // 목표 학기를 고르지 않았으면 넘기지 않는다: 자동 배치의 기본 목표(정규 마지막 학기, 넘겼으면 다음 학기)가 regularTerms.target과 같고,
  // 고른 것과 기본값을 구별해야 다 채운 학생에게 9학기 졸업이라고 하지 않는다(#79)
  const result = autoPlan(basis.student, cur, { keep: keptItems(student, roadmap), ...opts });
  const fix = (plan: AutoPlan) => withPlannedPoints(student, roadmap, basis, plan, cur);
  return { main: fix(result.main), alternatives: result.alternatives ? { extras: fix(result.alternatives.extras), later: fix(result.alternatives.later) } : null };
}

/**
 * 비교과 판정을 원래 학생·로드맵으로 다시 센다(#77). 기준 학생은 이번 학기 수강 중 과목을 마친 것으로 보아 이번 학기가 "지난 학기"가 되는데,
 * 이번 학기에 계획한 비교과 포인트는 아직 학생 기록에 없어 자동 배치의 점검에서 빠진다(#han: 이번 학기 155점이 빠져 110점 부족으로 보였다).
 * 계획을 로드맵에 옮긴 뒤(adoptAutoPlan) 원래 학생으로 점검한 값이 홈·졸업 내비가 보는 값과 같다.
 */
function withPlannedPoints(student: Student, roadmap: Roadmap, basis: AutoBasis, plan: AutoPlan, cur: Curriculum): AutoPlan {
  if (plan.combinationError || basis.student.completedTerms === student.completedTerms) return plan;
  const points = checkRoadmap(student, adoptAutoPlan(student, roadmap, basis, plan, cur), cur).shortfall?.points;
  if (points === undefined || points === plan.verdict.points) return plan;
  const unmet = plan.unmet.filter((u) => u.kind !== 'points');
  return { ...plan, unmet: points > 0 ? [...unmet, { kind: 'points', points }] : unmet, verdict: { ...plan.verdict, points } };
}

/**
 * "이 계획을 내 로드맵으로": 지금 로드맵의 조합을 기준 조합으로 바꾸고(이번 학기 수강 중 과목은 새 과목표에 맞춰 자리를 옮김),
 * 자동 배치한 학기부터는 교과·학점 칸·직접 입력 칸을 계획으로 바꾼다. 비교과·학사제도·교외활동과 학기 목표, 지난 학기와 이번 학기 수강 중 항목은 그대로.
 * 원본은 바꾸지 않는다. 되돌리기용 판은 화면이 비교함에 남긴다(lib/compare adoptVariant와 같은 방식).
 */
export function adoptAutoPlan(student: Student, current: Roadmap, basis: AutoBasis, plan: AutoPlan, cur: Curriculum): Roadmap {
  let base: Roadmap = current;
  const req = basis.request;
  if (req?.type === 'slot' && req.role !== 'minor') base = rebaseRoadmap(student, current, cur, req.role, req.unit).roadmap;
  else if (req?.type === 'slot') base = { ...current, slots: { ...current.slots, minor: req.unit } };
  else if (req) base = { ...current, additions: [...current.additions.filter((a) => a.unit !== req.unit), { type: req.addition, unit: req.unit }] };
  const isCourseLike = (i: PlanItem) => i.kind === 'course' || i.kind === 'credits' || i.kind === 'custom' || i.kind === 'overseas';
  const kept = base.terms.map((t) => (t.term >= plan.firstTerm ? { ...t, items: t.items.filter((i) => !isCourseLike(i)) } : t)).filter((t) => t.items.length > 0 || t.goal || t.term < plan.firstTerm);
  // "바꾸면" 기준은 일반선택으로 들은 새 전공 과목을 새 전공 학점으로 옮긴다고 본다(changedStudent). 로드맵 점검도 같은 가정으로 세도록 적어 둔다
  const reclassified = req ? movedRecords(student, basis.student) : [];
  const { reclassified: _old, ...rest } = base;
  void _old;
  return { ...rest, ...(reclassified.length > 0 ? { reclassified } : {}), terms: mergeTerms(plan.roadmapTerms, kept) };
}

/** 기준 학생에서 이수 자리가 일반선택 → 전공으로 바뀐 지난 기록(같은 학기·같은 과목) */
function movedRecords(student: Student, basisStudent: Student): NonNullable<Roadmap['reclassified']> {
  const after = new Map(basisStudent.records.map((r) => [`${r.term}|${r.code}`, r.area]));
  return student.records.flatMap((r) => {
    const area = after.get(`${r.term}|${r.code}`);
    return r.area === 'free' && area && area !== 'free' ? [{ term: r.term, code: r.code, area }] : [];
  });
}

/** 보일 안: 정한 조건대로 되면 그 안. 안 되면 조건을 덜 바꾸는 대안부터(한 학기 더 → 계절학기·학점교류·K-MOOC), 둘 다 안 되면 조건대로(T-1: 학생이 켜지 않은 계절학기를 기본 안에 넣지 않는다) */
export { pickPlan, type ShownPlan } from '../roadmap/auto-plan';

/** 계획 이름표(직접 입력 칸 이름). 화면 문구라 화면이 넘긴다 */
export type AutoLabels = NonNullable<AutoPlanOptions['labels']>;

export interface ReferencePlan {
  /** 홈·이수 현황·졸업 내비·로드맵이 함께 쓰는 기준 계획 */
  roadmap: Roadmap;
  /** mine: 학생이 고른 대표 로드맵, auto: 자동 배치 안(기본 조건, 지금 조합) */
  source: 'mine' | 'auto';
  /** auto일 때 보인 안 */
  shown: ShownPlan | null;
  /** auto일 때 자동 배치 결과(정규 학기 안에 되는지, 모자란 학점) */
  result: AutoPlanResult | null;
}

/**
 * 기준 계획(T-1 "답이 하나로"): 학생이 대표 로드맵을 고른 적이 있으면(chosen) 그 로드맵, 아니면 지금 조합·기본 조건(학기당 18학점, 계절학기 없음, 정규 마지막 학기 목표)의
 * 자동 배치 안을 로드맵으로 옮긴 것. id·제목·대표 표시는 원래 로드맵 그대로. 자동 배치가 학기를 하나도 못 채우면(조합 오류 등) 원래 로드맵.
 * prefer: 졸업에 꼭 필요한 과목 다음에 먼저 넣을 목표 과목(AE-2, 화면이 lib/career goalCourseCodes로 넘긴다). 모든 화면이 같은 값을 넘겨야 숫자가 같다
 */
export function referenceRoadmap(student: Student, roadmap: Roadmap, cur: Curriculum, labels?: AutoLabels, prefer: readonly string[] = []): ReferencePlan {
  if (roadmap.chosen) return { roadmap, source: 'mine', shown: null, result: null };
  const now = autoBases(student, roadmap, cur, null)[0];
  const result = autoPlanFor(student, roadmap, now, cur, { ...(labels ? { labels } : {}), ...(prefer.length > 0 ? { prefer: [...prefer] } : {}) });
  const { plan, shown } = pickPlan(result);
  if (plan.combinationError || plan.roadmapTerms.length === 0) return { roadmap, source: 'mine', shown: null, result: null };
  const next = adoptAutoPlan(student, roadmap, now, plan, cur);
  return { roadmap: { ...next, id: roadmap.id, title: roadmap.title, representative: roadmap.representative, chosen: false }, source: 'auto', shown, result };
}

/** 정규 마지막 학기에 졸업하는 방법 하나(엔진이 되는지 본 것). 차례: 계절학기 → 학기당 21학점 → 바꾸려는 계획 → 바꾸고 계절학기 */
export interface WayToTarget {
  /** 바꾸려는 계획(plannedChange)을 쓰면 그 단위 id */
  change: string | null;
  /** 계절학기에 들을 학점(0이면 안 씀) */
  seasonal: number;
  /** 학기당 학점 */
  termCredits: number;
  /** 기본 한도를 넘겨 성적 우수·학점이월 조건이 있는지 */
  extendedCap: boolean;
  graduation: AutoPlan['verdict']['graduation'];
}

export function wayToTarget(student: Student, roadmap: Roadmap, cur: Curriculum, request: ChangeRequest | null = plannedRequest(student)): WayToTarget | null {
  const bases = autoBases(student, roadmap, cur, request);
  const target = regularTerms(student, roadmap).target;
  const keep = keptItems(student, roadmap);
  const tries: { basis: AutoBasis; opts: AutoPlanOptions }[] = [];
  for (const basis of bases) {
    if (basis.id === 'change') tries.push({ basis, opts: {} });
    tries.push({ basis, opts: { extras: { seasonal: true } } }, { basis, opts: { termCredits: 21 } });
  }
  for (const t of tries) {
    const p = planOnce(t.basis.student, cur, { keep, ...t.opts, targetTerm: target });
    if (!p.verdict.ok || p.verdict.graduation.term > target) continue;
    return {
      change: t.basis.id === 'change' ? (t.basis.request?.unit ?? null) : null,
      seasonal: p.seasons.reduce((a, x) => a + x.credits, 0),
      termCredits: p.termCredits,
      extendedCap: p.extendedCap,
      graduation: p.verdict.graduation,
    };
  }
  return null;
}

/**
 * 바꾸기 하나로 남은 학기를 자동 배치한 로드맵(원본은 그대로, AN-4). 트랙 바꾸면?의 전 · 후 그림과 "내 로드맵으로 만들기"가 같은 결과를 쓴다.
 * 학생 값은 checkChange와 같게(이번 학기 수강 중 과목을 마쳤다고 보고) 만든다. 조합을 계산할 수 없으면 null
 */
export function changeRoadmap(student: Student, roadmap: Roadmap, request: ChangeRequest, cur: Curriculum, labels?: AutoLabels): { roadmap: Roadmap; plan: AutoPlan } | null {
  const done = withInProgress(student, inProgressOf(student, roadmap), cur);
  const basis: AutoBasis = { id: 'change', request, student: changedStudent(done, request, cur) };
  const { plan } = pickPlan(autoPlanFor(student, roadmap, basis, cur, labels ? { labels } : {}));
  return plan.combinationError ? null : { roadmap: adoptAutoPlan(student, roadmap, basis, plan, cur), plan };
}
