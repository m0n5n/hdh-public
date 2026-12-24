'use client';

// 상담(/consult) = 물어보기(+ 아래 자주 묻는 고민 여섯) · 상담 준비 카드(옛 /consult/card).
// AN-5: 질문으로 찾기(옛 /questions · ?tab=questions)는 물어보기가 대신한다. 예전 주소는 이 화면이 그대로 연다(?q= 질문도 적힌 채로).
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { Ask } from '@/features/ask/components/Ask';
import { ConsultFinder } from './ConsultFinder';

const ConsultPrep = dynamic(() => import('./ConsultPrep').then((m) => m.ConsultPrep), { loading: () => <TabLoading /> });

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
      <Ask />
      <div className="mt-10">
        <ConsultFinder />
      </div>
    </TabbedScreen>
  );
}
