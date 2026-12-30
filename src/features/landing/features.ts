// 전체 기능 수(소개 · 문서의 숫자). 계산 모듈(엔진·로드맵)을 가져오지 않는다(T-4 성능).
import { HUB_GROUPS, groupFeatures } from '../hub/groups';

/** 전체 기능 수(메뉴에 있는 기능 이름 수, 같은 기능은 한 번) */
export function featureCount(isDept = false): number {
  const all = groupFeatures(isDept);
  return new Set(HUB_GROUPS.flatMap((g) => all[g].filter((f) => f.screen).map((f) => f.key))).size;
}
