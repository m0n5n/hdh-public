// 진로 로드맵 "⋯ 더보기" 시트의 항목 표(D-015). 로드맵 머리에 있던 버튼과 도구 8개를 세 묶음으로 옮겼다.
// 옛 자리 → 새 자리는 docs/design-changelog.md D-015와 PR에 적는다. 컴포넌트는 이 표를 그리기만 한다.
import { ko } from '../../content/ko';
import type { IconName } from '../../components/icons';
import { isRetired, type Destination } from '../demo/screens';

export type RoadmapMenuAction =
  | { kind: 'go'; screen: Destination }
  /** 상담 준비 카드 만들기(usePrepare: 기록을 남기고 상담 카드 화면으로) */
  | { kind: 'prepare' }
  | { kind: 'representative' }
  | { kind: 'refill' }
  /** 이 화면의 시트 · 다른 자리 열기(AM-2) */
  | { kind: 'open'; what: RoadmapMenuOpen };

/** 과목 넣기 · 시간표 · 졸업 점검 · 비교하기 · 내보내기 · 한 장 지도와 졸업 후 5년 · 새로 만들기 · 기준과 출처 */
export type RoadmapMenuOpen = 'add' | 'timetable' | 'check' | 'compare' | 'export' | 'after' | 'create' | 'basis';

export interface RoadmapMenuItem {
  id: string;
  label: string;
  icon: IconName;
  action: RoadmapMenuAction;
}

export interface RoadmapMenuGroup {
  id: 'tools' | 'try' | 'screens';
  title: string;
  items: RoadmapMenuItem[];
}

export interface RoadmapMenuInput {
  isDept: boolean;
  representative: boolean;
}

export function roadmapMenu(input: RoadmapMenuInput): RoadmapMenuGroup[] {
  const q = ko.roadmapSimple;
  const t = ko.roadmapTools;
  const go = (screen: Destination): RoadmapMenuAction => ({ kind: 'go', screen });
  const b = ko.roadmapBoard;
  const open = (what: RoadmapMenuOpen, label: string, icon: IconName): RoadmapMenuItem => ({ id: what, label, icon, action: { kind: 'open', what } });
  // AN-4: 내린 기능으로 가는 줄은 뺀다
  const live = (x: RoadmapMenuItem) => !(x.action.kind === 'go' && isRetired(x.action.screen)) && !(x.id === 'compare' && isRetired('compare'));
  const groups: RoadmapMenuGroup[] = [
    {
      id: 'tools',
      title: q.groups.tools,
      items: [
        open('compare', b.compare, 'swap'),
        open('export', b.export, 'download'),
        open('after', b.map, 'roadmap'),
        open('create', b.create, 'plus'),
        open('add', b.add, 'plus'),
        open('timetable', b.timetable, 'calendar'),
        open('check', b.check, 'check'),
        open('basis', b.basis, 'info'),
      ],
    },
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
  ];
  return groups.map((g) => ({ ...g, items: g.items.filter(live) }));
}
