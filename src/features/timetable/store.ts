'use client';

// 시간표 짜 보기의 판 A · B · C(학생 · 학기별). 체험 모드에서는 이 브라우저(localStorage)에만 둔다(AF-6).
// 판에는 놓은 과목(코드 · 분반 · 수업 시간 · 학점)만 둔다. 요약 숫자는 저장하지 않고 열 때마다 다시 센다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';
import { PLAN_IDS, type PlanEntry, type PlanId } from '@/lib/timetable';

const KEY = 'hdh-timetable-v1';
const EntrySchema = z.object({
  code: z.string(),
  credits: z.number(),
  sectionId: z.string().nullable(),
  meetings: z.array(z.object({ day: z.number().int().min(0).max(5), start: z.number(), end: z.number() })),
  outsideCap: z.boolean().optional(),
});
const BoardSchema = z.object({
  active: z.enum(PLAN_IDS),
  plans: z.object({ A: z.array(EntrySchema), B: z.array(EntrySchema), C: z.array(EntrySchema) }),
  /** 목록에 더한 과목(로드맵 밖) */
  extra: z.array(z.string()).max(30),
});
export type Board = { active: PlanId; plans: Record<PlanId, PlanEntry[]>; extra: string[] };
const SavedSchema = z.record(z.string(), BoardSchema);
type Saved = Record<string, Board>;

export const EMPTY_BOARD: Board = { active: 'A', plans: { A: [], B: [], C: [] }, extra: [] };
let state: Saved | null = null;
const listeners = new Set<() => void>();

function read(): Saved {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? (SavedSchema.parse(JSON.parse(raw)) as Saved) : {};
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
    // 저장할 수 없는 환경에서는 이번 방문 동안만 유지한다.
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

export const boardKey = (studentId: string, term: number) => `${studentId}:${term}`;

export function useBoard(key: string): Board {
  return useSyncExternalStore(
    subscribe,
    () => read()[key] ?? EMPTY_BOARD,
    () => EMPTY_BOARD,
  );
}

export const boardActions = {
  set: (key: string, fn: (b: Board) => Board) => write({ ...read(), [key]: fn(read()[key] ?? EMPTY_BOARD) }),
};
