'use client';

// 처음이에요 안내(T-2)를 봤는지. 브라우저 저장소(store)에 한 줄만 둔다(내 데이터 내보내기·지우기 대상: lib/backup STORE_KEYS 'prefs').
// 처음 홈에 들어온 때 한 번 보이고 그때 본 것으로 적는다. 도움 › 기능 한눈에·도움 첫 화면의 "처음 안내 다시 보기"가 지운다.
import { store } from '@/components/storage';

export const GUIDE_KEY = 'hdh-guide-seen';

export function guideSeen(): boolean {
  try {
    return store.getItem(GUIDE_KEY) !== null;
  } catch {
    return true;
  }
}

export function markGuideSeen() {
  try {
    store.setItem(GUIDE_KEY, '1');
  } catch {
    // 저장이 막힌 브라우저: 이번 방문 동안은 메모리(store)
  }
}

export function resetGuide() {
  try {
    store.removeItem(GUIDE_KEY);
  } catch {
    // 무시
  }
}
