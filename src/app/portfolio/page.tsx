import type { Metadata } from 'next';
import { Portfolio } from '@/features/portfolio/components/Portfolio';

export const metadata: Metadata = { title: '포트폴리오 · HDH' };

export default function Page() {
  return <Portfolio />;
}
