// 기능 목록(G-1): src/data/guide/features.json을 읽어 검사하고, 가이드·/help·첫 화면·ⓘ가 같은 값을 쓰게 한다.
import raw from '../../data/guide/features.json';
import type { Destination } from '../demo/screens';
import { FeaturesFileSchema, GUIDE_GROUPS, type GuideFeature, type GuideGroup } from './schema';

export interface FeatureEntry extends GuideFeature {
  key: string;
  /** 메뉴·묶음 화면에 있는 기능인지(start 묶음은 아니다) */
  hub: boolean;
}

export function loadFeatures(data: unknown = raw): { groups: Record<GuideGroup, string>; list: FeatureEntry[] } {
  const file = FeaturesFileSchema.parse(data);
  const list: FeatureEntry[] = [
    ...Object.entries(file.start).map(([key, f]) => ({ key, hub: false, ...f })),
    ...Object.entries(file.features).map(([key, f]) => ({ key, hub: true, ...f })),
  ];
  return { groups: file.groups as Record<GuideGroup, string>, list };
}

export const GUIDE_FEATURES = loadFeatures();

/** 묶음 순서대로(시작하기 → 계획 → 현황 → 활동 → 상담·도움) */
export function featuresByGroup(list: readonly FeatureEntry[] = GUIDE_FEATURES.list): { group: GuideGroup; title: string; features: FeatureEntry[] }[] {
  return GUIDE_GROUPS.map((group) => ({ group, title: GUIDE_FEATURES.groups[group], features: list.filter((f) => f.group === group) }));
}

/** 그 화면(또는 탭)으로 들어가는 기능. 여러 개면 메뉴에 있는 순서의 첫 기능 */
export function featureOfScreen(screen: Destination, list: readonly FeatureEntry[] = GUIDE_FEATURES.list): FeatureEntry | null {
  return list.find((f) => f.screen === screen || f.deptScreen === screen) ?? null;
}

/** 기능 키 → 가이드 장 */
export const chapterOfFeature = (key: string, list: readonly FeatureEntry[] = GUIDE_FEATURES.list): string | null => list.find((f) => f.hub && f.key === key)?.chapter ?? null;

/** 그 장에 딸린 기능 */
export const featuresOfChapter = (chapter: string, list: readonly FeatureEntry[] = GUIDE_FEATURES.list): FeatureEntry[] => list.filter((f) => f.chapter === chapter);
