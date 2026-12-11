'use client';

// 시간표 짜 보기는 이 화면에서만 쓰는 끌기 · 격자 코드가 커서 화면에 들어올 때 따로 받는다(AF-6, next/dynamic).
import dynamic from 'next/dynamic';
import { LoadingState } from '@/components/ui';
import { ko } from '@/content/ko';

export const TimetableLazy = dynamic(() => import('./Timetable').then((m) => m.Timetable), { ssr: false, loading: () => <LoadingState title={ko.timetable.title} /> });
