'use client';

// 졸업 점검 시트(M-0, 여는 곳은 AM-2부터 로드맵 ⋯): 점검판 · 진행률 · 다시 계산 · 이수 요약 · 위험 신호 · 희망 진로
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import { FIELD, Gauge, Lead } from '@/components/ui';
import { roadmapProgress, type Roadmap, type RoadmapCheck } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { RiskPanel } from '@/features/consult/components/RiskPanel';
import { courseStyles } from '@/features/courseStyle/components/CourseStyle';
import { RouteRecalc } from '@/features/navigate/components/Navigate';
import { BoardMini } from '@/features/status/components/Board';
import type { CheckPanelView } from '../checkPanel';
import { buildRoadmapViewModel } from '../viewModel';
import { CheckPanelBody, type CheckPanelActions } from './CheckPanel';

export function CheckSheetBody({ roadmap, check, panel, actions }: { roadmap: Roadmap; check: RoadmapCheck; panel: CheckPanelView; actions: CheckPanelActions }) {
  const { student, updateRoadmap } = useApp();
  const vm = useMemo(() => buildRoadmapViewModel(check, roadmap, cur, courseStyles), [check, roadmap]);
  const progress = useMemo(() => (check.combinationError ? null : roadmapProgress(student, roadmap, cur)), [student, roadmap, check.combinationError]);
  return (
    <div className="space-y-4 p-4">
      <CheckPanelBody view={panel} actions={actions} />
      <Lead className="mb-0" tone={vm.lead.tone === 'ok' ? 'normal' : 'warn'} tag={vm.lead.tag} detail={vm.lead.detail ?? (check.complete ? ko.roadmapBoard.check1 : ko.roadmapBoard.check2)}>
        {vm.lead.text}
      </Lead>
      {progress && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Gauge hue="green" percent={progress.kept.percent} label="계획 달성률" sub={progress.kept.total ? `지난 계획 ${progress.kept.done}/${progress.kept.total}` : '지난 학기 계획 없음'} />
          <Gauge hue="blue" percent={progress.overall.percent} label="로드맵 진행률" sub={`${progress.overall.done}/${progress.overall.total}개 마침`} />
          <Gauge hue="violet" percent={progress.credits.percent} label="졸업 학점" sub={`${progress.credits.done}/${progress.credits.total}`} />
          <Gauge hue="orange" percent={progress.points.percent} label="비교과" sub={`${progress.points.done}/${progress.points.total}점`} />
        </div>
      )}
      <RouteRecalc roadmap={roadmap} />
      <BoardMini roadmap={roadmap} />
      {roadmap.representative && <RiskPanel prepare={false} />}
      <label className="block text-caption text-muted">
        희망 진로
        <input value={roadmap.targetJob ?? ''} maxLength={60} onChange={(e) => updateRoadmap(roadmap.id, (r) => ({ ...r, targetJob: e.target.value || undefined }))} placeholder="예: 금융 데이터 분석가" className={`mt-1 w-full ${FIELD}`} />
      </label>
    </div>
  );
}
