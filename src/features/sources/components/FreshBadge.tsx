'use client';

// 기준일 배지(M-6): 공지·모집 중 비교과·시간표·수업계획서·학사일정·자격증 일정에 같은 모양으로 단다.
// 기간이 지나면 주황 "새로 받아야 해요"를 함께 보이고, 누르면 자료 신뢰(/sources)의 그 자료로 간다.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { useCalendarToday } from '@/features/calendar/store';
import type { FreshKind } from '@/lib/freshness';
import { buildFreshBadge } from '../viewModel';

export function FreshBadge({ kind }: { kind: FreshKind }) {
  const today = useCalendarToday();
  const b = buildFreshBadge(kind, today);
  const look = b.stale ? 'border-warn-line bg-warn-bg text-warn' : 'border-line bg-raised text-muted';
  return (
    <Link href={b.href} aria-label={b.aria} data-fresh={kind} data-stale={b.stale} className={`hdh-press inline-flex min-h-[32px] flex-none items-center gap-1 rounded-chip border px-2 text-caption font-semibold tabular-nums ${look}`}>
      <Icon name={b.stale ? 'alert' : 'calendar'} size={16} />
      <span>{b.text}</span>
      {b.staleText && <span className="font-bold">· {b.staleText}</span>}
    </Link>
  );
}
