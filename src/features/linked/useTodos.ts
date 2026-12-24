'use client';

// 홈과 할 일 화면의 할 일 목록 끝에 SW연계전공 신청 한 줄을 더한다(신청 기간에, 이어지는 트랙 학생에게만).
// home/useHub.ts는 모든 화면의 알림 종도 쓰므로, 연계전공 자료가 전 화면에 실리지 않게 여기서 따로 더한다(scripts/perf-budget.mts).
import { useMemo } from 'react';
import { useApp } from '@/features/demo/appContext';
import { cur } from '@/features/demo/data';
import type { HomeTodo } from '@/features/home/viewModel';
import { linkedTodo } from './viewModel';

export function useWithLinkedTodo(todos: readonly HomeTodo[], today: string): HomeTodo[] {
  const { student } = useApp();
  return useMemo(() => [...todos, ...linkedTodo(student, cur, today)], [todos, student, today]);
}
