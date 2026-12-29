// 기록이 없는 학생이 이 조합과 진로로 1학년부터 다니는 4년 계획. 트랙 조합의 "4년 계획 만들기"와 운영 대시보드의 추천 로드맵이 같이 쓴다.
import { careerGoal } from '@/content/careerGoal';
import { ko } from '@/content/ko';
import { loadPackageData } from '@/features/career/usePackageData';
import { buildInitialRoadmap, cur } from '@/features/demo/data';
import { bookGoalId, jobById, withGoalJob } from '@/lib/career';
import { careerStartPlan } from '@/lib/career/startPlan';
import type { Student } from '@/lib/curriculum/schema';
import { pairRoadmap } from '@/lib/pairs';
import type { Roadmap } from '@/lib/roadmap';

/** goal: 책자 진로 이름. fallbackJobId: goal이 없을 때 지킬 이미 고른 직무 */
export async function freshCareerPlan(fresh: Student, goal: string | null, prefer: readonly string[], fallbackJobId?: string): Promise<Roadmap | null> {
  const student = goal ? { ...fresh, targetJob: goal } : fresh;
  const made = pairRoadmap(student, buildInitialRoadmap('me', student, []), student.slots.primary, student.slots.secondary ?? null, cur, { prefer, labels: ko.autoPlan.customName });
  if (!made) return null;
  // 진로와 맞는 비교과 · 자격증 준비 · 트랙선택까지 놓는다. 자료를 받지 못하면(인터넷 끊김) 과목 계획과 목표만으로 연다
  const base = goal ? withGoalJob(made.roadmap, bookGoalId(goal)) : made.roadmap;
  return loadPackageData()
    .then((data) => careerStartPlan(student, base, jobById(base.goalJobId ?? fallbackJobId), data, careerGoal))
    .catch(() => base);
}
