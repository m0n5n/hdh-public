'use client';

// "도움 됐나요?" 응답(M-4). 체험 모드는 브라우저 저장소에만 둔다. 로그인 서비스에서는 같은 값을 usage_events(feedback)로 보낸다(./viewModel.ts feedbackEvent).
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { addFeedback, FEEDBACK_REASONS, type FeedbackEntry } from './viewModel';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';

const KEY = 'hdh-feedback-v1';
const EntrySchema = z.object({
  screen: z.string(),
  result: z.enum(['up', 'down']),
  reasons: z.array(z.enum(FEEDBACK_REASONS)).default([]),
  memo: z.string().optional(),
  day: z.string(),
  studentId: z.string(),
});
const SavedSchema = z.array(EntrySchema);

let state: FeedbackEntry[] | null = null;
const listeners = new Set<() => void>();
const EMPTY: FeedbackEntry[] = [];

function read(): FeedbackEntry[] {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? SavedSchema.parse(JSON.parse(raw)) : [];
  } catch {
    state = [];
  }
  return state;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
onOtherTab([KEY], () => {
  state = null;
  listeners.forEach((l) => l());
});

export function useFeedbackStore(): FeedbackEntry[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function saveFeedback(entry: FeedbackEntry) {
  state = addFeedback(read(), entry);
  try {
    store.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장할 수 없는 환경에서는 이번 방문 동안만 둔다
  }
  listeners.forEach((l) => l());
}
