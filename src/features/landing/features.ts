// 로그인 전 첫 화면(/, T-2)의 가벼운 값: 핵심 기능 5개, "더 있어요" 기능 목록(AA: 묶음마다 대표 2개 + 접어 둔 나머지), 전체 기능 수.
// 첫 화면이 바로 그리는 값이라 계산 모듈(엔진·로드맵)을 가져오지 않는다(T-4 성능: 화면 조각 값은 ./viewModel.ts, 보일 때 불러온다).
import { ko } from '../../content/ko';
import type { Destination } from '../demo/screens';
import type { IconName } from '../../components/icons';
import { HUB_GROUPS, groupFeatures, type HubGroupId } from '../hub/groups';

/**
 * 화면 조각을 그리는 체험 학생: 송바름(가상 학생). 시연 투어·사용 가이드(src/data/guide/scenes)와 같은 학생이라
 * 첫 화면에서 본 숫자를 투어·체험에서 그대로 다시 본다. 트랙 바꾸려는 계획이 있어 ③ 조각에 실제 값이 나온다
 */
export const LANDING_STUDENT = 'song' as const;

/** 첫 화면 카드 네 장(D-050). needsStudent: 학생 값이 있어야 열리는 화면(내 정보가 없으면 체험 학생으로 연다) */
export const LANDING_CARDS = [
  { id: 'pairs', to: 'explore', needsStudent: false },
  { id: 'roadmap', to: 'roadmap', needsStudent: true },
  { id: 'change', to: 'change', needsStudent: true },
  { id: 'ask', to: 'consult', needsStudent: false },
] as const satisfies readonly { id: keyof typeof ko.landing.cards; to: Destination; needsStudent: boolean }[];

/** 핵심 기능 5개. to는 조각을 누르면 체험으로 여는 화면, feature는 "더 있어요"에서 뺄 기능 이름 키(ko.hub.features) */
export const CORE_FEATURES = [
  { id: 'plan', to: 'roadmap', feature: 'roadmap', icon: 'roadmap' },
  { id: 'left', to: 'status', feature: 'status', icon: 'credits' },
  { id: 'change', to: 'change', feature: 'change', icon: 'swap' },
  { id: 'miss', to: 'navigate', feature: 'navigate', icon: 'alert' },
  { id: 'consult', to: 'consult-card', feature: 'consultCard', icon: 'list' },
] as const satisfies readonly { id: string; to: Destination; feature: keyof typeof ko.hub.features; icon: IconName }[];
export type CoreId = (typeof CORE_FEATURES)[number]['id'];

// ---------- 더 있어요 ----------

export interface MoreGroup {
  id: HubGroupId;
  title: string;
  items: { key: string; name: string; desc: string; screen: Destination }[];
}

/** 핵심 5개를 뺀 나머지 기능(계획·현황·활동·도움 4묶음, 메뉴와 같은 순서). 아직 없는 화면은 뺀다 */
/** 사용법 화면으로 넘어가는 두 기능(next.config.ts howToRedirects). 이 목록이 사용법 안에 있어 누르면 제자리라 뺀다(AN-4) */
export const HOW_TO_SELF: readonly string[] = ['features', 'guide'];
export function moreFeatures(isDept = false): MoreGroup[] {
  const core = new Set<string>(CORE_FEATURES.map((c) => c.feature));
  const all = groupFeatures(isDept);
  return HUB_GROUPS.map((g) => ({
    id: g,
    title: ko.hub.groups[g].name,
    items: all[g].flatMap((f) => (f.screen && !core.has(f.key) && !HOW_TO_SELF.includes(f.key) ? [{ key: f.key, name: ko.hub.features[f.key].name, desc: ko.hub.features[f.key].desc, screen: f.screen }] : [])),
  }));
}

/** 묶음마다 먼저 보여 주는 대표 기능 수(AA) */
export const MORE_TOP = 2;

export interface MoreFolded {
  /** 묶음마다 대표 기능(top: 묶음 첫 화면 목록 순서의 앞 MORE_TOP개)과 접어 둔 나머지(rest) */
  groups: (Omit<MoreGroup, 'items'> & { top: MoreGroup['items']; rest: MoreGroup['items'] })[];
  /** 접어 둔 기능 수("그 밖에 n개 기능 모두 보기"의 n) */
  restCount: number;
}

/** "더 있어요"를 접은 모양(AA): 핵심 5개를 뺀 기능을 묶음마다 대표 2개만 보이고 나머지는 펼침 버튼 뒤로 */
export function moreFolded(isDept = false): MoreFolded {
  const groups = moreFeatures(isDept).map(({ items, ...g }) => ({ ...g, top: items.slice(0, MORE_TOP), rest: items.slice(MORE_TOP) }));
  return { groups, restCount: groups.reduce((n, g) => n + g.rest.length, 0) };
}

/** 전체 기능 수(메뉴에 있는 기능 이름 수, 같은 기능은 한 번) */
export function featureCount(isDept = false): number {
  const all = groupFeatures(isDept);
  return new Set(HUB_GROUPS.flatMap((g) => all[g].filter((f) => f.screen).map((f) => f.key))).size;
}
