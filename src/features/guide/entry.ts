'use client';

// 가이드로 들어오는 길(G-3): 주소 만들기와, 체험 학생을 고른 직후 한 번 뜨는 "어디부터 볼까요?" 시트의 상태.
import { useSyncExternalStore } from 'react';
import { store } from '@/components/storage';

/** 그 장의 가이드 주소 */
export const guideHref = (chapter?: string | null): string => (chapter ? `/guide?c=${chapter}` : '/guide');
/** 재생 목록(맨 위 카드 3장)을 바로 재생하는 주소 */
export const playlistHref = (list: string): string => `/guide?list=${list}`;

const KEY = 'hdh-where-first';
let pending = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** 체험 학생을 고른 직후 부른다. 이 브라우저에서 처음일 때만 시트를 띄운다 */
export function offerWhereFirst() {
  try {
    if (store.getItem(KEY) !== null) return;
  } catch {
    return;
  }
  pending = true;
  emit();
}

/** 시트를 닫는다(다시 뜨지 않게 적어 둔다) */
export function closeWhereFirst() {
  pending = false;
  try {
    store.setItem(KEY, '1');
  } catch {
    // 저장이 막힌 브라우저: 이번 방문 동안만
  }
  emit();
}

export function useWhereFirst(): boolean {
  return useSyncExternalStore(subscribe, () => pending, () => false);
}
