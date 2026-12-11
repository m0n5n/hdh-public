import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Gallery } from '@/features/gallery/components/Gallery';

const dev = process.env.NODE_ENV === 'development';
export const metadata: Metadata = { title: dev ? '디자인 갤러리 · HDH' : 'HDH', robots: { index: false, follow: false } };

// 팀원·Figma 대조용 개발 화면: 배포 빌드에서는 열리지 않고 "찾는 화면이 없어요"를 보인다(개발 서버 npm run dev에서만, V-2)
export default function Page() {
  if (!dev) notFound();
  return <Gallery />;
}
