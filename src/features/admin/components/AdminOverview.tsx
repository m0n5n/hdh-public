'use client';

// 운영 대시보드 맨 위(D-059): 먼저 볼 네 칸, 목표 진로와 학교 자료, 트랙 조합. 값은 ../overviewView.ts.
import { useMemo } from 'react';
import demandJson from '@/data/dummy/demand.json';
import overviewJson from '@/data/dummy/overview.json';
import { Icon } from '@/components/icons';
import { DataTable, Section } from '@/components/page';
import { Button, Tag } from '@/components/ui';
import { adminText as t } from '@/content/admin';
import { cur } from '@/features/demo/data';
import type { FieldRow } from '@/lib/demand/overview';
import type { DemandFile, OverviewFile } from '@/lib/demand/sample';
import { saveCsv } from '../csv';
import { buildOverviewView, type SeasonalView, type Tile } from '../overviewView';

const file = overviewJson as unknown as OverviewFile;
const demand = demandJson as unknown as DemandFile;

function TileBox({ tile }: { tile: Tile }) {
  const { to } = tile;
  const body = (
    <>
      <span className="flex items-start justify-between gap-1 text-caption font-semibold text-muted">
        {tile.label}
        {to && <Icon name="chevron-down" size={16} className="mt-0.5 flex-none text-blue" />}
      </span>
      <span className="mt-1 block text-section tabular-nums text-deep">{tile.value}</span>
      <span className="block text-caption text-muted">{tile.sub}</span>
    </>
  );
  const box = 'block h-full w-full rounded-card bg-band p-4 text-left';
  if (!to) return <div className={box}>{body}</div>;
  return (
    <button type="button" className={`hdh-press hover:bg-tint ${box}`} onClick={() => document.getElementById(to)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
      {body}
    </button>
  );
}

export function AdminOverview({ onFail }: { onFail: () => void }) {
  const v = useMemo(() => buildOverviewView(file.overview, demand, cur), []);
  const f = t.field;
  const c = t.combo;
  const g = t.seasonal;
  const csv = (name: string, text: string) => (
    <Button size="sm" kind="secondary" icon="download" onClick={() => saveCsv(name, text) || onFail()}>
      {t.csv}
    </Button>
  );
  return (
    <div data-admin-overview>
      <p className="mb-3 mt-4 text-caption text-muted">{v.basis}</p>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4" data-admin-tiles>
        {v.tiles.map((x) => (
          <li key={x.id}>
            <TileBox tile={x} />
          </li>
        ))}
      </ul>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <div id="admin-field" className="min-w-0 scroll-mt-24">
          <Section card title={f.title} right={csv(f.csvName, v.field.csv)}>
            <p className="text-body font-semibold text-ink">{v.field.lead}</p>
            <p className="mb-2 text-caption text-muted">{f.use}</p>
            <DataTable<FieldRow>
              caption={f.title}
              rowKey={(r) => r.word}
              rows={v.field.rows}
              columns={[
                { key: 'word', label: f.columns.word, cell: (r) => r.word },
                { key: 'students', label: f.columns.students, align: 'right', cell: (r) => <b className="tabular-nums">{t.people(r.students)}</b> },
                { key: 'courses', label: f.columns.courses, align: 'right', cell: (r) => <span className="tabular-nums">{r.courses}</span> },
                { key: 'programs', label: f.columns.programs, align: 'right', cell: (r) => <span className={`tabular-nums ${r.programs === 0 ? 'font-bold text-warn' : ''}`}>{r.programs}</span> },
                { key: 'certs', label: f.columns.certs, align: 'right', cell: (r) => <span className="tabular-nums">{r.certs}</span> },
              ]}
              mobileRow={(r) => (
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-body font-semibold text-ink">{r.word}</span>
                    <span className="block text-caption text-muted">{f.mobile(r.courses, r.programs, r.certs)}</span>
                  </span>
                  <b className="flex-none tabular-nums text-deep">{t.people(r.students)}</b>
                </div>
              )}
            />
            {v.field.hidden && <p className="mt-2 text-caption text-muted">{v.field.hidden}</p>}
            <p className="mt-1 text-caption text-muted">{f.basis}</p>
          </Section>
        </div>
        <div id="admin-combo" className="min-w-0 scroll-mt-24">
          <Section card title={c.title} right={csv(c.csvName, v.combo.csv)}>
            <p className="text-body font-semibold text-ink">{v.combo.lead}</p>
            <p className="mb-2 text-caption text-muted">{c.use}</p>
            <ul data-admin-combos>
              {v.combo.rows.map((r) => (
                <li key={r.label} className="border-b border-line-soft py-3 last:border-b-0">
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-2 text-body font-semibold text-ink">
                      {r.label}
                      {r.inBook && <Tag>{c.book}</Tag>}
                    </span>
                    <b className="tabular-nums text-deep">{r.text}</b>
                  </span>
                </li>
              ))}
            </ul>
            {v.combo.hidden && <p className="mt-2 text-caption text-muted">{v.combo.hidden}</p>}
            <p className="mt-1 text-caption text-muted">{v.combo.inBook}</p>
          </Section>
        </div>
      </div>
      <div id="admin-seasonal" className="mt-4 scroll-mt-24">
        <Section card title={g.title} right={csv(g.csvName, v.seasonal.csv)}>
          <p className="text-body font-semibold text-ink">{v.seasonal.lead}</p>
          <p className="text-caption text-muted">{v.seasonal.sub}</p>
          <p className="mb-2 text-caption text-muted">{g.use}</p>
          <DataTable<SeasonalView>
            caption={g.title}
            rowKey={(r) => r.code}
            rows={v.seasonal.rows}
            columns={[
              { key: 'name', label: g.columns.name, cell: (r) => r.name },
              { key: 'semester', label: g.columns.semester, align: 'right', cell: (r) => r.semester },
              { key: 'students', label: g.columns.students, align: 'right', cell: (r) => <b className="tabular-nums">{r.students}</b> },
              { key: 'urgent', label: g.columns.urgent, align: 'right', cell: (r) => <span className="tabular-nums">{r.urgent}</span> },
              { key: 'open', label: g.columns.open(file.overview.seasonal.minStudents), align: 'right', cell: (r) => <span className={r.enough ? 'font-bold text-blue' : 'text-muted'}>{r.open}</span> },
            ]}
            mobileRow={(r) => (
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-body font-semibold text-ink">{r.name}</span>
                  <span className="block text-caption text-muted">{g.mobile(r.semester, r.urgent)}</span>
                </span>
                <span className="flex-none text-right">
                  <b className="block tabular-nums text-deep">{r.students}</b>
                  <span className={`block text-caption ${r.enough ? 'font-bold text-blue' : 'text-muted'}`}>{r.open}</span>
                </span>
              </div>
            )}
          />
          {v.seasonal.more && <p className="mt-2 text-caption text-muted">{v.seasonal.more}</p>}
          {v.seasonal.hidden && <p className="mt-1 text-caption text-muted">{v.seasonal.hidden}</p>}
        </Section>
      </div>
    </div>
  );
}
