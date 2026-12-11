// 학생의 트랙(전공), 희망 직무, 부족한 역량에 맞춰 비교과 프로그램을 고른다.
// 점수는 정해진 규칙으로만 매긴다(같은 입력이면 같은 순서). 이유는 종류와 값으로만 돌려주고 문장은 화면 쪽에서 만든다.
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import type { ExCatalog } from './load';
import type { ExProgram } from './schema';

export type RecommendReason =
  /** 내 트랙·학과·부전공·마이크로디그리와 이어진 프로그램 */
  | { kind: 'unit'; unit: string }
  /** 내 전공의 키워드와 겹침 */
  | { kind: 'keyword'; keywords: string[] }
  /** 희망 직무에 들어 있는 낱말과 겹침 */
  | { kind: 'job'; keywords: string[] }
  /** 내가 가장 적게 쌓은 역량을 채움 */
  | { kind: 'competency'; competencies: string[] };

export interface Recommendation {
  program: ExProgram;
  score: number;
  reasons: RecommendReason[];
}

/** 추천에 쓰는 학생 정보 */
export interface RecommendContext {
  /** 지금(또는 시뮬레이션하는) 조합의 단위 id: 제1·제2트랙, 부전공, 마이크로디그리 */
  units: string[];
  /** 그 단위들의 키워드 */
  keywords: string[];
  targetJob?: string;
  /** 가장 적게 쌓은 역량 id(적은 순) */
  weakCompetencies: string[];
  /** 이미 마친 프로그램 id */
  completed: ReadonlySet<string>;
}

export const SCORE = {
  /** 내 단위와 이어진 프로그램 */
  unit: 5,
  /** 전공 키워드 하나가 겹칠 때마다(최대 keywordMax) */
  keyword: 2,
  keywordMax: 4,
  /** 희망 직무와 처음 겹칠 때, 더 겹칠 때마다(최대 jobMax) */
  job: 3,
  jobExtra: 1,
  jobMax: 5,
  /** 부족한 역량 하나를 채울 때마다 */
  competency: 2,
} as const;

/** 부족한 역량으로 보는 개수 */
export const WEAK_COMPETENCY_COUNT = 2;

/** 가장 적게 쌓은 역량. 역량별 점수가 없으면 빈 배열. 같은 점수면 학교가 정한 순서대로 */
export function weakestCompetencies(catalog: ExCatalog, points: Record<string, number> | undefined, n = WEAK_COMPETENCY_COUNT): string[] {
  if (!points) return [];
  return catalog.competencies
    .map((c, i) => ({ id: c.id, points: points[c.id] ?? 0, i }))
    .sort((a, b) => a.points - b.points || a.i - b.i)
    .slice(0, n)
    .map((c) => c.id);
}

export function contextOf(student: Student, cur: Curriculum, catalog: ExCatalog): RecommendContext {
  const units = [student.slots.primary, student.slots.secondary, student.slots.minor, ...student.additions.map((a) => a.unit)].filter((u): u is string => !!u);
  const unique = [...new Set(units)];
  return {
    units: unique,
    keywords: [...new Set(unique.flatMap((u) => cur.units.get(u)?.keywords ?? []))],
    targetJob: student.targetJob,
    weakCompetencies: weakestCompetencies(catalog, student.competencyPoints),
    completed: new Set(student.completedPrograms),
  };
}

/** 그 학기(1·2학기)와 학년에 참여할 수 있는지 */
export function isEligible(p: ExProgram, semester: 1 | 2, grade: number): boolean {
  return p.offered.includes(semester) && grade >= p.grades.from && grade <= p.grades.to;
}

/** 학년(1~4). 9학기 이상은 4학년으로 본다 */
export const gradeOf = (term: number): number => Math.min(4, Math.max(1, Math.ceil(term / 2)));

function scoreOf(p: ExProgram, ctx: RecommendContext): Recommendation {
  const reasons: RecommendReason[] = [];
  let score = 0;
  const unit = ctx.units.find((u) => p.units.includes(u));
  if (unit) {
    score += SCORE.unit;
    reasons.push({ kind: 'unit', unit });
  }
  const shared = p.keywords.filter((k) => ctx.keywords.includes(k));
  if (shared.length > 0) {
    score += Math.min(SCORE.keywordMax, shared.length * SCORE.keyword);
    reasons.push({ kind: 'keyword', keywords: shared });
  }
  const job = ctx.targetJob?.toLowerCase() ?? '';
  const inJob = job ? p.keywords.filter((k) => job.includes(k.toLowerCase())) : [];
  if (inJob.length > 0) {
    score += Math.min(SCORE.jobMax, SCORE.job + (inJob.length - 1) * SCORE.jobExtra);
    reasons.push({ kind: 'job', keywords: inJob });
  }
  const weak = ctx.weakCompetencies.filter((c) => p.competencies.includes(c));
  if (weak.length > 0) {
    score += weak.length * SCORE.competency;
    reasons.push({ kind: 'competency', competencies: weak });
  }
  return { program: p, score, reasons };
}

/**
 * 참여할 수 있는 모든 프로그램을 점수 순으로 돌려준다(점수 0도 뒤에 넣는다).
 * 이미 마친 프로그램은 다시 해도 포인트를 받는 경우(repeatable)만 남긴다.
 * 포인트가 0인 프로그램과 외국인 유학생 대상 프로그램은 뺀다.
 * 같은 점수면 포인트가 큰 것, 그다음 파일에 적힌 순서.
 */
export function rankPrograms(catalog: ExCatalog, ctx: RecommendContext): Recommendation[] {
  return catalog.programs
    .map((p, i) => ({ r: scoreOf(p, ctx), i }))
    .filter(({ r }) => r.program.points > 0 && !r.program.international && (r.program.repeatable || !ctx.completed.has(r.program.id)))
    .sort((a, b) => b.r.score - a.r.score || b.r.program.points - a.r.program.points || a.i - b.i)
    .map(({ r }) => r);
}
