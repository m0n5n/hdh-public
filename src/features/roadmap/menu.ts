// 진로 로드맵 "⋯ 더보기" 시트의 항목 표(D-015). 로드맵 머리에 있던 버튼과 도구 8개를 세 묶음으로 옮겼다.
// 옛 자리 → 새 자리는 docs/design-changelog.md D-015와 PR에 적는다. 컴포넌트는 이 표를 그리기만 한다.
import { ko } from '../../content/ko';
import type { IconName } from '../../components/icons';
import type { Destination } from '../demo/screens';

export type RoadmapMenuAction =
  | { kind: 'go'; screen: Destination }
  /** 상담 준비 카드 만들기(usePrepare: 기록을 남기고 상담 카드 화면으로) */
  | { kind: 'prepare' }
  | { kind: 'representative' }
  | { kind: 'refill' }
  | { kind: 'past' }
  | { kind: 'legend' };

export interface RoadmapMenuItem {
  id: string;
  label: string;
  icon: IconName;
  action: RoadmapMenuAction;
  /** 켜고 끄는 항목(지난 학기 보기·색 안내)의 지금 상태 */
  pressed?: boolean;
}

export interface RoadmapMenuGroup {
  id: 'try' | 'screens' | 'view';
  title: string;
  items: RoadmapMenuItem[];
}

export interface RoadmapMenuInput {
  isDept: boolean;
  representative: boolean;
  showPast: boolean;
  pastCount: number;
  legendOpen: boolean;
}

/** 항목 종류 고르기(보기 설정). 기본은 전체 */
export const KIND_FILTERS = ['all', 'course', 'activity', 'program', 'external', 'overseas'] as const;
export type KindFilter = (typeof KIND_FILTERS)[number];
const KIND_NAME: Record<Exclude<KindFilter, 'all'>, string> = { course: '교과', activity: '비교과', program: '학사제도', external: '교외활동', overseas: '해외' };
export const kindFilterLabel = (k: KindFilter): string => (k === 'all' ? ko.roadmapSimple.filterAll : ko.roadmapSimple.filterOnly(KIND_NAME[k]));

export function roadmapMenu(input: RoadmapMenuInput): RoadmapMenuGroup[] {
  const q = ko.roadmapSimple;
  const t = ko.roadmapTools;
  const go = (screen: Destination): RoadmapMenuAction => ({ kind: 'go', screen });
  return [
    {
      id: 'try',
      title: q.groups.try,
      items: [
        ...(input.representative ? [] : [{ id: 'representative', label: q.representative, icon: 'star' as const, action: { kind: 'representative' as const } }]),
        { id: 'change', label: t.changeCrumb(input.isDept), icon: 'swap', action: go('change') },
        { id: 'timemachine', label: ko.timemachine.tool, icon: 'calendar', action: go('timemachine') },
        { id: 'overseas', label: ko.overseas.tool, icon: 'compass', action: go('overseas') },
        { id: 'navigate', label: ko.nav.tool, icon: 'roadmap', action: go('navigate') },
        { id: 'diploma-preview', label: ko.diploma.tool, icon: 'award', action: go('diploma-preview') },
        { id: 'refill', label: q.refill, icon: 'redo', action: { kind: 'refill' } },
      ],
    },
    {
      id: 'screens',
      title: q.groups.screens,
      items: [
        { id: 'portfolio', label: q.portfolio, icon: 'portfolio', action: go('portfolio') },
        { id: 'prepare', label: ko.consult.prepare, icon: 'list', action: { kind: 'prepare' } },
        { id: 'roadmaps', label: t.list, icon: 'list', action: go('roadmaps') },
        { id: 'explore', label: t.explore(input.isDept), icon: 'compass', action: go(input.isDept ? 'design' : 'explore') },
        { id: 'shared', label: t.shared, icon: 'download', action: go('shared') },
      ],
    },
    {
      id: 'view',
      title: q.groups.view,
      items: [
        { id: 'past', label: input.showPast ? q.pastHide : q.pastShow(input.pastCount), icon: 'calendar', action: { kind: 'past' }, pressed: input.showPast },
        { id: 'legend', label: q.legend, icon: 'info', action: { kind: 'legend' }, pressed: input.legendOpen },
      ],
    },
  ];
}
