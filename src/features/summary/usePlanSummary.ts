'use client';

// 내 졸업 계획 3문장·자주 묻는 다섯 가지 값 모으기(T-1). 기준 계획은 state.tsx의 대표 로드맵(= lib/change referenceRoadmap)이고,
// 엔진 값 모으기는 ./compute.ts(로그인 전 첫 화면 조각과 같은 함수), 문장은 ./viewModel.ts가 한다. 홈과 통합 검색 답 카드가 함께 쓴다.
import { useMemo } from 'react';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import type { Destination } from '@/features/demo/screens';
import { planSummaryBase, planSummaryOf } from './compute';
import type { PlanSummary } from './viewModel';

export function usePlanSummary(todos: readonly { title: string; to: Destination }[] = []): PlanSummary {
  const { student, representative, reference, isDept } = useApp();
  const input = useMemo(() => ({ student, representative, reference, isDept, cur }), [student, representative, reference, isDept]);
  const base = useMemo(() => planSummaryBase(input), [input]);
  return useMemo(() => planSummaryOf(input, base, todos), [input, base, todos]);
}
