'use client';

// 로드맵 머리(AM-2, D-045): 목표 직무(누르면 바꾸기) · 졸업 시기 한 줄 · 로드맵 고르기. 오른쪽에 되돌리기 · 다시 배치 · ⋯. 탭은 같은 줄에 붙는다.
import { type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { useNav, useSubNav } from '@/components/nav';
import type { GoalHeadView } from '../goal';

const b = ko.roadmapBoard;

export function BoardHead({ view, name, onGoal, picker, right, simple = false, quiet = false }: { /** 짜는 중에는 결론 줄을 화면 낭독기에만 */ quiet?: boolean; /** 간단히 보기: 로드맵 고르기와 화면 탭은 ⋯에 */ simple?: boolean; view: GoalHeadView; /** 목표 이름. 없으면 null */ name: string | null; onGoal: () => void; picker: ReactNode; right: ReactNode }) {
  const { canGoBack, back } = useNav();
  const tabs = useSubNav();
  return (
    <div data-page-title data-board-head className="mb-2">
      <div className={`flex ${simple ? '' : 'flex-wrap'} items-center gap-x-4 gap-y-1 max-md:gap-x-2`}>
        {canGoBack && (
          <button type="button" onClick={back} aria-label={ko.way.back} className="hdh-press -ml-2 -mr-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-box text-ink" data-back>
            <Icon name="chevron-left" size={20} />
          </button>
        )}
        <div className={`min-w-0 ${simple ? '' : 'max-md:w-[calc(100%-60px)]'}`} data-guide="roadmap-goal">
          <h1 className="text-section text-deep">
            <span className="sr-only">{ko.roadmapSimple.title} </span>
            <button type="button" onClick={onGoal} data-goal-open="" data-guide="roadmap-goal-pick" aria-haspopup="dialog" aria-label={name ? b.goalOpen(name) : b.goalNone} className="hdh-press inline-flex min-h-[32px] items-center gap-1 text-left max-lg:min-h-[44px]">
              <span className="[word-break:keep-all]">{name ?? b.goalNone}</span>
              <Icon name="chevron-down" size={16} className="flex-none text-blue" />
            </button>
          </h1>
          <p role="status" aria-live="polite" data-roadmap-conclusion className={quiet ? 'sr-only' : 'text-caption font-semibold text-ink'}>
            {view.conclusion}
          </p>
        </div>
        {!simple && picker}
        {!simple && <div className="[&>nav]:mt-0 max-md:order-last max-md:[&_a]:px-3 max-md:[&_button]:px-3">{tabs}</div>}
        <div className="ml-auto flex items-center gap-1">{right}</div>
      </div>
    </div>
  );
}
