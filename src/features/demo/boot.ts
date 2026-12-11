'use client';

// 처음 그릴 때 가벼운 상태로 시작할지(AF-1). 저장한 체험 상태 · 내 정보 · 바로가기(#kim/roadmap)가 있으면 전체 상태로 시작한다.
import { store } from '@/components/storage';
import { STUDENT_ORDER } from './appContext';
import { isLitePath } from './LiteProvider';
import { currentStudentKey } from './renamed';

/** 체험 상태(로드맵 · 사용 기록 · 세션)와 내 정보를 두는 브라우저 저장 키(./state.tsx도 이 이름을 쓴다) */
export const DEMO_STORE_KEY = 'hdh-demo-v1';
export const MY_STORE_KEY = 'hdh-me-v1';

/** 주소 끝의 바로가기(./state.tsx fromHash와 같은 이름들) */
export function hasJump(): boolean {
  const [raw] = window.location.hash.replace(/^#\/?/, '').split('/');
  const a = currentStudentKey(raw);
  return a === 'admin' || a === 'advisor' || a === 'me' || (STUDENT_ORDER as readonly string[]).includes(a);
}

export function startsLite(pathname: string): boolean {
  if (!isLitePath(pathname) || hasJump()) return false;
  try {
    if (store.getItem(MY_STORE_KEY)) return false;
    const raw = store.getItem(DEMO_STORE_KEY);
    if (raw && (JSON.parse(raw) as { session?: { signedIn?: boolean } })?.session?.signedIn) return false;
  } catch {
    return false;
  }
  return true;
}
