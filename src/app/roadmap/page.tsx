import type { Metadata } from 'next';
import { RoadmapScreen } from '@/features/roadmap/components/RoadmapScreen';

export const metadata: Metadata = { title: '진로 로드맵 · HDH' };

export default function Page() {
  return <RoadmapScreen />;
}
