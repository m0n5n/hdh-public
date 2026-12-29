'use client';

// 홈 맨 위의 목표(RM-3, D-058): 어떤 일을 향해 가는지와 준비한 만큼을 가장 크게. 누르면 진로 로드맵으로, 목표가 없으면 목표 고르기를 연다.
// 졸업 시기는 바로 아래 "내 졸업 계획"이 말한다(D-016 같은 숫자는 한 번). 값은 ../goalBrief.ts가 만든다.
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { useApp } from '@/features/demo/appContext';
import type { GoalBrief } from '../goalBrief';
import { requestGoalSheet } from '../goalRequest';

const b = ko.roadmapSheet.brief;

export function RoadmapBrief({ brief }: { brief: GoalBrief }) {
  const { go } = useApp();
  const { name, sub, links } = brief;
  const width = (n: number) => `${links && links.total > 0 ? (n / links.total) * 100 : 0}%`;
  return (
    <button
      type="button"
      data-roadmap-brief
      onClick={() => {
        if (!name) requestGoalSheet();
        go('roadmap');
      }}
      className="hdh-press mb-4 block w-full border-b border-line pb-4 text-left md:w-[calc(100%-10rem)]"
    >
      <span className="block text-caption font-bold text-muted">{b.label}</span>
      <span className="mt-1 flex items-center gap-1 pr-10 font-display text-screen text-deep [word-break:keep-all]">
        {name ?? b.pickGoal}
        <Icon name="chevron-right" size={24} className="flex-none text-blue" />
      </span>
      {(brief.loading || (links && links.total > 0)) && (
        <span aria-hidden className="mt-3 flex h-2 max-w-[560px] overflow-hidden rounded-pill bg-tint2" data-goal-bar>
          <span className="bg-deep" style={{ width: width(links?.done ?? 0) }} />
          <span className="bg-blue" style={{ width: width(links?.planned ?? 0) }} />
        </span>
      )}
      {sub && <span className="mt-2 block text-caption tabular-nums text-muted">{sub}</span>}
    </button>
  );
}
