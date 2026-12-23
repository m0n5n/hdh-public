'use client';

// 졸업요건(/status?tab=requirements) = 졸업요건 + 아래 "이수 현황" 펼침(AK-1). 교양 빙고(?tab=liberal-bingo)는 더 보기에서 들어온다.
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 예전 이수 현황 주소(/status)는 같은 화면을 펼친 채로 연다.
import dynamic from 'next/dynamic';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Section } from '@/components/page';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { Status, Requirements } from './Status';

const LiberalBingo = dynamic(() => import('@/features/bingo/components/Bingo').then((m) => m.LiberalBingo), { loading: () => <TabLoading /> });

export function StatusScreen() {
  const { tab } = useApp();
  if (tab === 'liberal-bingo')
    return (
      <TabbedScreen host="status">
        <LiberalBingo />
      </TabbedScreen>
    );
  return (
    <TabbedScreen host="status">
      <Requirements />
      <div id="status-detail" className="mt-8 scroll-mt-24" data-status-fold>
        <Section collapsible defaultOpen={tab === 'status'} title={ko.statusScreen.foldTitle}>
          <Status embedded />
        </Section>
      </div>
    </TabbedScreen>
  );
}
