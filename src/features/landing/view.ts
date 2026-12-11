'use client';

// 첫 화면 화면 조각 값 받기(AA): 워커(./landing.worker.ts)에 맡기고, 워커를 못 쓰면 한가할 때 직접 센다(./compute.ts를 그때 불러온다).
// 같은 날이면 한 번만 센다(조각 다섯 개·첫 장면 카드·학기 복도가 같은 값을 나눠 쓴다). 값이 올 때까지 null(자리 표시).
import { useEffect, useState } from 'react';
import { GRADE_LABEL } from '@/features/demo/appContext';
import { useCalendarToday } from '@/features/calendar/store';
import { LANDING_STUDENT } from './features';
import type { LandingFragments } from './viewModel';

let cache: { today: string; view: LandingFragments | null; promise: Promise<LandingFragments> } | null = null;

function direct(today: string, gradeLabel: string): Promise<LandingFragments> {
  return import('./compute').then((m) => m.computeLandingView(today, gradeLabel));
}

function viaWorker(today: string, gradeLabel: string): Promise<LandingFragments> {
  return new Promise<LandingFragments>((resolve, reject) => {
    const worker = new Worker(new URL('./landing.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ today: string; view: LandingFragments }>) => {
      resolve(e.data.view);
      worker.terminate();
    };
    worker.onerror = (e) => {
      reject(e);
      worker.terminate();
    };
    worker.postMessage({ today, gradeLabel });
  });
}

/** 오늘 값(한 번만 센다) */
export function loadLandingView(today: string): Promise<LandingFragments> {
  if (cache?.today === today) return cache.promise;
  const gradeLabel = GRADE_LABEL[LANDING_STUDENT];
  const promise = (typeof Worker === 'undefined' ? direct(today, gradeLabel) : viaWorker(today, gradeLabel).catch(() => direct(today, gradeLabel))).then((view) => {
    if (cache?.today === today) cache.view = view;
    return view;
  });
  cache = { today, view: null, promise };
  return promise;
}

/** 화면 조각 값. 아직 세는 중이면 null */
export function useLandingView(): LandingFragments | null {
  const today = useCalendarToday();
  const [got, setGot] = useState<{ today: string; view: LandingFragments } | null>(() => (cache?.today === today && cache.view ? { today, view: cache.view } : null));
  useEffect(() => {
    let alive = true;
    loadLandingView(today).then((view) => alive && setGot({ today, view }), () => {});
    return () => {
      alive = false;
    };
  }, [today]);
  return got?.today === today ? got.view : null;
}
