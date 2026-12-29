'use client';

// 상담(/consult) = 물어보기(+ 아래 자주 묻는 고민 여섯, 맨 아래 상담 카드 단추) · 상담 준비 카드(옛 /consult/card).
// AN-5: 질문으로 찾기(옛 /questions · ?tab=questions)는 물어보기가 대신한다. 예전 주소는 이 화면이 그대로 연다(?q= 질문도 적힌 채로).
import dynamic from 'next/dynamic';
import { Icon } from '@/components/icons';
import { IconBadge, SURFACE } from '@/components/ui';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { Ask } from '@/features/ask/components/Ask';
import { usePrepare } from '../useConsult';
import { ConsultFinder } from './ConsultFinder';

const ConsultPrep = dynamic(() => import('./ConsultPrep').then((m) => m.ConsultPrep), { loading: () => <TabLoading /> });

export function ConsultScreen() {
  const { tab, role } = useApp();
  const prepare = usePrepare();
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
      {/* 물어본 다음 일은 하나: 상담 카드. 커뮤니티 줄과 같은 모양(주요 단추는 보내기 하나) */}
      {role === 'student' && (
        <button type="button" data-consult-card-cta onClick={() => prepare(null)} className={`hdh-press mt-6 flex min-h-[64px] w-full items-center gap-3 rounded-card p-4 text-left ${SURFACE[1]}`}>
          <IconBadge icon="list" size="sm" />
          <span className="min-w-0 flex-1 text-body font-bold text-ink">{ko.consult.makeCard}</span>
          <Icon name="chevron-right" size={16} className="flex-none text-muted" />
        </button>
      )}
    </TabbedScreen>
  );
}
