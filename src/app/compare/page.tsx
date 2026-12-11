import type { Metadata } from 'next';
import { Compare } from '@/features/compare/components/Compare';

export const metadata: Metadata = { title: '만약에 비교함 · HDH' };

export default function Page() {
  return <Compare />;
}
