// 로드맵 여러 개 다루기(AL-2): 사본 만들기 · 이름 고치기 · 고르기 목록 순서. 저장과 되돌리기는 화면 상태(features/demo/state.tsx)가 맡는다.
import type { Roadmap } from './schema';

const TITLE_MAX = 60;

/** 로드맵 이름: 앞뒤 빈칸을 빼고 60자까지. 비면 null(이름은 비울 수 없다) */
export function cleanTitle(text: string): string | null {
  const t = text.trim().slice(0, TITLE_MAX);
  return t === '' ? null : t;
}

/** 사본: 내용은 같고 대표 · 공개는 끈다. id는 인자로 받는다 */
export function copyOfRoadmap(src: Roadmap, id: string, titleOf: (title: string) => string): Roadmap {
  const suffix = titleOf('').length;
  return { ...structuredClone(src), id, title: titleOf(src.title.slice(0, TITLE_MAX - suffix)), representative: false, visibility: 'private' };
}

/** 고르기 목록: 대표가 맨 위, 나머지는 만든 순서 */
export const pickerOrder = (list: readonly Roadmap[]): Roadmap[] => [...list].sort((a, b) => Number(b.representative) - Number(a.representative));
