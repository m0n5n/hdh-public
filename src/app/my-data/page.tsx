import type { Metadata } from 'next';
import { MyData } from '@/features/mydata/components/MyData';

export const metadata: Metadata = { title: '내 데이터 · HDH' };

export default function Page() {
  return <MyData />;
}
