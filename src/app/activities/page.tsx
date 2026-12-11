import type { Metadata } from 'next';
import { Activities } from '@/features/status/components/Status';

export const metadata: Metadata = { title: '비교과·자격증 · HDH' };

export default function Page() {
  return <Activities />;
}
