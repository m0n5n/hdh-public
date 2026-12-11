// 출처 칩 하나(D-012): 같은 뜻에는 모든 화면에서 같은 칩을 쓴다. 색 + 아이콘 + 글자를 함께 써서 색만으로 뜻을 전하지 않는다.
//   school     학교 자료 · 확인일(초록, 확인 표시)
//   syllabus   수업계획서 기준(파랑, 목록)
//   estimate   HDH 추정(보라, 나침반)
//   unverified 학교 확인 필요(주황, 주의)
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon, type IconName } from './icons';

export type SourceKind = 'school' | 'syllabus' | 'estimate' | 'unverified';

const LOOK: Record<SourceKind, { icon: IconName; className: string }> = {
  school: { icon: 'check', className: 'border-success-line bg-success-bg text-success' },
  syllabus: { icon: 'list', className: 'border-info-line bg-info-bg text-info' },
  estimate: { icon: 'compass', className: 'border-kind-program-bg bg-kind-program-bg text-kind-program' },
  unverified: { icon: 'alert', className: 'border-warn-line bg-warn-bg text-warn' },
};

/**
 * 출처 칩. date: 학교 자료의 확인일("2026-11-26"), year: 수업계획서 학년도. children이 있으면 기본 글자 대신 쓴다.
 * href: 자료 신뢰 페이지(/sources#src-…, M-4)의 그 자료. 있으면 칩을 누를 수 있다
 */
export function SourceBadge({ kind, date, year, children, href }: { kind: SourceKind; date?: string; year?: number; children?: ReactNode; href?: string }) {
  const s = ko.source;
  const { icon, className } = LOOK[kind];
  const text = children ?? (kind === 'school' ? s.school(date) : kind === 'syllabus' ? s.syllabus(year) : kind === 'estimate' ? s.estimate : s.unverified);
  const face = `inline-flex min-h-[32px] flex-none items-center gap-1 rounded-chip border px-2 text-caption font-semibold ${className}`;
  if (href)
    return (
      <Link href={href} className={`hdh-press hdh-hit ${face} underline-offset-2 hover:underline`} title={s.trustLink}>
        <Icon name={icon} size={16} />
        {text}
        <Icon name="chevron-right" size={16} />
      </Link>
    );
  return (
    <span className={face}>
      <Icon name={icon} size={16} />
      {text}
    </span>
  );
}
