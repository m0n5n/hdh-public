// 로드맵 달성률: 계획한 것을 실제로 얼마나 했는지 보여 주는 숫자들.
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { evaluate, hasPassed, passedCodes } from '../engine/evaluate';
import { withCombination } from './check';
import type { PlanItem, Roadmap } from './schema';

export interface Ratio {
  done: number;
  total: number;
  /** 0~100. total이 0이면 null */
  percent: number | null;
}
const ratio = (done: number, total: number): Ratio => ({ done, total, percent: total > 0 ? Math.round((done / total) * 100) : null });

export interface RoadmapProgress {
  /** 지난 학기까지 계획한 것 가운데 실제로 한 것(계획 달성률) */
  kept: Ratio;
  /** 로드맵 전체 항목 가운데 마친 것(전체 진행률) */
  overall: Ratio;
  /** 졸업 학점 */
  credits: Ratio;
  /** 비교과포인트 */
  points: Ratio;
  /** 이번 학기: 계획한 과목 가운데 수강신청까지 한 과목 */
  thisTermCourses: Ratio;
  /** 이번 학기: 계획한 비교과포인트 가운데 마친 포인트 */
  thisTermPoints: Ratio;
}

export function roadmapProgress(student: Student, roadmap: Roadmap, cur: Curriculum): RoadmapProgress {
  const s = withCombination(student, roadmap);
  const report = evaluate(cur, selectBundle(cur, s), s);
  const passed = passedCodes(cur, s);
  const isDone = (item: PlanItem): boolean => (item.kind === 'course' ? hasPassed(cur, passed, item.code) : item.kind !== 'credits' && item.status === 'done');
  const countable = (item: PlanItem): boolean => item.kind !== 'credits' && item.status !== 'dropped';

  const all = roadmap.terms.flatMap((t) => t.items.filter(countable).map((item) => ({ term: t.term, item })));
  const past = all.filter((x) => x.term <= s.completedTerms);
  const now = all.filter((x) => x.term === s.completedTerms + 1);
  const nowCourses = now.filter((x) => x.item.kind === 'course');
  const nowActivities = now.flatMap((x) => (x.item.kind === 'activity' ? [x.item] : []));

  return {
    kept: ratio(past.filter((x) => isDone(x.item)).length, past.length),
    overall: ratio(all.filter((x) => isDone(x.item)).length, all.length),
    credits: ratio(Math.min(report.total.earned, report.total.required), report.total.required),
    points: ratio(Math.min(report.extracurricular.earned, report.extracurricular.target), report.extracurricular.target),
    thisTermCourses: ratio(nowCourses.filter((x) => x.item.kind === 'course' && (x.item.status === 'enrolled' || x.item.status === 'done')).length, nowCourses.length),
    thisTermPoints: ratio(nowActivities.filter((a) => a.status === 'done').reduce((sum, a) => sum + a.points, 0), nowActivities.reduce((sum, a) => sum + a.points, 0)),
  };
}
