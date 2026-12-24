'use client';

// 홈의 로드맵 요약(RM-3): 목표와 진단 요약 한 줄. 누르면 진로 로드맵(목표 → 지도 → 진단)으로 간다.
// 졸업 시기는 적지 않는다(홈 맨 위 "내 졸업 계획"이 이미 말한다, D-016 같은 숫자는 한 번). 값은 로드맵 화면과 같은 함수(roadmapGoal, 점검판 기준의 진단)로 만든다.
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { careerPackage, goalLinks, roadmapGoal } from '@/lib/career';
import { usePackageData } from '@/features/career/usePackageData';
import { JOB_OF, cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { buildCheckPanel } from '../checkPanel';
import { prepLine } from '../goal';
import { reviewSummary } from '../review';

const b = ko.roadmapSheet.brief;

export function RoadmapBrief() {
  const { student, studentId, representative, me, go } = useApp();
  // 목표 준비 자료는 홈을 그린 뒤에 받는다(졸업 시기가 먼저 보이게)
  const { data, failed } = usePackageData();
  const view = useMemo(() => {
    const goal = roadmapGoal(representative, JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined));
    const name = goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null;
    if (goal.kind === 'job' && !data) return { title: b.goal(goal.job.name), sub: failed ? null : ko.roadmapGoal.prepLoading };
    const panel = buildCheckPanel({ student, roadmap: representative, cur });
    // 로드맵 화면의 진단과 같은 항목 수가 되게 목표 준비도 함께 넣는다
    const links = goal.kind === 'job' && data ? goalLinks(careerPackage(goal.job, student, representative, data), representative) : null;
    const review = panel.check.combinationError ? null : reviewSummary({ student, roadmap: panel.roadmap, cur, check: panel.check, links });
    // AC-1: 목표 준비는 로드맵 머리와 같은 세 숫자(전체 = 마침 + 로드맵에 있음 + 없음)
    const prep = links && links.total > 0 ? prepLine(links) : null;
    return { title: name ? b.goal(name) : student.completedTerms === 0 ? b.pickGoal : b.noGoal, sub: prep ?? (review ? b.review(review.summary) : null) };
  }, [student, studentId, representative, me, data, failed]);
  // AC-2: 홈 결론 카드 안의 한 줄(따로 띠를 두지 않는다)
  return (
    <button type="button" data-roadmap-brief onClick={() => go('roadmap')} className="hdh-press mt-2 flex min-h-[44px] w-full flex-wrap items-center gap-x-2 border-t border-line pt-2 text-left text-caption">
      <Icon name="roadmap" size={16} className="flex-none text-blue" />
      <span className="font-bold text-deep">{view.title}</span>
      {view.sub && <span className="text-muted">{view.sub}</span>}
      <span className="ml-auto inline-flex flex-none items-center gap-1 font-bold text-blue">
        <span className="sr-only">{b.open}</span>
        <Icon name="chevron-right" size={16} />
      </span>
    </button>
  );
}
