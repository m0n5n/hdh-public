'use client';

// 코치 상태(G-2, 예전 시연 투어 M-4): 켜짐·지금 목록·지금 단계. 브라우저 저장소에 두어 화면을 옮기거나 새로 고쳐도 이어 간다.
// 본 장 표시(가이드 목차의 체크)도 여기서 저장한다.
import { useSyncExternalStore } from 'react';
import { coachSteps, TOUR_LIST, TOUR_OFF, tourReducer, type CoachList, type TourAction, type TourState } from './viewModel';
import { store } from '@/components/storage';

const KEY = 'hdh-tour-v1';
const SEEN_KEY = 'hdh-manual-v1';

let state: TourState | null = null;
let seen: readonly string[] | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function read(): TourState {
  if (state) return state;
  try {
    const v = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<TourState> | null;
    const list = typeof v?.list === 'string' ? v.list : TOUR_LIST;
    const count = coachSteps(list).length;
    state = v && typeof v.active === 'boolean' && Number.isInteger(v.index) && count > 0 ? { active: v.active, index: Math.min(Math.max(0, v.index!), count - 1), list } : TOUR_OFF;
  } catch {
    state = TOUR_OFF;
  }
  return state;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useTourState(): TourState {
  return useSyncExternalStore(subscribe, read, () => TOUR_OFF);
}

export function tourDispatch(action: TourAction) {
  const now = read();
  const list = action.type === 'start' ? (action.list ?? TOUR_LIST) : now.list;
  const count = coachSteps(list).length;
  if (count === 0) return;
  const next = tourReducer(now, action, count);
  // 장 하나를 끝까지 따라 했으면 본 장으로 적는다
  if (now.active && !next.active && action.type === 'next' && now.list !== TOUR_LIST) markSeen(now.list);
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장할 수 없으면 이번 방문 동안만
  }
  emit();
}

/** 코치(시연 투어·직접 해 보기)가 켜져 있는지 */
export const coachActive = (): boolean => read().active;

/** 시연 투어(1장 + 4장 + 5장) 시작 */
export const startTour = () => tourDispatch({ type: 'start' });
/** "직접 해 보기": 그 장을 실제 화면에서 따라 한다 */
export const startCoach = (list: CoachList) => tourDispatch({ type: 'start', list });

function readSeen(): readonly string[] {
  if (seen) return seen;
  try {
    const v = JSON.parse(store.getItem(SEEN_KEY) ?? 'null') as { seen?: unknown } | null;
    seen = Array.isArray(v?.seen) ? v.seen.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    seen = [];
  }
  return seen;
}
const NONE: readonly string[] = [];

/** 본 장(끝까지 재생했거나 끝까지 따라 한 장)의 id */
export function useSeenChapters(): readonly string[] {
  return useSyncExternalStore(subscribe, readSeen, () => NONE);
}

export function markSeen(chapter: string) {
  const now = readSeen();
  if (now.includes(chapter)) return;
  seen = [...now, chapter];
  try {
    store.setItem(SEEN_KEY, JSON.stringify({ seen }));
  } catch {
    // 저장할 수 없으면 이번 방문 동안만
  }
  emit();
}
