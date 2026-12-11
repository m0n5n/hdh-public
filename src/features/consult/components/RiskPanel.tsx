'use client';

// 이수 현황·진로 로드맵·트랙 바꾸면? 화면의 "사이트가 찾은 확인할 점": 위험 신호마다 "이건 ○○에 물어보세요" 칩과 "상담 준비" 버튼.
import { useMemo } from 'react';
import type { ChangeCheck, ChangeRequest } from '@/lib/change';
import { ko } from '@/content/ko';
import { Button, Card, SectionTitle } from '@/components/ui';
import { cur } from '@/features/demo/data';
import { signalViews } from '../viewModel';
import { consultData, useAsk, usePrepare, useSignals } from '../useConsult';
import { SignalList } from './CardView';

export function PrepareButton({ change = null }: { change?: ChangeRequest | null }) {
  const prepare = usePrepare();
  return (
    <Button kind="secondary" icon="list" onClick={() => prepare(change)}>
      {ko.consult.prepare}
    </Button>
  );
}

/** 위험 신호 목록. 신호가 없으면 아무것도 그리지 않는다(change를 주면 그 바꾸기 신호도 본다) */
export function RiskPanel({ change, request, className = '', prepare = true }: { change?: ChangeCheck | null; request?: ChangeRequest | null; className?: string; /** 제목 옆에 상담 준비 버튼이 이미 있으면 false */ prepare?: boolean }) {
  const signals = useSignals(change);
  const views = useMemo(() => signalViews(cur, consultData, signals), [signals]);
  const ask = useAsk();
  if (views.length === 0) return null;
  return (
    <Card className={`no-print ${className}`}>
      <SectionTitle className="mb-2" right={prepare ? <PrepareButton change={request ?? null} /> : undefined}>
        {ko.consult.signalsTitle}
      </SectionTitle>
      <SignalList signals={views} onAsk={(s) => ask(s.topic)} />
    </Card>
  );
}
