import type { Metadata } from 'next';
import { ConsultScreen } from '@/features/consult/components/ConsultScreen';

export const metadata: Metadata = { title: '상담 · HDH' };

export default function Page() {
  return <ConsultScreen />;
}
