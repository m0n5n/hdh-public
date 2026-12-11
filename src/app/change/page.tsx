import type { Metadata } from 'next';
import { Change } from '@/features/change/components/Change';

export const metadata: Metadata = { title: '트랙 바꾸면? · HDH' };

export default function Page() {
  return <Change />;
}
