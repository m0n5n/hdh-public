import type { Metadata } from 'next';
import { CardPage } from '@/features/hub/components/CardPage';

export const metadata: Metadata = { title: '만약에 · HDH' };

export default function Page() {
  return <CardPage id="whatif" />;
}
