'use client';

// 업데이트 노트(/changes, M-6): 날짜별 바뀐 점. 값은 ../viewModel.ts, 데이터는 src/data/changes/changes.json
import { ko } from '@/content/ko';
import { Card, PageTitle, Tag } from '@/components/ui';
import { buildChangesView } from '../viewModel';

const TONE = { feature: 'blue', data: 'success', design: 'info', fix: 'warn' } as const;

export function Changes() {
  const v = buildChangesView();
  return (
    <div className="lg:max-w-[760px]">
      <PageTitle title={ko.changes.title} sub={ko.changes.sub} />
      <p className="mb-4 text-body font-semibold text-ink">{v.lead}</p>
      <ol className="space-y-6">
        {v.days.map((d) => (
          <li key={d.date}>
            <h2 className="mb-2 text-section tabular-nums text-deep">
              <time dateTime={d.date}>{d.label}</time>
            </h2>
            <ul className="space-y-2">
              {d.items.map((it) => (
                <li key={`${it.title}-${it.ref}`}>
                  <Card>
                    <p className="mb-1 flex flex-wrap items-center gap-2">
                      <Tag tone={TONE[it.kind]}>{it.kindLabel}</Tag>
                      {it.ref && <span className="text-caption text-muted">{it.ref}</span>}
                    </p>
                    <h3 className="text-body font-bold text-ink">{it.title}</h3>
                    <p className="mt-1 text-caption text-muted">{it.body}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
