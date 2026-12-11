'use client';

// 이수 현황(/status) = 이수 현황 · 졸업요건(옛 /requirements) · 교양 빙고(옛 /liberal-bingo).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 첫 탭 밖의 화면은 그 탭을 열 때 불러온다.
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { Status, Requirements } from './Status';

const LiberalBingo = dynamic(() => import('@/features/bingo/components/Bingo').then((m) => m.LiberalBingo), { loading: () => <TabLoading /> });

export function StatusScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="status">
      {tab === 'requirements' ? <Requirements /> : tab === 'liberal-bingo' ? <LiberalBingo /> : <Status />}
    </TabbedScreen>
  );
}
