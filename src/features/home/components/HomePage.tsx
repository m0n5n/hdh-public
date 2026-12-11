'use client';

// "/": 체험 학생을 골랐거나 내 정보로 들어왔으면 홈 허브, 아니면 로그인 전 첫 화면(T-2). stats는 빌드 때 센 신뢰 숫자(src/app/page.tsx).
// 홈 허브(./HomeHub.tsx)는 알림함·학기 사이클·할 일 계산을 모두 가져와 무겁다. 로그인 전 첫 화면에서는 받지 않게 따로 불러온다
// (T-4 성능, next/dynamic: node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md).
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { ko } from '@/content/ko';
import { LoadingState } from '@/components/ui';
import { useApp } from '@/features/demo/appContext';
import { Landing } from '@/features/landing/components/Landing';
import type { LandingStats } from '@/features/landing/stats';

const HomeHub = dynamic(() => import('./HomeHub').then((m) => m.HomeHub), { ssr: false, loading: () => <LoadingState title={ko.ui.loading} /> });

const GuidedDemo = dynamic(() => import('@/features/guided-demo/GuidedDemo').then((m) => m.GuidedDemo), { ssr: false, loading: () => <LoadingState title={ko.ui.loading} /> });

export function HomePage({ stats }: { stats?: LandingStats }) {
  const { signedIn, role } = useApp();
  const search = useSearchParams();
  if (search?.get('demo') === '1') return <GuidedDemo />;
  return signedIn && role === 'student' ? <HomeHub /> : <Landing stats={stats} />;
}
