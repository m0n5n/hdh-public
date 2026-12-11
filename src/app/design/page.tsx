import type { Metadata } from 'next';
import { Design } from '@/features/explore/components/Plan';

export const metadata: Metadata = { title: '전공 설계 · HDH' };

export default function Page() {
  return <Design />;
}
