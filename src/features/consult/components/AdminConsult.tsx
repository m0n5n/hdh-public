'use client';

// 운영 대시보드의 상담 연결 사용 수: 상담 카드·공유 링크를 만든 수와 주제별 길찾기 사용 수만 날짜별로(내용은 보지 않는다).
// 체험 모드에서는 이 브라우저의 사용 기록(usage_events와 같은 모양)을 세고, 로그인 서비스에서는 admin_consult_daily()를 그린다.
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import { Card, Tag } from '@/components/ui';
import { useApp } from '@/features/demo/appContext';
import { consultUsageByDay } from '../viewModel';
import { consultData } from '../useConsult';
import { isoOf } from '../time';

export function AdminConsult() {
  const { events } = useApp();
  const days = useMemo(() => consultUsageByDay(consultData, events.map((e) => ({ name: e.name, props: e.props, day: isoOf(e.at) }))), [events]);
  const c = ko.consult;
  return (
    <Card className="mt-4">
      <p className="text-section text-deep">{c.adminTitle}</p>
      <p className="mb-2 text-caption text-muted">{c.adminSub}</p>
      {days.length === 0 ? (
        <p className="text-caption text-muted">{c.adminEmpty}</p>
      ) : (
        <ul className="divide-y divide-tint">
          {days.map((d) => (
            <li key={d.day} className="flex min-h-[48px] flex-wrap items-center gap-2 py-2 text-caption">
              <b className="w-24 tabular-nums">{d.day}</b>
              <Tag>{`${c.adminCards} ${d.cards}`}</Tag>
              <Tag>{`${c.adminShares} ${d.shares}`}</Tag>
              {d.topics.map((t) => (
                <Tag key={t.topic} tone="gray">
                  {c.adminTopic(t.title, t.count)}
                </Tag>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
