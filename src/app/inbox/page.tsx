import type { Metadata } from 'next';
import { Inbox } from '@/features/home/components/Inbox';

export const metadata: Metadata = { title: '알림함 · HDH' };

export default function Page() {
  return <Inbox />;
}
