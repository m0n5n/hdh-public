import type { Metadata } from 'next';
import { TodoScreen } from '@/features/status/components/TodoScreen';

export const metadata: Metadata = { title: '할 일·학사일정 · HDH' };

export default function Page() {
  return <TodoScreen />;
}
