// 공개 로드맵 목록: 졸업 동문, 전공 추천, 다른 재학생이 공개한 로드맵을 찾고 고른다.
import sharedJson from '../../data/roadmaps/shared.json';
import type { Curriculum } from '../curriculum/load';
import { SharedRoadmapsSchema, type SharedRoadmap } from './schema';

let cached: SharedRoadmap[] | null = null;
/** 저장소에 들어 있는 예시 공개 로드맵. 실제 서비스에서는 데이터베이스의 shared_roadmaps에서 읽는다. */
export function loadSharedRoadmaps(): SharedRoadmap[] {
  cached ??= SharedRoadmapsSchema.parse(sharedJson).items;
  return cached;
}

export type SharedOrigin = SharedRoadmap['origin']['type'];
export interface SharedQuery {
  /** 희망 진로, 키워드, 제목에서 찾을 말 */
  text?: string;
  origin?: SharedOrigin;
  /** 이 전공이 제1·제2전공이나 더하기에 들어 있는 로드맵 */
  unit?: string;
}

/** 검색어와 조건으로 골라 졸업 동문 → 전공 추천 → 재학생, 그 안에서는 자료 순서로 늘어놓는다. 조회 · 가져간 수는 지어낸 값이라 쓰지 않는다(AN-4). */
export function searchShared(list: SharedRoadmap[], q: SharedQuery, cur?: Curriculum): SharedRoadmap[] {
  const text = q.text?.trim().toLowerCase();
  const unitName = (id?: string) => (id && cur?.units.get(id)?.name) || '';
  const originRank: Record<SharedOrigin, number> = { alumni: 0, recommended: 1, student: 2, self: 3 };
  return list
    .filter((r) => !q.origin || r.origin.type === q.origin)
    .filter((r) => !q.unit || Object.values(r.slots).includes(q.unit) || r.additions.some((a) => a.unit === q.unit))
    .filter((r) => {
      if (!text) return true;
      const hay = [r.title, r.targetJob ?? '', r.origin.label ?? '', ...r.keywords, ...Object.values(r.slots).map(unitName)].join(' ').toLowerCase();
      return text.split(/\s+/).every((w) => hay.includes(w));
    })
    .sort((a, b) => originRank[a.origin.type] - originRank[b.origin.type]);
}
