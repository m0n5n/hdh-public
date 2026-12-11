'use client';

// 기능 지도(D-012): 계획 / 확인 / 활동 / 도움 네 묶음, 기능마다 아이콘 + 한 줄 설명.
// 예전의 "화면 이름으로 찾기" 목록은 M-4에서 통합 검색(features/search)으로 합쳤다. 여기에는 묶음 목록만 남는다.
import type { IconName } from '@/components/icons';
import { HUB_GROUPS, groupFeatures, type HubGroupId } from '@/features/hub/groups';
import { ko } from '@/content/ko';
import { useApp, type Destination } from './appContext';

interface Feature {
  key: string;
  id: Destination;
  icon: IconName;
  name: string;
  desc: string;
}

/**
 * 기능 지도 묶음(M-2): 내비게이션 다섯 묶음(features/hub/groups.ts)의 계획 · 확인 · 활동 · 도움 그대로.
 * 아직 없는 화면(screen이 null)은 넣지 않는다. 통합 검색(M-4)의 화면 결과가 쓴다.
 */
export function useFeatureGroups(): { id: HubGroupId; title: string; items: Feature[] }[] {
  const { isDept } = useApp();
  const all = groupFeatures(isDept);
  return HUB_GROUPS.map((g) => ({
    id: g,
    title: ko.hub.groups[g].name,
    items: all[g].flatMap((x) => (x.screen ? [{ key: x.key, id: x.screen, icon: x.icon, ...ko.hub.features[x.key] }] : [])),
  }));
}

