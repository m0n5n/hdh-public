'use client';

// 할 일(/todo) = 할 일 · 학사일정(옛 /calendar) · 학기 돌아보기(옛 /wrapped, 학기 끝 카드).
// 합친 화면(V-2, docs/decisions.md D-020): 탭은 주소(?tab=)로 고른다. 첫 탭 밖의 화면은 그 탭을 열 때 불러온다.
import dynamic from 'next/dynamic';
import { useApp } from '@/features/demo/appContext';
import { TabbedScreen } from '@/features/hub/components/ScreenTabs';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { TodoDetail } from './Status';

const CalendarScreen = dynamic(() => import('@/features/calendar/components/Calendar').then((m) => m.CalendarScreen), { loading: () => <TabLoading /> });
const Wrapped = dynamic(() => import('@/features/wrapped/components/Wrapped').then((m) => m.Wrapped), { loading: () => <TabLoading /> });

export function TodoScreen() {
  const { tab } = useApp();
  return (
    <TabbedScreen host="todo">
      {tab === 'calendar' ? <CalendarScreen /> : tab === 'wrapped' ? <Wrapped /> : <TodoDetail />}
    </TabbedScreen>
  );
}
