import { HomePage } from '@/features/home/components/HomePage';
import { landingHero } from '@/features/landing/hero.server';
import { landingStats } from '@/features/landing/stats.server';

// 첫 화면의 신뢰 숫자(자료·규칙·테스트 수)는 빌드 때 센다(T-2, features/landing/stats.server.ts). 첫 장면의 실제 로드맵도 빌드 때 센다(AL-5, hero.server.ts)
export default function Page() {
  return <HomePage stats={landingStats()} hero={landingHero()} />;
}
