import type { Metadata } from 'next';
import { Changes } from '@/features/changes/components/Changes';

export const metadata: Metadata = { title: '업데이트 노트 · HDH' };

export default function Page() {
  return <Changes />;
}
