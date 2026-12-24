import type { Metadata } from 'next';
import { landingStats } from '@/features/landing/stats.server';
import { About } from '@/features/about/components/About';

export const metadata: Metadata = { title: '서비스 소개 · HDH' };

export default function Page() {
  // 신뢰 숫자(자료 · 규칙 · 테스트 수)는 빌드 때 센다(T-2 → AN-4에 첫 화면에서 옮김)
  return <About stats={landingStats()} />;
}
