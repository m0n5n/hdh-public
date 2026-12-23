'use client';

// 진로 로드맵(/roadmap) = 내 로드맵 · 로드맵 목록(옛 /roadmaps) · 선배 로드맵(옛 /shared).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 첫 탭 밖의 화면은 그 탭을 열 때 불러온다.
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { RoadmapEditor } from './RoadmapEditor';

const Roadmaps = dynamic(() => import('./Roadmap').then((m) => m.Roadmaps), { loading: () => <TabLoading /> });
const Shared = dynamic(() => import('@/features/shared/components/Shared').then((m) => m.Shared), { loading: () => <TabLoading /> });

export function RoadmapScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="roadmap">
      {tab === 'roadmaps' ? <Roadmaps /> : tab === 'shared' ? <Shared /> : <RoadmapEditor />}
    </TabbedScreen>
  );
}
