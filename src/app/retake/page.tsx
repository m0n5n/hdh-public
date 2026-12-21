import type { Metadata } from 'next';
import { RetakeScreen } from '@/features/retake/components/RetakeScreen';

export const metadata: Metadata = { title: '재수강 계산기 · HDH' };

export default function Page() {
  return <RetakeScreen />;
}
