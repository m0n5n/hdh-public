import type { Metadata } from 'next';
import { Settings } from '@/features/hub/components/Settings';

export const metadata: Metadata = { title: '설정 · HDH' };

export default function Page() {
  return <Settings />;
}
