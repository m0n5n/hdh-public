'use client';

// "1분 가이드 보기" 링크(G-3): 화면 ⓘ 시트, 빈 화면, 첫 화면 기능 소개에서 그 화면의 가이드 장으로 간다.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { guideHref } from '../entry';

export function GuideLink({ chapter, label = ko.manual.watch, className = '' }: { chapter?: string | null; label?: string; className?: string }) {
  return (
    <Link href={guideHref(chapter)} className={`hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline-offset-4 hover:underline ${className}`} data-guide-link={chapter ?? ''}>
      <Icon name="compass" size={16} />
      {label}
    </Link>
  );
}
