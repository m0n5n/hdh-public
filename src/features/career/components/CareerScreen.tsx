'use client';

// 진로 목표(/career) = 진로 목표 패키지 · 대학원(옛 /grad).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 첫 탭 밖의 화면은 그 탭을 열 때 불러온다.
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { Career } from './Career';

const Grad = dynamic(() => import('@/features/grad/components/Grad').then((m) => m.Grad), { loading: () => <TabLoading /> });

export function CareerScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="career">
      {tab === 'grad' ? <Grad /> : <Career />}
    </TabbedScreen>
  );
}
