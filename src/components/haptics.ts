'use client';

// 휴대폰 진동(D-013, 선택 기능). navigator.vibrate를 지원하는 기기(안드로이드 크롬 등)에서만 아주 짧게(design/tokens.json haptics.ms) 떤다.
// 로드맵에 과목 넣기, 요건 완료 표시, 빙고 줄 완성, 상담 카드 만들기 같은 주요 순간에만 부른다. iOS처럼 지원하지 않으면 아무 일도 없다.
// 더보기의 "누를 때 진동"으로 끌 수 있고(기본 켬), 움직임 줄이기를 켜면 진동도 끈다. 설정은 브라우저 저장소에 두고, 저장이 막혀도 동작한다.
import { useSyncExternalStore } from 'react';
import { isReducedMotion, useMotionPreference } from './motion';
import { store } from '@/components/storage';

const STORAGE_KEY = 'hdh-haptics';
const CHANGE_EVENT = 'hdh-haptics-change';
/** 진동 길이(ms). design/tokens.json haptics.ms와 같다 */
export const HAPTIC_MS = 10;

/** 이번 화면에서만 기억하는 값(저장이 막힌 브라우저) */
let memory: boolean | null = null;

function readOff(): boolean {
  try {
    return store.getItem(STORAGE_KEY) === 'off';
  } catch {
    return memory === false;
  }
}

export function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** 주요 순간의 짧은 진동. 지원하지 않거나, 꺼 두었거나, 움직임 줄이기면 아무 일도 없다 */
export function haptic(): void {
  if (!canVibrate() || readOff() || isReducedMotion()) return;
  try {
    navigator.vibrate(HAPTIC_MS);
  } catch {
    // 막힌 기기: 진동 없이 그대로
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** on: 설정(기본 켬), supported: 기기가 진동을 지원하는지, blocked: 움직임 줄이기로 꺼져 있는지 */
export function useHapticsPreference(): { on: boolean; supported: boolean; blocked: boolean; setOn: (on: boolean) => void } {
  const off = useSyncExternalStore(subscribe, readOff, () => false);
  const supported = useSyncExternalStore(subscribe, canVibrate, () => false);
  const { reduced } = useMotionPreference();
  const setOn = (on: boolean) => {
    memory = on;
    try {
      if (on) store.removeItem(STORAGE_KEY);
      else store.setItem(STORAGE_KEY, 'off');
    } catch {
      // 저장이 막힌 브라우저: 이번 화면에서만 적용한다
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  return { on: !off, supported, blocked: reduced, setOn };
}
