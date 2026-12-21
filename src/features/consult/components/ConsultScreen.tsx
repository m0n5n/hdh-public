'use client';

// 상담(/consult) = 물어볼 곳(+ 아래 질문 찾기 검색) · 상담 준비 카드(옛 /consult/card).
// AK-1: 질문으로 찾기(옛 /questions · ?tab=questions)는 물어볼 곳 아래 검색으로 합쳤다. 예전 주소는 그 검색을 펼친 채로 연다.
import dynamic from 'next/dynamic';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Section } from '@/components/page';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { ConsultFinder } from './ConsultFinder';

const ConsultPrep = dynamic(() => import('./ConsultPrep').then((m) => m.ConsultPrep), { loading: () => <TabLoading /> });
const Questions = dynamic(() => import('@/features/status/components/Status').then((m) => m.Questions), { loading: () => <TabLoading /> });

export function ConsultScreen() {
  const { tab } = useApp();
  if (tab === 'consult-card')
    return (
      <TabbedScreen host="consult">
        <ConsultPrep />
      </TabbedScreen>
    );
  return (
    <TabbedScreen host="consult">
      <ConsultFinder />
      <div id="questions" className="mt-8 scroll-mt-24" data-questions-fold>
        <Section collapsible defaultOpen={tab === 'questions'} title={ko.qa.title}>
          <Questions embedded />
        </Section>
      </div>
    </TabbedScreen>
  );
}
