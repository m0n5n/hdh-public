'use client';

// 코치(G-2): 시연 투어(주소 ?tour=1, 첫 화면 "3분 둘러보기")와 가이드의 "직접 해 보기". 화면 층(CoachLayer.tsx)은 켤 때만 불러온다.
import { lazy, Suspense, useEffect } from 'react';
import { tourDispatch, useTourState } from './store';

const CoachLayer = lazy(() => import('./CoachLayer'));

export function Coach() {
  const tour = useTourState();
  // 주소에 ?tour=1이 있으면 시연 투어를 처음부터 시작한다
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tour') === '1') tourDispatch({ type: 'start' });
  }, []);
  if (!tour.active) return null;
  return (
    <Suspense fallback={null}>
      <CoachLayer index={tour.index} list={tour.list} />
    </Suspense>
  );
}
