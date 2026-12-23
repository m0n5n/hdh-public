import type { Metadata } from 'next';
import { CardPage } from '@/features/hub/components/CardPage';

export const metadata: Metadata = { title: '더 보기 · HDH' };

export default function Page() {
  return <CardPage id="lab" />;
}
