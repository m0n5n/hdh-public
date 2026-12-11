'use client';

// 졸업 내비(/navigate) = 졸업 내비 · 휴학하면?(옛 /timemachine) · 졸업장 미리보기(옛 /diploma-preview).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 첫 탭 밖의 화면은 그 탭을 열 때 불러온다.
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { Navigate } from './Navigate';

const TimeMachine = dynamic(() => import('@/features/timemachine/components/TimeMachine').then((m) => m.TimeMachine), { loading: () => <TabLoading /> });
const DiplomaPreview = dynamic(() => import('@/features/diploma/components/DiplomaPreview').then((m) => m.DiplomaPreview), { loading: () => <TabLoading /> });

export function NavigateScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="navigate">
      {tab === 'timemachine' ? <TimeMachine /> : tab === 'diploma-preview' ? <DiplomaPreview /> : <Navigate />}
    </TabbedScreen>
  );
}
