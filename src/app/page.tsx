import { HomePage } from '@/features/home/components/HomePage';
import { pairTable } from '@/features/landing/pairs.server';

// 첫 화면의 트랙 두 개 고르기 카드가 읽는 표는 빌드 때 만든다(AN-4, features/landing/pairs.server.ts)
export default function Page() {
  return <HomePage pairs={pairTable()} />;
}
