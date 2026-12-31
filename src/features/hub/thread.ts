// 하나로 이어지는 길(D-082): 내 정보 → 목표 → 로드맵 → 이번 학기. 화면 위 단계 줄과 화면 끝의 "다음" 하나가 이 표를 쓴다.
// 완성했는지는 로드맵 화면과 같은 함수(features/roadmap/puzzle roadmapComplete)의 값을 받는다.
import { thread } from '../../content/thread';
import type { Destination, ScreenId } from '../demo/screens';

export type StepId = 'info' | 'goal' | 'roadmap' | 'todo';
export type NextId = keyof typeof thread.to;
export interface ThreadStep {
  id: StepId;
  label: string;
  state: 'done' | 'now' | 'todo';
}
export interface ThreadState {
  /** 목표 진로를 정했는지 */
  goal: boolean;
  /** 로드맵을 완성했는지 */
  complete: boolean;
}

/** 단계 줄을 보이는 화면. 한 번에 한 질문인 시작 화면은 스스로 진행 막대가 있다 */
const SHOWN: ReadonlySet<ScreenId> = new Set<ScreenId>(['home', 'todo', 'roadmap', 'explore', 'design', 'change', 'timetable', 'status', 'activities', 'consult']);
export const hasThread = (screen: ScreenId): boolean => SHOWN.has(screen);

export function threadSteps({ goal, complete }: ThreadState): ThreadStep[] {
  const s = thread.steps;
  return [
    { id: 'info', label: s.info, state: 'done' },
    { id: 'goal', label: s.goal, state: goal ? 'done' : 'todo' },
    { id: 'roadmap', label: s.roadmap, state: complete ? 'done' : 'now' },
    { id: 'todo', label: s.todo, state: complete ? 'now' : 'todo' },
  ];
}

/** 완성한 뒤의 순서: 로드맵 → 시간표 → 비교과 → 상담 → 지금 할 일 */
const AFTER: Partial<Record<Destination, NextId>> = {
  requirements: 'timetable',
  status: 'timetable',
  change: 'roadmap',
  timetable: 'activities',
  activities: 'consult-card',
  consult: 'home',
  'consult-card': 'home',
  todo: 'timetable',
};
/** 이 화면 끝의 "다음" 하나. 로드맵을 다 맞추기 전에는 어디서든 로드맵으로. 홈 · 로드맵 · 트랙 고르기는 화면 안에 다음 단추가 있어 null */
export function nextOf(here: Destination, complete: boolean): NextId | null {
  const next = AFTER[here];
  if (!next) return null;
  return complete ? next : 'roadmap';
}
