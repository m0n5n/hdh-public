'use client';

// 학사일정 화면의 브라우저 상태: 체험용 기준 날짜와 캘린더 파일에서 뺀 일정. 브라우저 저장소(localStorage)에만 둔다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
// 오늘(한국 날짜)은 계산 모듈의 날짜 함수 하나만 가져온다(AF-1: 체험 데이터 묶음 ./demo/data를 첫 화면에서 받지 않게. todayIso와 같은 값)
import { schoolDate } from '@/lib/calendar/today';

const todayIso = () => schoolDate(Date.now());
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';

const KEY = 'hdh-calendar-v1';
const SavedSchema = z.object({
  /** 체험 모드에서 고른 기준 날짜(YYYY-MM-DD). null이면 오늘 */
  demoToday: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  /** 캘린더 파일에서 뺀 일정 id */
  excluded: z.array(z.string()).default([]),
  /** 시험 일정 점검에 넣은 자격증 id(자격증 카드에서 고른 것) */
  certPicks: z.array(z.string()).default([]),
});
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

export function useCalendarStore(): Saved {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

/** 알림을 고르는 기준 날짜: 체험으로 고른 날짜가 있으면 그 날, 없으면 브라우저의 오늘 */
export function useCalendarToday(): string {
  return useCalendarStore().demoToday ?? todayIso();
}

export const calendarActions = {
  setDemoToday: (d: string | null) => write({ ...read(), demoToday: d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null }),
  toggle: (id: string) => {
    const s = read();
    write({ ...s, excluded: s.excluded.includes(id) ? s.excluded.filter((x) => x !== id) : [...s.excluded, id] });
  },
  setExcluded: (ids: string[]) => write({ ...read(), excluded: ids }),
  toggleCert: (id: string) => {
    const s = read();
    write({ ...s, certPicks: s.certPicks.includes(id) ? s.certPicks.filter((x) => x !== id) : [...s.certPicks, id] });
  },
};
