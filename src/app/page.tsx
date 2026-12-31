import { HomePage } from '@/features/home/components/HomePage';
import { landingStats } from '@/features/landing/stats.server';

export default function Page() {
  return <HomePage stats={landingStats()} />;
}
