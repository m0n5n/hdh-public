import type { Metadata } from 'next';
import { Login } from '@/features/entry/components/Entry';

export const metadata: Metadata = { title: '로그인 · HDH' };

export default function Page() {
  return <Login />;
}
