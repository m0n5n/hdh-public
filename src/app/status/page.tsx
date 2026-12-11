import type { Metadata } from 'next';
import { StatusScreen } from '@/features/status/components/StatusScreen';

export const metadata: Metadata = { title: '이수 현황 · HDH' };

export default function Page() {
  return <StatusScreen />;
}
