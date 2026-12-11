import type { Metadata } from 'next';
import { OverseasCompare } from '@/features/overseas/components/Overseas';

export const metadata: Metadata = { title: '해외 프로그램 비교 · HDH' };

export default function Page() {
  return <OverseasCompare />;
}
