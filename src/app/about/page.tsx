import type { Metadata } from 'next';
import { About } from '@/features/about/components/About';

export const metadata: Metadata = { title: '서비스 소개 · HDH' };

export default function Page() {
  return <About />;
}
