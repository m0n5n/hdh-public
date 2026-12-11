'use client';

// 상담(/consult) = 물어볼 곳 · 상담 준비 카드(옛 /consult/card) · 질문으로 찾기(옛 /questions).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 첫 탭 밖의 화면은 그 탭을 열 때 불러온다.
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { ConsultFinder } from './ConsultFinder';

const ConsultPrep = dynamic(() => import('./ConsultPrep').then((m) => m.ConsultPrep), { loading: () => <TabLoading /> });
const Questions = dynamic(() => import('@/features/status/components/Status').then((m) => m.Questions), { loading: () => <TabLoading /> });

export function ConsultScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="consult">
      {tab === 'consult-card' ? <ConsultPrep /> : tab === 'questions' ? <Questions /> : <ConsultFinder />}
    </TabbedScreen>
  );
}
