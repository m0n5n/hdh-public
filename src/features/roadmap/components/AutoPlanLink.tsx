'use client';

// "이 기준으로 남은 학기 자동 배치 보기 ›" 한 줄(P-1): 트랙 바꾸면? 결과 끝, 졸업 내비 경고 옆, 이수 현황 트랙 카드.
// 누르면 그 기준을 로드맵 화면에 넘기고(autoPlanRequest) 대표 로드맵의 자동 배치로 간다.
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import type { AutoBasisId, ChangeRequest } from '@/lib/change';
import { regularTerms } from '@/lib/roadmap';
import { useApp } from '@/features/demo/appContext';
import { requestAutoPlan } from '../autoPlanRequest';

export function AutoPlanLink({ basis, request, className = '' }: { basis?: AutoBasisId; request?: ChangeRequest | null; className?: string }) {
  const { go, openRoadmap, representative, student } = useApp();
  // 남은 정규 학기(홈·계획 허브·로드맵과 같은 값, lib/roadmap regularTerms)
  const left = regularTerms(student, representative).count;
  return (
    <button
      type="button"
      data-auto-plan="link"
      onClick={() => {
        if (basis) requestAutoPlan({ basis, ...(request !== undefined ? { request } : {}) });
        openRoadmap(representative.id);
        go('roadmap');
      }}
      className={`hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-box px-2 text-left text-caption font-bold text-blue ${className}`}
    >
      <Icon name="calendar" size={16} className="flex-none" />
      <span className="min-w-0 flex-1">{ko.autoPlan.link}</span>
      <span className="flex-none text-small font-semibold tabular-nums text-muted">{ko.autoPlan.remaining(left)}</span>
      <Icon name="chevron-right" size={16} className="flex-none" />
    </button>
  );
}
