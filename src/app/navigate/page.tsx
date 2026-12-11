import type { Metadata } from 'next';
import { NavigateScreen } from '@/features/navigate/components/NavigateScreen';

export const metadata: Metadata = { title: '졸업 내비게이션 · HDH' };

export default function Page() {
  return <NavigateScreen />;
}
