// 로그인 전 첫 화면(/, T-2)의 가벼운 값: 카드 네 장과 전체 기능 수. 첫 화면이 바로 그리는 값이라 계산 모듈(엔진·로드맵)을 가져오지 않는다(T-4 성능).
import { ko } from '../../content/ko';
import type { Destination } from '../demo/screens';
import { HUB_GROUPS, groupFeatures } from '../hub/groups';

/** 내 정보 없이 카드를 누르면 여는 체험 학생: 송바름(가상 학생). 시연 투어·사용 가이드(src/data/guide/scenes)와 같은 학생이다 */
export const LANDING_STUDENT = 'song' as const;

/** 첫 화면 카드 네 장(D-050). needsStudent: 학생 값이 있어야 열리는 화면(내 정보가 없으면 체험 학생으로 연다) */
export const LANDING_CARDS = [
  { id: 'pairs', to: 'explore', needsStudent: false },
  { id: 'roadmap', to: 'roadmap', needsStudent: true },
  { id: 'change', to: 'change', needsStudent: true },
  { id: 'ask', to: 'consult', needsStudent: false },
] as const satisfies readonly { id: keyof typeof ko.landing.cards; to: Destination; needsStudent: boolean }[];

/** 전체 기능 수(메뉴에 있는 기능 이름 수, 같은 기능은 한 번) */
export function featureCount(isDept = false): number {
  const all = groupFeatures(isDept);
  return new Set(HUB_GROUPS.flatMap((g) => all[g].filter((f) => f.screen).map((f) => f.key))).size;
}
