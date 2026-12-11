import type { Metadata } from 'next';
import { Sources } from '@/features/sources/components/Sources';

export const metadata: Metadata = { title: '자료 신뢰 · HDH' };

export default function Page() {
  return <Sources />;
}
