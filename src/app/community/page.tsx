import type { Metadata } from 'next';
import { Community } from '@/features/community/components/Community';

export const metadata: Metadata = { title: '조합 커뮤니티 · HDH' };

export default function Page() {
  return <Community />;
}
