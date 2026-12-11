// 도움 › 기능 한눈에(/help/features, T-2): 모든 기능을 "이럴 때 써요" 문장(ko.hub.uses)으로 찾는 목록 값.
// 기능 목록은 groups.ts(메뉴와 같은 표) 그대로라 메뉴에 기능이 늘면 여기에도 같이 늘어난다(문장이 없으면 타입 검사가 막는다).
import { ko } from '../../content/ko';
import type { Destination } from '../demo/screens';
import { HUB_GROUPS, groupFeatures, type HubGroupId } from './groups';

export interface UseRow {
  /** 학생이 실제로 묻는 말("휴학하면 졸업이 얼마나 밀릴까?") */
  sentence: string;
  key: string;
  name: string;
  screen: Destination;
}
export interface UseGroup {
  id: HubGroupId;
  title: string;
  rows: UseRow[];
}

/** 묶음마다 문장 줄(기능 순서는 메뉴 그대로, 한 기능에 문장이 여럿이면 여러 줄). 같은 화면의 같은 기능 이름은 한 번만 */
export function featureUses(isDept = false): UseGroup[] {
  const all = groupFeatures(isDept);
  return HUB_GROUPS.map((g) => ({
    id: g,
    title: ko.hub.groups[g].name,
    rows: all[g].flatMap((f) => (f.screen ? ko.hub.uses[f.key].map((sentence) => ({ sentence, key: f.key, name: ko.hub.features[f.key].name, screen: f.screen! })) : [])),
  }));
}

const flat = (s: string) => s.toLowerCase().replace(/[^가-힣a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * 찾는 말로 거르기: 띄어 쓴 낱말이 모두 (문장 + 기능 이름 + 한 줄 설명) 안에 있으면 남긴다. 빈 말이면 그대로.
 * 띄어쓰기를 붙여 쳐도 찾게 공백을 뺀 글자로도 한 번 더 본다("휴학하면졸업이" → 휴학 타임머신)
 */
export function filterUses(groups: readonly UseGroup[], q: string): UseGroup[] {
  const words = flat(q).split(' ').filter(Boolean);
  if (words.length === 0) return groups.map((g) => ({ ...g, rows: [...g.rows] }));
  const hit = (r: UseRow) => {
    const text = flat(`${r.sentence} ${r.name} ${ko.hub.features[r.key as keyof typeof ko.hub.features].desc}`);
    const tight = text.replace(/ /g, '');
    return words.every((w) => text.includes(w)) || tight.includes(words.join(''));
  };
  return groups.map((g) => ({ ...g, rows: g.rows.filter(hit) })).filter((g) => g.rows.length > 0);
}

export const usesFeatureCount = (groups: readonly UseGroup[]): number => new Set(groups.flatMap((g) => g.rows.map((r) => r.key))).size;
