'use client';

// 홈이 보여 줄 목표 한 묶음(D-058): 목표 이름, 준비한 만큼, 로드맵에 아직 없는 준비. 값은 로드맵 화면과 같은 함수로 만든다.
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import { careerPackage, goalLinks, roadmapGoal, type GoalLinks } from '@/lib/career';
import { usePackageData } from '@/features/career/usePackageData';
import { JOB_OF, cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import type { HomeTodo } from '@/features/home/viewModel';
import { buildCheckPanel } from './checkPanel';
import { prepLine } from './goal';
import { reviewSummary } from './review';

const b = ko.roadmapSheet.brief;
/** 할 일의 id. 누르면 로드맵의 목표 시트를 연다 */
export const GOAL_PREP_TODO = 'goal-prep';

export interface GoalBrief {
  /** 목표 이름. 없으면 null */
  name: string | null;
  /** 목표 준비 한 줄. 아직 세는 중이거나 잇는 자료가 없으면 그 말 */
  sub: string | null;
  links: GoalLinks | null;
  /** 목표 준비를 세는 중. 막대 자리를 먼저 잡아 두어 글이 밀리지 않게 한다 */
  loading?: boolean;
}

export function useGoalBrief(): GoalBrief {
  const { student, studentId, representative, me } = useApp();
  // 목표 준비 자료는 홈을 그린 뒤에 받는다(졸업 시기가 먼저 보이게)
  const { data, failed } = usePackageData();
  return useMemo(() => {
    const goal = roadmapGoal(representative, JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined));
    const name = goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null;
    if (goal.kind === 'job' && !data) return { name, sub: failed ? null : ko.roadmapGoal.prepLoading, links: null, loading: !failed };
    // AC-1: 목표 준비는 로드맵 머리와 같은 세 숫자(전체 = 마침 + 로드맵에 있음 + 없음)
    const links = goal.kind === 'job' && data ? goalLinks(careerPackage(goal.job, student, representative, data), representative) : null;
    if (links && links.total > 0) return { name, sub: prepLine(links), links };
    if (!name) return { name, sub: b.noGoalSub, links: null };
    const panel = buildCheckPanel({ student, roadmap: representative, cur });
    const review = panel.check.combinationError ? null : reviewSummary({ student, roadmap: panel.roadmap, cur, check: panel.check, links });
    return { name, sub: review ? b.review(review.summary) : null, links };
  }, [student, studentId, representative, me, data, failed]);
}

/** 로드맵에 아직 없는 목표 준비를 할 일 한 줄로. 다 있거나 목표가 없으면 null */
export function goalPrepTodo(brief: GoalBrief): HomeTodo | null {
  const missing = brief.links?.items.filter((i) => i.state === 'missing') ?? [];
  if (missing.length === 0) return null;
  return { id: GOAL_PREP_TODO, title: b.missing(missing.length), reason: b.missingNames(missing.slice(0, 3).map((i) => i.name), missing.length), to: 'roadmap', urgent: false };
}
