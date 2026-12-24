'use client';

// "확인 필요" 옆의 물어보기 링크(AN-5): 질문이 적힌 채 물어보기가 열린다. 보내기는 학생이 누른다.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { pathOf, withQuery } from '@/features/demo/appContext';

export function AskLink({ question }: { question: string }) {
  return (
    <Link href={withQuery(pathOf('consult'), 'q', question)} aria-label={`${ko.ask.link}: ${question}`} data-ask-link className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline-offset-4 hover:underline">
      {ko.ask.link}
      <Icon name="chevron-right" size={16} />
    </Link>
  );
}
