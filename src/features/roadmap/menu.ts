// 진로 로드맵 "⋯ 더보기"(D-015 → AO-2). 교수님 의견("필요한 기능 위주로 과감하게")대로 17개를 다섯 개로 줄였다.
// 뺀 것은 다른 곳에 이미 있다: 트랙 조합 · 트랙 바꾸면? · 선배 로드맵(화면 탭), 목록(이름 고르기), 과목 넣기(넣을 과목 · 학기 ⋯), 다시 채우기(다시 배치),
// 포트폴리오(내보내기), 졸업 후 계획(보드 아래 한 줄), 졸업 내비 · 휴학하면?(졸업요건), 상담 카드(상담). 자리는 docs/feature-audit.md "AO-2"
import { ko } from '../../content/ko';
import type { IconName } from '../../components/icons';

export type RoadmapMenuAction =
  | { kind: 'representative' }
  /** 이 화면의 시트 · 다른 자리 열기(AM-2) */
  | { kind: 'open'; what: RoadmapMenuOpen };

/** 내보내기 · 시간표 · 졸업 점검 · 새로 만들기 · 기준과 출처 */
export type RoadmapMenuOpen = 'timetable' | 'check' | 'export' | 'create' | 'basis';

export interface RoadmapMenuItem {
  id: string;
  label: string;
  icon: IconName;
  action: RoadmapMenuAction;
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
