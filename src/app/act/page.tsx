import type { Metadata } from 'next';
import { GroupHub } from '@/features/hub/components/GroupHub';

export const metadata: Metadata = { title: '활동 · HDH' };

export default function Page() {
  return <GroupHub group="act" />;
}
