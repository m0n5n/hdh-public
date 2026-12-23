'use client';

// 운영 대시보드 맨 위 구역(AL-4): 다음 학기에 계획한 학생이 많은 과목 상위 10개, 학부 고르기, CSV. 값은 ../demandView.ts.
import { useMemo, useState } from 'react';
import demandJson from '@/data/dummy/demand.json';
import { Button, Select } from '@/components/ui';
import { DataTable } from '@/components/page';
import { ko } from '@/content/ko';
import { cur } from '@/features/demo/data';
import type { DemandFile } from '@/lib/demand/sample';
import { buildDemandView, type DemandRow } from '../demandView';
import { saveCsv } from '../csv';

const d = ko.adminDemand;
const file = demandJson as unknown as DemandFile;

export function AdminDemand({ onFail }: { onFail: () => void }) {
  const [aff, setAff] = useState('');
  const v = useMemo(() => buildDemandView(file, aff, cur), [aff]);
  const c = d.columns;
  return (
    <section aria-labelledby="demand-title" className="mb-8" data-admin-demand>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="demand-title" className="text-section text-deep">
          {v.title}
        </h2>
        <Button size="sm" kind="secondary" icon="download" onClick={() => saveCsv(v.csvName, v.csv) || onFail()}>
          {d.csv}
        </Button>
      </div>
      <p className="mb-3 text-caption text-muted" data-demand-basis>
        {v.basis}
      </p>
      <Select label={d.filter} value={aff} onChange={setAff} className="w-full md:w-64">
        {v.filters.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
      </Select>
      <div className="mt-2">
        <DataTable<DemandRow>
          caption={v.title}
          rowKey={(r) => r.code}
          rows={v.rows}
          empty={<p className="py-4 text-body text-muted">{d.none}</p>}
          columns={[
            { key: 'name', label: c.name, cell: (r) => r.name },
            { key: 'planned', label: c.planned, align: 'right', cell: (r) => <b className="tabular-nums">{r.planned}</b> },
            { key: 'required', label: c.required, align: 'right', cell: (r) => r.required },
            { key: 'delayed', label: c.delayed, align: 'right', cell: (r) => r.delayed },
            { key: 'sections', label: c.sections(file.timetable), align: 'right', cell: (r) => r.sections },
            { key: 'perSection', label: c.perSection, align: 'right', cell: (r) => r.perSection },
          ]}
          mobileRow={(r) => (
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block text-body font-semibold text-ink">{r.name}</span>
                <span className="block text-caption text-muted">{d.mobileLine(r.required, r.sections, r.perSection)}</span>
              </span>
              <b className="flex-none tabular-nums text-deep">{r.planned}</b>
            </div>
          )}
        />
      </div>
      {v.hidden && <p className="mt-2 text-caption text-muted">{v.hidden}</p>}
    </section>
  );
}
