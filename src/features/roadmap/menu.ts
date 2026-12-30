// 진로 로드맵 "⋯ 더보기"(D-015 → AO-2). 교수님 의견("필요한 기능 위주로 과감하게")대로 17개를 다섯 개로 줄였다.
// 뺀 것은 다른 곳에 이미 있다: 트랙 조합 · 트랙 바꾸면? · 선배 로드맵(화면 탭), 목록(이름 고르기), 과목 넣기(넣을 과목 · 학기 ⋯), 다시 채우기(다시 배치),
// 포트폴리오(내보내기), 졸업 후 계획(보드 아래 한 줄), 졸업 내비 · 휴학하면?(졸업요건), 상담 카드(상담). 자리는 docs/feature-audit.md "AO-2"
import { ko } from '../../content/ko';
import { simple } from '../../content/simple';
import type { Destination } from '../demo/screens';
import type { IconName } from '../../components/icons';

export type RoadmapMenuAction =
  | { kind: 'representative' }
  /** 간단히 보기에서 탭 대신 메뉴로 가는 화면(AO-5) */
  | { kind: 'go'; to: Destination }
  /** 이 화면의 시트 · 다른 자리 열기(AM-2) */
  | { kind: 'open'; what: RoadmapMenuOpen };

/** 내보내기 · 시간표 · 졸업 점검 · 새로 만들기 · 기준과 출처 */
export type RoadmapMenuOpen = 'timetable' | 'check' | 'export' | 'create' | 'basis' | 'all' | 'simple' | 'remaining' | 'after' | 'auto';

export interface RoadmapMenuItem {
  id: string;
  label: string;
  icon: IconName;
  action: RoadmapMenuAction;
  /** 묶음 이름. 간단히 보기는 항목이 많아 묶어서 보인다 */
  group?: string;
}

/** 간단히 보기의 ⋯(AO-5): 화면에서 뺀 것이 모두 여기 있다(전체 학기 · 남은 과목 · 졸업 뒤 길 · 다시 배치 · 화면 탭 셋 · 로드맵 목록 + 원래 다섯) */
export function simpleMenu(input: { representative: boolean; building: boolean; isDept: boolean }): RoadmapMenuItem[] {
  const m = simple.menu;
  const w = ko.way.tabs;
  const open = (group: string, what: RoadmapMenuOpen, label: string, icon: IconName): RoadmapMenuItem => ({ id: what, label, icon, group, action: { kind: 'open', what } });
  const go = (to: Destination, label: string, icon: IconName): RoadmapMenuItem => ({ id: to, label, icon, group: m.more, action: { kind: 'go', to } });
  return [
    open(m.look, 'all', simple.road.all, 'roadmap'),
    open(m.look, 'remaining', m.remaining, 'list'),
    ...(input.building ? [] : [open(m.plan, 'after', m.after, 'target'), open(m.plan, 'auto', ko.roadmapBoard.again, 'redo')]),
    ...roadmapMenu(input).map((x) => ({ ...x, group: m.plan })),
    input.isDept ? go('design', w.design, 'compass') : go('explore', w.explore, 'compass'),
    go('change', input.isDept ? w.changeDept : w.change, 'swap'),
    go('shared', w.shared, 'community'),
    go('roadmaps', m.roadmaps, 'star'),
  ];
}

export function roadmapMenu(input: { representative: boolean }): RoadmapMenuItem[] {
  const b = ko.roadmapBoard;
  const open = (what: RoadmapMenuOpen, label: string, icon: IconName): RoadmapMenuItem => ({ id: what, label, icon, action: { kind: 'open', what } });
  return [
    open('export', b.export, 'download'),
    open('timetable', b.timetable, 'calendar'),
    open('check', b.check, 'check'),
    ...(input.representative ? [] : [{ id: 'representative', label: ko.roadmapSimple.representative, icon: 'star' as const, action: { kind: 'representative' as const } }]),
    open('create', b.create, 'plus'),
    open('basis', b.basis, 'info'),
  ];
}
