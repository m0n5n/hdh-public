import type { Metadata } from 'next';
import { CareerScreen } from '@/features/career/components/CareerScreen';

export const metadata: Metadata = { title: '진로 목표 · HDH' };

export default function Page() {
  return <CareerScreen />;
}
