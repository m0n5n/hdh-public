import type { Metadata } from 'next';
import { Advisor } from '@/features/consult/components/Advisor';

export const metadata: Metadata = { title: '지도교수 화면 · HDH' };

export default function Page() {
  return <Advisor />;
}
