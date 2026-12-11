'use client';

// 지금 학생의 위험 신호와 상담 준비 카드. 계산은 lib/consult, 문장은 viewModel이 만든다.
import { useMemo } from 'react';
import { haptic } from '@/components/haptics';
import { loadCalendar } from '@/lib/calendar';
import type { ChangeRequest, ChangeCheck } from '@/lib/change';
import { collectSignals, loadConsultData, type ConsultCard, type RiskSignal } from '@/lib/consult';
import { consultCardOf } from './card';
import { checkRoadmap, isAttending } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { consultActions, studentOf, useConsultStore } from './store';

export const consultData = loadConsultData();
export const calendar = loadCalendar();

const creditsOf = (code: string) => cur.catalog.get(code)?.credits ?? 3;

/** 이 학생의 위험 신호. change를 주면 트랙 바꾸면? 신호도 찾는다 */
export function useSignals(change?: ChangeCheck | null): RiskSignal[] {
  const { student, assessment, representative } = useApp();
  return useMemo(() => {
    const roadmap = checkRoadmap(student, representative, cur);
    const p = student.plannedChange;
    const plannedChange = !!p && !!change && change.request.type === 'slot' && change.request.role === p.slot && change.request.unit === p.to;
    return collectSignals({ completedTerms: student.completedTerms, attending: isAttending(student, representative), assessment, roadmap, change, creditsOf, plannedChange });
  }, [student, assessment, representative, change]);
}

/** 상담 준비 카드(트랙 바꾸면? 화면에서 들어왔으면 그 바꾸기 신호까지) */
export function useConsultCard(): { card: ConsultCard; store: ReturnType<typeof studentOf> } {
  const { student, assessment, representative, studentId } = useApp();
  const saved = useConsultStore();
  // 트랙 바꾸면? 화면에서 들어오지 않았어도 바꾸려는 계획(plannedChange)이 있으면 그 바꾸기 신호를 넣는다(./card.ts)
  const changeReq = saved.change as ChangeRequest | null;
  const card = useMemo(() => consultCardOf({ student, assessment, representative, cur, changeReq }), [student, assessment, representative, changeReq]);
  return { card, store: studentOf(saved, studentId) };
}

/** 상담 준비로 간다. 트랙 바꾸면? 화면에서는 보던 바꾸기를 함께 넘긴다 */
export function usePrepare() {
  const { go, log } = useApp();
  return (change: ChangeRequest | null = null) => {
    consultActions.setChange(change);
    log('consult_card_create');
    haptic();
    go('consult-card');
  };
}

/** 상담 길찾기의 한 주제로 간다 */
export function useAsk() {
  const { go } = useApp();
  return (topic: Parameters<typeof consultActions.focus>[0]) => {
    consultActions.focus(topic);
    go('consult');
  };
}
