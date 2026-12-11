import type { Metadata } from 'next';
import { TimetableLazy } from '@/features/timetable/components/TimetableLazy';

export const metadata: Metadata = { title: '시간표 짜 보기 · HDH' };

export default function Page() {
  return <TimetableLazy />;
}
