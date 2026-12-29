'use client';

// 운영 대시보드 "사용 빈도와 시점"(D-059): 날짜마다 어떤 기능을 몇 번 썼는지. 세는 규칙은 ../usageView.ts.
import { useMemo } from 'react';
import { DataTable, Section } from '@/components/page';
import { Button } from '@/components/ui';
import { adminText } from '@/content/admin';
import type { UsageEvent } from '@/features/demo/appContext';
import { saveCsv } from '../csv';
import { buildUsageView, USAGE_GROUPS, type UsageDay } from '../usageView';

const t = adminText.usage;

export function AdminUsage({ events, onFail }: { events: readonly UsageEvent[]; onFail: () => void }) {
  const v = useMemo(() => buildUsageView(events), [events]);
  return (
    <div className="mt-4" data-admin-usage>
      <Section
        card
        title={t.title}
        right={
          v && (
            <Button size="sm" kind="secondary" icon="download" onClick={() => saveCsv(t.csvName, v.csv) || onFail()}>
              {adminText.csv}
            </Button>
          )
        }
      >
        <p className="text-caption text-muted">{t.sub}</p>
        {v ? (
          <>
            <div className="mt-2">
              <DataTable<UsageDay>
                caption={t.title}
                rowKey={(r) => r.day}
                rows={v.rows}
                columns={[
                  { key: 'day', label: t.columns.day, cell: (r) => <span className="tabular-nums">{r.day}</span> },
                  { key: 'total', label: t.columns.total, align: 'right', cell: (r) => <b className="tabular-nums">{r.total}</b> },
                  ...USAGE_GROUPS.map((g) => ({ key: g, label: t.groups[g], align: 'right' as const, cell: (r: UsageDay) => <span className="tabular-nums">{r.counts[g]}</span> })),
                ]}
                mobileRow={(r) => (
                  <div className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-body font-semibold tabular-nums text-ink">{r.day}</span>
                      <span className="block text-caption text-muted">
                        {USAGE_GROUPS.filter((g) => r.counts[g] > 0)
                          .map((g) => `${t.groups[g]} ${r.counts[g]}`)
                          .join(' · ')}
                      </span>
                    </span>
                    <b className="flex-none tabular-nums text-deep">{t.times(r.total)}</b>
                  </div>
                )}
              />
            </div>
            {v.more && <p className="mt-2 text-caption text-muted">{v.more}</p>}
          </>
        ) : (
          <p className="mt-2 text-body text-ink">{t.empty}</p>
        )}
        <p className="mt-2 text-caption text-muted">{t.use}</p>
      </Section>
    </div>
  );
}
