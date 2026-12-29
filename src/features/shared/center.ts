'use client';

// 센터가 올린 추천 로드맵과 가린 예시(D-059). 체험 모드는 브라우저 저장소에만 둔다: 운영 대시보드에서 올리면 같은 브라우저의 학생 화면(선배 · 추천 로드맵)에 보인다.
// 로그인 서비스에서는 shared_roadmaps 표와 운영자 정책이 이 자리를 맡는다(docs/feature-plan.md 관리자 기능).
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';
import { SharedRoadmapSchema, type SharedRoadmap } from '@/lib/roadmap/schema';

const KEY = 'hdh-center-v1';
export const MAX_POSTED = 5;
const CenterSchema = z.object({
  posted: z.array(SharedRoadmapSchema).max(MAX_POSTED).default([]),
  /** 학생 화면에서 가린 로드맵 id */
  hidden: z.array(z.string()).default([]),
});
export type CenterSaved = z.infer<typeof CenterSchema>;

const EMPTY: CenterSaved = { posted: [], hidden: [] };
let state: CenterSaved | null = null;
const listeners = new Set<() => void>();

function read(): CenterSaved {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? CenterSchema.parse(JSON.parse(raw)) : EMPTY;
  } catch {
    state = EMPTY;
  }
  return state;
}
function write(next: CenterSaved) {
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장할 수 없는 환경에서는 이번 방문 동안만 둔다
  }
  listeners.forEach((l) => l());
}
onOtherTab([KEY], () => {
  state = null;
  listeners.forEach((l) => l());
});
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useCenter = (): CenterSaved => useSyncExternalStore(subscribe, read, () => EMPTY);

export function postRoadmap(r: SharedRoadmap): boolean {
  const now = read();
  if (now.posted.length >= MAX_POSTED) return false;
  write({ ...now, posted: [r, ...now.posted] });
  return true;
}
export function removePosted(id: string) {
  const now = read();
  write({ posted: now.posted.filter((r) => r.id !== id), hidden: now.hidden.filter((x) => x !== id) });
}
export function showShared(id: string, on: boolean) {
  const now = read();
  write({ ...now, hidden: on ? now.hidden.filter((x) => x !== id) : [...new Set([...now.hidden, id])] });
}
export const resetCenter = () => write(EMPTY);

/** 학생 화면에 보일 목록: 센터가 올린 것 먼저, 가린 것은 뺀다 */
export const visibleShared = (saved: CenterSaved, samples: readonly SharedRoadmap[]): SharedRoadmap[] => [...saved.posted, ...samples].filter((r) => !saved.hidden.includes(r.id));
