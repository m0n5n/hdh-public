'use client';

// 상담에서 정한 것 → 지금 할 일(이수 현황의 할 일 목록 맨 앞)
import { useMemo } from 'react';
import { consultTodos } from '@/lib/consult';
import { todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { consultTodoViews } from '../viewModel';
import { studentOf, useConsultStore } from '../store';

export function useConsultTodos() {
  const { studentId } = useApp();
  const saved = useConsultStore();
  const notes = studentOf(saved, studentId).notes;
  const today = todayIso();
  return useMemo(() => consultTodoViews(consultTodos(notes, today)), [notes, today]);
}

/** 학생이 받아들여 로드맵에 넣은 "교수 추천" 과목 코드 */
export function useRecommended(): ReadonlySet<string> {
  const { studentId } = useApp();
  const saved = useConsultStore();
  const list = studentOf(saved, studentId).recommended;
  return useMemo(() => new Set(list.map((m) => m.code)), [list]);
}
