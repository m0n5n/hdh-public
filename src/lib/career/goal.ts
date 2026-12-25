// 로드맵의 목표(RM-1): 목표 직무 패키지(careerPackage)의 과목·자격증·비교과 가운데 무엇을 했고, 무엇이 로드맵에 있고, 무엇이 빠졌는지 센다.
// 직무와 항목의 연결은 진로 목표 패키지가 학교 자료에서 고른 것만 쓴다(없으면 빈 목록 = "연결 자료 없음"). 문장은 만들지 않는다.
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import type { CertCatalog } from '../certifications';
import { checkRoadmap, loadSharedRoadmaps, type PlanItem, type Roadmap, type SharedRoadmap } from '../roadmap';
import { jobById, loadJobs, placePackage, type CareerPackage, type Job, type PackageData, type PackagePlan, type PlaceContext } from './index';

/** 학생이 목표를 비웠을 때 로드맵에 적는 값 */
export const NO_GOAL = 'none';

export type RoadmapGoal =
  /** 대응표에 있는 직무나 책자 진로: 과목·자격증·비교과와 이을 수 있다 */
  | { kind: 'job'; job: Job }
  /** 학생이 적은 글자뿐인 목표(대응표에 없음): 연결 자료 없음 */
  | { kind: 'text'; text: string }
  | { kind: 'none' };

/**
 * 로드맵의 목표. goalJobId가 있으면 그 직무, 없으면(옛 데이터) fallbackJobId(체험 학생의 희망 직무, 내 정보의 목표 직무),
 * 그것도 없으면 학생이 적은 희망 진로 글자(targetJob), 다 없거나 학생이 비웠으면(NO_GOAL) 목표 없음
 */
export function roadmapGoal(roadmap: Pick<Roadmap, 'goalJobId' | 'targetJob'>, fallbackJobId?: string, jobs: readonly Job[] = loadJobs()): RoadmapGoal {
  if (roadmap.goalJobId === NO_GOAL) return { kind: 'none' };
  const job = jobById(roadmap.goalJobId ?? fallbackJobId, jobs);
  if (job) return { kind: 'job', job };
  const text = roadmap.targetJob?.trim();
  return text ? { kind: 'text', text } : { kind: 'none' };
}

export type GoalState = 'done' | 'planned' | 'missing';
export interface GoalItem {
  kind: 'course' | 'cert' | 'program';
  /** 과목 코드, 자격증 id, 비교과 프로그램 id */
  key: string;
  name: string;
  state: GoalState;
}

export interface GoalLinks {
  items: GoalItem[];
  total: number;
  done: number;
  planned: number;
  missing: number;
}

const live = (i: PlanItem) => i.kind === 'credits' || i.status !== 'dropped';
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** 로드맵 항목이 목표 패키지의 어느 항목인지(없으면 null). 과목은 코드, 비교과는 프로그램 id나 같은 이름, 자격증은 교외활동 이름에 자격증 이름이 들어 있을 때 */
export function goalItemOf(item: PlanItem, pkg: Pick<CareerPackage, 'courses' | 'certs' | 'programs'>): { kind: GoalItem['kind']; key: string } | null {
  if (item.kind === 'course') return pkg.courses.some((c) => c.code === item.code) ? { kind: 'course', key: item.code } : null;
  if (item.kind === 'activity') {
    const p = pkg.programs.find((x) => (item.programId ? x.id === item.programId : norm(x.name) === norm(item.name)));
    return p ? { kind: 'program', key: p.id } : null;
  }
  if (item.kind === 'external') {
    const c = pkg.certs.find((x) => norm(item.name).includes(norm(x.name)));
    return c ? { kind: 'cert', key: c.id } : null;
  }
  return null;
}

/**
 * 목표 준비 정도: 패키지의 과목(이수함 = 했어요), 자격증(로드맵 교외활동이 "마침"이면 했어요), 비교과(이수한 프로그램이면 했어요)마다
 * 했어요 · 로드맵에 있어요 · 빠졌어요. 접은(dropped) 항목은 로드맵에 없는 것으로 본다
 */
export function goalLinks(pkg: Pick<CareerPackage, 'courses' | 'certs' | 'programs'>, roadmap: Pick<Roadmap, 'terms'> | null): GoalLinks {
  // 로드맵에 있는 패키지 항목: 교과 밖 항목이 "마침"이면 done
  const inPlan = new Map<string, 'planned' | 'done'>();
  for (const t of roadmap?.terms ?? []) {
    for (const i of t.items) {
      if (!live(i)) continue;
      const hit = goalItemOf(i, pkg);
      if (!hit) continue;
      const id = `${hit.kind}:${hit.key}`;
      const done = (i.kind === 'activity' || i.kind === 'external') && i.status === 'done';
      inPlan.set(id, done || inPlan.get(id) === 'done' ? 'done' : 'planned');
    }
  }
  const items: GoalItem[] = [
    ...pkg.courses.map((c): GoalItem => ({ kind: 'course', key: c.code, name: c.name, state: c.passed ? 'done' : c.planned || inPlan.has(`course:${c.code}`) ? 'planned' : 'missing' })),
    ...pkg.certs.map((c): GoalItem => ({ kind: 'cert', key: c.id, name: c.name, state: inPlan.get(`cert:${c.id}`) ?? 'missing' })),
    ...pkg.programs.map((p): GoalItem => ({ kind: 'program', key: p.id, name: p.name, state: p.done ? 'done' : (inPlan.get(`program:${p.id}`) ?? 'missing') })),
  ];
  const count = (s: GoalState) => items.filter((i) => i.state === s).length;
  return { items, total: items.length, done: count('done'), planned: count('planned'), missing: count('missing') };
}

export interface GoalFit {
  /** 목표 패키지를 놓아 본 안(lib/career placePackage: 열리는 학기·선수과목·학기 한도·시험 일정·비교과 한도). 원본은 바꾸지 않는다 */
  plan: PackagePlan;
  /** 지금 로드맵과 놓아 본 안의 졸업 학기(로드맵 점검 결과) */
  before: { term: number; complete: boolean };
  after: { term: number; complete: boolean };
  /** 놓아 본 안이 졸업을 늦추는 학기 수(0이면 그대로). 받아들이기 전에 먼저 알린다 */
  delayedTerms: number;
  /** 바뀌는 학기(지도에 표시) */
  terms: number[];
}

/**
 * "이 목표에 맞춰 로드맵 정리하기"(RM-2): 목표 데이터의 과목·자격증·비교과를 지도에 놓아 본 안과, 그 안의 졸업 시기를 지금과 견준 값.
 * 놓는 규칙은 진로 목표 패키지 담기(placePackage)와 같고(자동 배치기와 같은 배치 함수: earliestTermFor·addProgramToRoadmap), 졸업 시기는 checkRoadmap으로 센다.
 */
export function fitGoal(pkg: CareerPackage, student: Student, roadmap: Roadmap, data: PackageData & { certs: CertCatalog }, ctx: PlaceContext, cur: Curriculum): GoalFit {
  const plan = placePackage(pkg, student, roadmap, data, ctx);
  const b = checkRoadmap(student, roadmap, cur);
  const a = plan.added > 0 ? checkRoadmap(student, plan.roadmap, cur) : b;
  const terms = [...new Set(plan.placements.flatMap((p) => (p.term !== null ? [p.term] : [])))].sort((x, y) => x - y);
  return {
    plan,
    before: { term: b.graduationTerm, complete: b.complete },
    after: { term: a.graduationTerm, complete: a.complete },
    delayedTerms: Math.max(0, a.graduationTerm - b.graduationTerm),
    terms,
  };
}

/** 졸업 후 5년 초안의 한 줄. 자료에 있는 것만: 선배·추천 로드맵의 졸업 후 계획(원문 그대로), 목표 패키지의 자격증·가까운 대학원 학과 이름 */
export type AfterDraftLine =
  /** 선배·추천 로드맵에 적힌 문장 그대로 */
  | { year: number; kind: 'shared'; text: string; origin: SharedRoadmap['origin']['type']; sourceTitle: string }
  /** 목표 패키지의 자격증(이름만 자료에서, 문장은 화면이 만든다) */
  | { year: number; kind: 'cert'; name: string }
  /** 가까운 대학원 학과(이름만 자료에서) */
  | { year: number; kind: 'grad'; name: string };

export interface AfterDraft {
  lines: AfterDraftLine[];
  /** 자료가 하나도 없으면 true: 화면은 예시 문장 틀(빈칸 채우기)만 준다 */
  empty: boolean;
}

/**
 * 졸업 후 5년 초안(RM-2). 목표 직무와 이어지는 선배·추천 로드맵(희망 진로·키워드에 직무의 찾는 낱말이 있는 것)의 졸업 후 계획을 연차별로 한 줄씩(졸업 동문 → 학과 추천 → 재학생, 가져간 수 순),
 * 선배 자료가 없는 연차에 아직 준비하지 않은 자격증(2년 차부터)과 가까운 대학원 학과(남은 가장 이른 연차)를 둔다. 취업처·연봉 같은 값은 만들지 않는다.
 */
export function afterDraft(job: Job, pkg: Pick<CareerPackage, 'certs' | 'grad'>, links: Pick<GoalLinks, 'items'> | null, shared: readonly SharedRoadmap[] = loadSharedRoadmaps()): AfterDraft {
  const words = [...job.keywords, ...job.careerWords].map(norm);
  const rank: Record<SharedRoadmap['origin']['type'], number> = { alumni: 0, recommended: 1, student: 2, self: 3 };
  const matched = shared
    .filter((r) => r.afterGraduation.length > 0)
    .map((r) => ({ r, hits: words.filter((w) => norm([r.targetJob ?? '', ...r.keywords].join(' ')).includes(w)).length, same: norm(r.targetJob ?? '') === norm(job.name) }))
    .filter((x) => x.same || x.hits >= 2)
    .sort((a, b) => Number(b.same) - Number(a.same) || rank[a.r.origin.type] - rank[b.r.origin.type] || b.hits - a.hits || a.r.title.localeCompare(b.r.title, 'ko'));
  const lines: AfterDraftLine[] = [];
  const taken = new Set<number>();
  for (const { r } of matched) {
    for (const a of r.afterGraduation) {
      if (taken.has(a.year) || !a.text.trim()) continue;
      taken.add(a.year);
      lines.push({ year: a.year, kind: 'shared', text: a.text, origin: r.origin.type, sourceTitle: r.title });
    }
  }
  const free = (from: number) => [1, 2, 3, 4, 5].find((y) => y >= from && !taken.has(y)) ?? null;
  const prepared = new Set((links?.items ?? []).filter((i) => i.kind === 'cert' && i.state !== 'missing').map((i) => i.key));
  const cert = pkg.certs.find((c) => !prepared.has(c.id));
  const certYear = cert ? free(2) : null;
  if (cert && certYear !== null) {
    taken.add(certYear);
    lines.push({ year: certYear, kind: 'cert', name: cert.name });
  }
  const grad = pkg.grad[0];
  const gradYear = grad ? free(3) : null;
  if (grad && gradYear !== null) {
    taken.add(gradYear);
    lines.push({ year: gradYear, kind: 'grad', name: grad.name });
  }
  lines.sort((a, b) => a.year - b.year);
  return { lines, empty: lines.length === 0 };
}
