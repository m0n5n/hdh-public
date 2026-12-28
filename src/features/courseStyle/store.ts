'use client';

// 수업 스타일의 브라우저 상태: "내 공부 스타일"(고르지 않아도 됨). 체험 모드라 브라우저 저장소(localStorage)에만 둔다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { STUDY_STYLES, type StudyStyle } from '@/lib/curriculum/style';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';

const KEY = 'hdh-course-style-v1';
const SavedSchema = z.object({ studyStyle: z.enum(STUDY_STYLES).nullable().default(null) });
type Saved = z.infer<typeof SavedSchema>;
const empty = (): Saved => SavedSchema.parse({});

let state: Saved | null = null;
const listeners = new Set<() => void>();

function read(): Saved {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? SavedSchema.parse(JSON.parse(raw)) : empty();
  } catch {
    state = empty();
  }
  return state;
}

function write(next: Saved) {
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장할 수 없는 환경에서는 화면 안에서만 유지한다.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
onOtherTab([KEY], () => {
  state = null;
  listeners.forEach((l) => l());
});
const SERVER = empty();

export function useStyleStore(): Saved {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

export const styleActions = {
  setStudyStyle: (v: StudyStyle | null) => write({ ...read(), studyStyle: v }),
};
