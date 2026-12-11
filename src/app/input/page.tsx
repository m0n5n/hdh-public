import type { Metadata } from 'next';
import { Input } from '@/features/entry/components/Entry';

export const metadata: Metadata = { title: '이수 내역 넣기 · HDH' };

export default function Page() {
  return <Input />;
}
