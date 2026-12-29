// 다른 사람의 로드맵(졸업 동문, 전공 추천, 다른 재학생)을 내 기준으로 바꿔 가져온다.
// 그대로 베끼지 않는다. 이미 들은 과목은 빼고, 내 학번 교육과정에 맞춰 남은 학기에 다시 넣는다.
import { BundleError, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { withCombination } from './check';
import { draftPlan, fillProgramPoints } from './draft';
import { assess } from '../engine/assess';
import type { PlanItem, PlanTerm, Roadmap } from './schema';

export interface AdoptResult {
  roadmap: Roadmap;
  /** 원본의 과목이 어떻게 처리됐는지 */
  courses: {
    /** 내 로드맵에 들어간 과목 */
    kept: string[];
    /** 이미 들어서 뺀 과목 */
    alreadyPassed: string[];
    /** 넣지 못한 과목(사전에 없거나, 남은 학기에 열리지 않거나, 선수과목이 풀리지 않음) */
    dropped: string[];
  };
}

/** 가져올 수 있는 로드맵(내 로드맵이든 공개 로드맵이든) */
export type AdoptSource = Pick<Roadmap, 'id' | 'title' | 'targetJob' | 'program' | 'slots' | 'additions' | 'terms' | 'afterGraduation' | 'origin' | 'goalJobId'>;

/** 가져올 수 없으면(내 학번에 그 전공의 교육과정이 없는 경우 등) BundleError를 던진다. */
export function adoptRoadmap(source: AdoptSource, me: Student, cur: Curriculum, newId: string): AdoptResult {
  const s = withCombination(me, source);
  const passed = passedCodes(cur, s);
  const sourceCourses = [...source.terms].sort((a, b) => a.term - b.term).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : [])));
  const alreadyPassed = sourceCourses.filter((c) => hasPassed(cur, passed, c));
  const wanted = sourceCourses.filter((c) => cur.catalog.has(c) && !hasPassed(cur, passed, c));

  const draft = draftPlan(s, cur, { prefer: wanted });
  if (draft.terms.length === 0 && wanted.length > 0) throw new BundleError('남은 학기에 넣을 수 있는 과목이 없어 가져오지 못했다.');
  const placed = new Set(draft.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : []))));

  // 비교과·학사제도·교외 활동은 원본의 학기에 그대로 두되, 이미 지난 학기 것은 다음 학기로 옮긴다.
  const next = s.completedTerms + 1;
  // 원본에 비교과 계획이 있으면 초안이 나눠 둔 비교과 칸은 빼고 원본 것을 쓴다.
  const sourceHasActivities = source.terms.some((t) => t.items.some((i) => i.kind === 'activity'));
  const terms = new Map<number, PlanTerm>(draft.terms.map((t) => [t.term, { ...t, items: sourceHasActivities ? t.items.filter((i) => i.kind !== 'activity') : t.items }]));
  for (const t of source.terms) {
    const extras: PlanItem[] = t.items.flatMap((i) => (i.kind === 'course' || i.kind === 'credits' ? [] : [{ ...i, status: 'planned' as const }]));
    if (extras.length === 0) continue;
    const term = Math.max(t.term, next);
    const target = terms.get(term) ?? { term, items: [] };
    target.items.push(...extras);
    if (t.term >= next && t.goal) target.goal = t.goal;
    terms.set(term, target);
  }

  // 원본의 비교과만으로 졸업 기준 포인트가 모자라면 남은 만큼을 내게 맞는 프로그램으로 학기에 나눠 더한다.
  const merged = [...terms.values()].sort((a, b) => a.term - b.term);
  const { report } = assess(s, cur);
  fillProgramPoints(merged, s, cur, report.extracurricular);

  return {
    roadmap: {
      id: newId,
      title: `${source.title} (가져옴)`.slice(0, 60),
      targetJob: source.targetJob,
      ...(source.goalJobId ? { goalJobId: source.goalJobId } : {}),
      program: source.program,
      slots: source.slots,
      additions: source.additions,
      afterGraduation: source.afterGraduation,
      terms: merged,
      representative: false,
      visibility: 'private',
      origin: { type: 'self', importedFrom: source.id, label: source.origin.label },
    },
    courses: { kept: wanted.filter((c) => placed.has(c)), alreadyPassed, dropped: sourceCourses.filter((c) => !placed.has(c) && !alreadyPassed.includes(c)) },
  };
}
