import { HomePage } from '@/features/home/components/HomePage';
import { landingStats } from '@/features/landing/stats.server';

// 첫 화면의 믿을 수 있는 까닭 한 줄(시험 수 · 학교 자료 수)은 빌드 때 센다(features/landing/stats.server.ts)
export default function Page() {
  return <HomePage stats={landingStats()} />;
}
