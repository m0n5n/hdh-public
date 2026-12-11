'use client';

// 장면 틀(G-1): 실제 화면 부품을 체험 학생 값으로 브라우저 틀(PC)·휴대폰 틀 안에 그린다. 영상이 아니다.
// 가이드 안의 격리된 상태(AppProvider scene)라서 주소·저장소를 건드리지 않고, 장면 안의 화면 이동은 장면 안에서만 일어난다.
// 틀 안은 논리 폭(휴대폰 390 · 태블릿 820 · PC 1120)으로 그리고 transform: scale로 자리에 맞춘다. 내용은 inert + aria-hidden(자막이 대신 읽힌다).
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { AppProvider, useApp, type StudentId } from '@/features/demo/state';
import type { Destination, ScreenId } from '@/features/demo/screens';
import { SiteHeader } from '@/features/demo/SiteFrame';
import { PageInfoHost } from '@/components/pageInfo';
import { ko } from '@/content/ko';
import type { StageScreen } from '../schema';

const wait = () => <div className="h-40" data-guide-loading />;
const SCREENS: Record<StageScreen, ComponentType> = {
  login: dynamic(() => import('@/features/entry/components/Entry').then((m) => m.Login), { ssr: false, loading: wait }),
  input: dynamic(() => import('@/features/entry/components/Entry').then((m) => m.Input), { ssr: false, loading: wait }),
  home: dynamic(() => import('@/features/home/components/HomeHub').then((m) => m.HomeHub), { ssr: false, loading: wait }),
  'plan-quick': dynamic(() => import('@/features/quickPlan/components/QuickPlan').then((m) => m.QuickPlan), { ssr: false, loading: wait }),
  roadmap: dynamic(() => import('@/features/roadmap/components/RoadmapScreen').then((m) => m.RoadmapScreen), { ssr: false, loading: wait }),
  timetable: dynamic(() => import('@/features/timetable/components/Timetable').then((m) => m.Timetable), { ssr: false, loading: wait }),
  change: dynamic(() => import('@/features/change/components/Change').then((m) => m.Change), { ssr: false, loading: wait }),
  status: dynamic(() => import('@/features/status/components/StatusScreen').then((m) => m.StatusScreen), { ssr: false, loading: wait }),
  activities: dynamic(() => import('@/features/status/components/Status').then((m) => m.Activities), { ssr: false, loading: wait }),
  todo: dynamic(() => import('@/features/status/components/TodoScreen').then((m) => m.TodoScreen), { ssr: false, loading: wait }),
  consult: dynamic(() => import('@/features/consult/components/ConsultScreen').then((m) => m.ConsultScreen), { ssr: false, loading: wait }),
};

export type Device = 'phone' | 'tablet' | 'pc';
export const DEVICE = { phone: { width: 390, height: 560 }, tablet: { width: 820, height: 620 }, pc: { width: 1120, height: 680 } } as const;
export const deviceOf = (viewportWidth: number): Device => (viewportWidth < 640 ? 'phone' : viewportWidth < 1024 ? 'tablet' : 'pc');

function SceneBody() {
  const { screen } = useApp();
  const Screen = (SCREENS as Partial<Record<ScreenId, ComponentType>>)[screen];
  return (
    <div className="min-h-full bg-page" data-guide-scene={screen}>
      <SiteHeader />
      <div className="mx-auto w-full max-w-[1264px] px-4 pb-12 pt-6 lg:px-8 lg:pt-8">
        <PageInfoHost>{Screen ? <Screen /> : null}</PageInfoHost>
      </div>
    </div>
  );
}

/**
 * scroller: 틀 안에서 스크롤되는 상자(재생기가 대상을 찾고 스크롤한다). overlay: 커서·강조·말풍선 층(틀과 같은 크기, 축소하지 않은 화면 좌표).
 * sceneKey가 바뀌면 화면을 처음 상태로 새로 그린다.
 */
export function Stage({ student, screen, guest, sceneKey, scroller, overlay }: { student: string; screen: Destination; guest: boolean; sceneKey: string; scroller: RefObject<HTMLDivElement | null>; overlay: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ device: Device; scale: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const device = deviceOf(window.innerWidth);
      const w = box.current?.clientWidth ?? DEVICE[device].width;
      setFit({ device, scale: Math.min(1, w / DEVICE[device].width) });
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (box.current) ro?.observe(box.current);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  const device = fit?.device ?? 'pc';
  const size = DEVICE[device];
  const scale = fit?.scale ?? 1;
  return (
    <div ref={box} className={device === 'phone' ? 'mx-auto w-full max-w-[390px]' : 'w-full'} data-guide-device={device}>
      <div className={`overflow-hidden border border-line bg-card shadow-e2 ${device === 'phone' ? 'rounded-panel border-4 border-ink' : 'rounded-card'}`}>
        {/* 틀 머리: PC는 브라우저 틀(점 세 개 + 주소 칸), 휴대폰은 위 스피커 자리 */}
        {device === 'phone' ? (
          <div aria-hidden className="flex h-6 items-center justify-center bg-ink">
            <span className="h-1 w-12 rounded-pill bg-muted" />
          </div>
        ) : (
          <div aria-hidden className="flex h-9 items-center gap-2 border-b border-line bg-band px-4">
            <span className="h-2 w-2 rounded-full bg-line" />
            <span className="h-2 w-2 rounded-full bg-line" />
            <span className="h-2 w-2 rounded-full bg-line" />
            <span className="ml-2 flex h-5 flex-1 items-center rounded-pill bg-card px-3 text-small text-muted">{ko.manual.player.address}</span>
          </div>
        )}
        <div className="relative overflow-hidden" style={{ height: size.height * scale }} data-guide-viewport>
          {fit && (
            <div
              ref={scroller}
              // 재생 화면은 보기만 한다: 누르기·초점·화면 낭독기에서 뺀다(자막과 단계 설명이 대신한다)
              inert
              aria-hidden
              className="hdh-guide-scroller absolute left-0 top-0 origin-top-left overflow-y-auto overflow-x-hidden"
              style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
            >
              <AppProvider key={sceneKey} scene={{ studentId: guest ? null : (student as StudentId), screen }}>
                <SceneBody />
              </AppProvider>
            </div>
          )}
          {overlay}
        </div>
      </div>
    </div>
  );
}
