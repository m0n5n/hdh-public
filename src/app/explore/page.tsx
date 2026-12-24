import type { Metadata } from 'next';
import { Pairs } from '@/features/explore/components/Pairs';

export const metadata: Metadata = { title: '트랙 조합 · HDH' };

export default function Page() {
  return <Pairs />;
}
