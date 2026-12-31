// 사용법 4단계(D-082에서 실제 흐름과 같은 순서로: 내 정보 → 목표 → 로드맵 → 이번 학기. 화면 위 단계 줄 features/hub/thread.ts와 같다)(AK-1, KUMAP의 "3단계 한 장" 구성 아이디어만 빌림. 문장·그림은 이 저장소에서 새로 만듦).
// 사용법 페이지(/how-to-use)와 홈 "처음이에요 안내" 한 장이 이 표 하나를 쓴다. 문구는 ko.howTo
import type { Destination } from '../demo/screens';

export interface HowToStep {
  id: 'state' | 'goal' | 'roadmap' | 'todo';
  /** 해 보기 버튼이 여는 곳 */
  to: Destination;
  /** 실제 앱 화면 그림(체험 가상 학생, scripts/how-to-shots.mts가 찍는다) */
  shot: string;
}

export const HOW_TO_STEPS: readonly HowToStep[] = [
  { id: 'state', to: 'input', shot: '/how-to-use/step-1.jpg' },
  { id: 'goal', to: 'explore', shot: '/how-to-use/step-2.jpg' },
  { id: 'roadmap', to: 'roadmap', shot: '/how-to-use/step-3.jpg' },
  { id: 'todo', to: 'home', shot: '/how-to-use/step-4.jpg' },
];

/** 추가 기능 둘: 시간표 짜 보기 · 로드맵 이미지 저장·공유 */
export const HOW_TO_EXTRAS: readonly { id: 'timetable' | 'share'; to: Destination }[] = [
  { id: 'timetable', to: 'timetable' },
  { id: 'share', to: 'roadmap' },
];
