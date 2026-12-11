// 일러스트 자리(D-014): L-2에서 직접 그린 일러스트(Isometric.tsx)를 쓸 곳을 한 표로 정한다. 한 화면에 하나만.
// 그림을 바꾸거나 새로 그리면 이 표만 고치면 된다. 남의 그림·로고는 넣지 않는다.
import type { IllustrationName } from './Isometric';

export const ILLUSTRATION_SLOT = {
  /** 빈 화면: 지금 급한 할 일이 없음(할 일 화면) */
  todoEmpty: 'checklist',
  /** 빈 화면: 알림함에 알림이 없음 */
  inboxEmpty: 'calendar',
  /** 빈 화면: 비교함에 고른 판이 없음 */
  compareEmpty: 'signpost',
  /** 온보딩(첫 방문 두 길) 단계 머리 */
  onboarding: 'books',
  /** 시연 가이드 투어 첫 화면 */
  tourStart: 'cap',
  /** 오류 화면(error.tsx)·없는 주소(not-found.tsx) */
  error: 'signpost',
} as const satisfies Record<string, IllustrationName>;
