import type { Metadata } from 'next';
import { Notices } from '@/features/notices/components/Notices';

export const metadata: Metadata = { title: '공지 모아 보기 · HDH' };

export default function Page() {
  return <Notices />;
}
