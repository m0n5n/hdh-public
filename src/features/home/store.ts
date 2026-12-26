'use client';

// 홈 허브의 브라우저 상태(M-2): 학기 사이클 체크(학기별), 알림 읽음, 졸업 내비 경고를 처음 본 날. 학생마다 따로, 브라우저 저장소에만 둔다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { toggleCheck } from '@/lib/calendar';
import { markAllRead, markRead, markUnread, pruneRead, trackFirstSeen } from '@/lib/inbox';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';

const KEY = 'hdh-hub-v1';
const StudentSchema = z.object({
  /** 학기(예: "2026-2") → 체크한 항목 id */
  checks: z.record(z.string(), z.array(z.string())).default({}),
  /** 읽은 알림 id */
  read: z.array(z.string()).default([]),
  /** 졸업 내비 경고 id → 처음 본 날 */
  seen: z.record(z.string(), z.string()).default({}),
});
export type HubStudentState = z.infer<typeof StudentSchema>;
const SavedSchema = z.record(z.string(), StudentSchema);
type Saved = z.infer<typeof SavedSchema>;

const EMPTY_STUDENT: HubStudentState = { checks: {}, read: [], seen: {} };
let state: Saved | null = null;
const listeners = new Set<() => void>();

function read(): Saved {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? SavedSchema.parse(JSON.parse(raw)) : {};
  } catch {
    state = {};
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
const SERVER: Saved = {};

export function useHubStore(studentId: string): HubStudentState {
  const all = useSyncExternalStore(subscribe, read, () => SERVER);
  return all[studentId] ?? EMPTY_STUDENT;
}

const update = (studentId: string, fn: (s: HubStudentState) => HubStudentState) => {
  const all = read();
  write({ ...all, [studentId]: fn(all[studentId] ?? EMPTY_STUDENT) });
};

export const hubActions = {
  toggleCheck: (studentId: string, termKey: string, id: string) => update(studentId, (s) => ({ ...s, checks: toggleCheck(s.checks, termKey, id) })),
  markRead: (studentId: string, id: string) => update(studentId, (s) => ({ ...s, read: markRead(s.read, id) })),
  markUnread: (studentId: string, id: string) => update(studentId, (s) => ({ ...s, read: markUnread(s.read, id) })),
  markAllRead: (studentId: string, ids: readonly string[]) => update(studentId, (s) => ({ ...s, read: markAllRead(ids.map((id) => ({ id })), s.read) })),
  /** 지금 목록에 없는 읽음 기록 지우기 */
  prune: (studentId: string, ids: readonly string[]) => {
    const s = read()[studentId] ?? EMPTY_STUDENT;
    const next = pruneRead(ids.map((id) => ({ id })), s.read);
    if (next.length !== s.read.length) update(studentId, (x) => ({ ...x, read: next }));
  },
  /** 졸업 내비 경고를 처음 본 날 갱신(바뀐 것이 없으면 저장하지 않는다) */
  seeWarnings: (studentId: string, ids: readonly string[], today: string) => {
    const s = read()[studentId] ?? EMPTY_STUDENT;
    const next = trackFirstSeen(s.seen, ids, today);
    if (next !== s.seen) update(studentId, (x) => ({ ...x, seen: { ...next } }));
  },
};
