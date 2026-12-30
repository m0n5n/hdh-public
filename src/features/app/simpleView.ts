'use client';

// 간단히 보기(AO-5): 처음 온 학생에게는 홈과 로드맵에서 꼭 필요한 것만 보인다. 기본은 켜짐이고, 전체 보기를 고르면 이 브라우저에 남는다.
// 시연 투어와 사용 가이드 장면은 전체 화면의 자리를 가리키므로 그동안은 전체 보기로 그린다.
import { useSyncExternalStore } from 'react';
import { store } from '@/components/storage';
import { useApp } from '@/features/demo/appContext';
import { onOtherTab } from '@/features/app/otherTabs';
import { useTourState } from '@/features/guide/coach/store';

const KEY = 'hdh-view';
const FULL = 'full';
let state: boolean | null = null;
const listeners = new Set<() => void>();
const read = (): boolean => (state ??= store.getItem(KEY) !== FULL);
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
onOtherTab([KEY], () => {
  state = null;
  tell();
});

export function setSimpleView(simple: boolean) {
  state = simple;
  if (simple) store.removeItem(KEY);
  else store.setItem(KEY, FULL);
  tell();
}

export function useSimpleView(): boolean {
  const on = useSyncExternalStore(subscribe, read, () => true);
  const tour = useTourState();
  const { inScene } = useApp();
  return on && !tour.active && !inScene;
}
