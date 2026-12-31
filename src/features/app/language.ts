'use client';

// 화면 언어(D-091). 기본은 한국어이고, 고른 언어는 이 브라우저에만 남는다.
import { useSyncExternalStore } from 'react';
import { store } from '@/components/storage';
import { isLang, type Lang } from '@/lib/i18n';
import { onOtherTab } from './otherTabs';

const KEY = 'hdh-lang';
let lang: Lang | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const read = (): Lang => {
  if (lang) return lang;
  const saved = store.getItem(KEY);
  return (lang = isLang(saved) ? saved : 'ko');
};
onOtherTab([KEY], () => {
  lang = null;
  tell();
});

export function setLang(next: Lang) {
  lang = next;
  if (next === 'ko') store.removeItem(KEY);
  else store.setItem(KEY, next);
  tell();
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => 'ko',
  );
}
