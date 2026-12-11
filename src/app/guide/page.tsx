import type { Metadata } from 'next';
import { GuidePage } from '@/features/guide/components/GuidePage';

export const metadata: Metadata = { title: '사용 가이드 · HDH' };

export default function Page() {
  return <GuidePage />;
}
