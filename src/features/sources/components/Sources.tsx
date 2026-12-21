'use client';

// 자료 신뢰(/sources, M-4): 사이트가 쓰는 자료마다 출처·확인일·건수·추정·확인 필요·다시 받을 때. 값은 ../viewModel.ts.
import { useEffect } from 'react';
import { ko } from '@/content/ko';
import { Card, PageTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Basis } from '@/features/demo/Basis';
import { buildSourcesView } from '../viewModel';
import { useCalendarToday } from '@/features/calendar/store';

const t = ko.trust;

/** embedded: 소개(/about) 안 "자료 신뢰" 구역(AK-1). 화면 제목·기준 시트 줄을 그리지 않는다 */
export function Sources({ embedded = false }: { embedded?: boolean } = {}) {
  const view = buildSourcesView(useCalendarToday());
  // 출처 배지에서 왔으면(#src-…) 그 자료로 내린다
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id.startsWith('src-')) document.getElementById(id)?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <div>
      {!embedded && <PageTitle title={t.title} sub={t.sub} />}
      <p className="mb-4 text-body font-semibold text-ink">{view.summary}</p>
      <ul className="grid gap-4 lg:grid-cols-2">
        {view.rows.map((r) => (
          <li key={r.id} id={r.anchor} className="min-w-0 scroll-mt-24">
            <Card className="h-full">
              <h2 className="text-section text-deep">{r.name}</h2>
              <p className="mt-1 text-caption tabular-nums text-muted">
                {r.count} · {r.checkedAt} · {r.files}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {r.estimate && <Tag tone="gray" icon="compass">{r.estimate}</Tag>}
                {r.unverified && <Tag tone="warn" icon="alert">{r.unverified}</Tag>}
                {r.refreshNow && <Tag tone="warn" icon="alert">{r.refreshNow}</Tag>}
                <Tag tone={r.late ? 'warn' : 'blue'} icon="calendar">
                  {r.due ?? r.refresh}
                </Tag>
              </div>
              {r.due && <p className="mt-1 text-small text-muted">{r.refresh}</p>}
              {r.links.length > 0 && (
                <div className="mt-2">
                  <p className="text-caption font-bold text-muted">{t.links}</p>
                  <ul className="mt-1 space-y-0.5">
                    {r.links.map((l) => (
                      <li key={l} className="min-w-0">
                        <a href={l} target="_blank" rel="noreferrer" className="flex min-h-[32px] w-full min-w-0 items-center gap-1 text-caption text-blue underline underline-offset-2">
                          <span className="min-w-0 truncate">{l.replace(/^https?:\/\//, '')}</span>
                          <Icon name="external" size={16} className="flex-none" />
                        </a>
                      </li>
                    ))}
                  </ul>
                  {r.moreLinks && <p className="text-small text-muted">{r.moreLinks}</p>}
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-caption text-muted">{t.generated}</p>
      {!embedded && <Basis />}
    </div>
  );
}
