import type { Metadata } from 'next';
import { Recommend } from '@/features/explore/components/Plan';

export const metadata: Metadata = { title: '트랙 추천 · HDH' };

export default function Page() {
  return <Recommend />;
}
