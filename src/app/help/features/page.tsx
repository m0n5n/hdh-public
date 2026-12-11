import type { Metadata } from 'next';
import { FeatureFinder } from '@/features/hub/components/FeatureFinder';

export const metadata: Metadata = { title: '기능 한눈에 · HDH' };

export default function Page() {
  return <FeatureFinder />;
}
