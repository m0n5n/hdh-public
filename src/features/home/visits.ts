'use client';

// 방문 기록(V-3): 마지막 방문 날과 방문한 날 수를 브라우저 저장소에만 둔다(지난 방문 뒤 바뀐 것 · 홈 화면에 추가 안내는 두 번째 방문부터).
// 날짜 계산은 ./comeBack.ts(순수 함수). 저장이 막히면(사생활 보호 모드 등) 조용히 이번 방문 동안만 기억한다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { store } from '@/components/storage';
import { NO_VISITS, visitOn, type Visits } from './comeBack';

const KEY = 'hdh-visits-v1';
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const VisitsSchema = z.object({
  visits: z.number().int().min(0).default(0),
  last: DATE.nullable().default(null),
  prev: DATE.nullable().default(null),
  dismissed: DATE.nullable().default(null),
});

let state: Visits | null = null;
const listeners = new Set<() => void>();

function read(): Visits {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? VisitsSchema.parse(JSON.parse(raw)) : NO_VISITS;
  } catch {
    state = NO_VISITS;
  }
  return state;
}

function write(next: Visits) {
  if (next === state) return;
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장할 수 없으면 이번 방문 동안만
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useVisits(): Visits {
  return useSyncExternalStore(subscribe, read, () => NO_VISITS);
}

export const visitActions = {
  /** 오늘 방문을 더한다(같은 날이면 그대로) */
  record: (today: string) => write(visitOn(read(), today)),
  /** 지난 방문 뒤 바뀐 것 줄을 닫는다(다음 방문까지 안 보임) */
  dismiss: () => {
    const v = read();
    if (v.prev) write({ ...v, dismissed: v.prev });
  },
};
