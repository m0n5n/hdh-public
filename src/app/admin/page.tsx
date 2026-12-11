import type { Metadata } from 'next';
import { Admin } from '@/features/admin/components/Admin';

export const metadata: Metadata = { title: '운영 대시보드 · HDH' };

export default function Page() {
  return <Admin />;
}
