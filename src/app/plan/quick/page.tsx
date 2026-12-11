import type { Metadata } from 'next';
import { QuickPlan } from '@/features/quickPlan/components/QuickPlan';

export const metadata: Metadata = { title: '질문 3개로 계획 만들기 · HDH' };

export default function Page() {
  return <QuickPlan />;
}
