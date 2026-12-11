import type { Metadata } from 'next';
import { Privacy } from '@/features/mydata/components/Privacy';

export const metadata: Metadata = { title: '개인정보 · HDH' };

export default function Page() {
  return <Privacy />;
}
