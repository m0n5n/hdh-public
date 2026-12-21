import type { Metadata } from 'next';
import { HowTo } from '@/features/howto/components/HowTo';

export const metadata: Metadata = { title: '사용법 · HDH' };

export default function Page() {
  return <HowTo />;
}
