import type { Metadata } from 'next';
import { ShareView } from '@/features/consult/components/ShareView';

// 공유받은 카드 내용은 주소의 # 뒤에만 있어 서버로 오지 않는다. 검색에 걸리지 않게 한다.
export const metadata: Metadata = { title: '공유받은 상담 카드 · HDH', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function Page() {
  return <ShareView />;
}
