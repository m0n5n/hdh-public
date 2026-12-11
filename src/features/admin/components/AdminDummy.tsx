'use client';

// 운영자 화면 "더미 학생 기준" 통계 체험(S-2). 더미 학생(가상)만 센다. 실제 사용 기록과 섞지 않는다.
import { useMemo } from 'react';
import { cur } from '@/features/demo/data';
import { buildDummyStats, buildDummyView } from '@/features/admin/dummyStats';
import { DUMMY_META, loadDummyRecords } from '@/lib/school/dummyData';
import { ko } from '@/content/ko';
import { Bar, Card, Tag } from '@/components/ui';

export function AdminDummy() {
  const v = useMemo(() => buildDummyView(buildDummyStats(cur, loadDummyRecords()), DUMMY_META), []);
  return (
    <Card className="mt-4">
      <p className="flex flex-wrap items-center gap-2 text-section text-deep">
        {v.title} <Tag tone="warn">{ko.adminDummy.tag}</Tag>
      </p>
      <p className="mt-1 text-body">{v.lead}</p>
      <p className="text-caption text-muted">{v.sub}</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        <div>
          <p className="mb-1 text-caption font-bold">{ko.adminDummy.outlookTitle}</p>
          {v.outlook.map((o) => (
            <div key={o.label} className="flex min-h-[44px] items-center gap-2 text-caption">
              <span className="w-28">{o.label}</span>
              <div className="flex-1">
                <Bar value={o.count} max={v.max} />
              </div>
              <b className="w-16 text-right">
                {ko.adminDummy.people(o.count)} · {o.share}%
              </b>
            </div>
          ))}
          <p className="mt-1 text-caption font-bold">{ko.adminDummy.lateByTitle}</p>
          <ul className="text-caption">
            {v.lateBy.map((l) => (
              <li key={l.label}>
                {l.label} <b>{ko.adminDummy.people(l.count)}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-2">
          <p className="mb-1 text-caption font-bold">{ko.adminDummy.combosTitle}</p>
          {v.combos.map((c) => (
            <div key={c.label} className="flex min-h-[44px] items-center gap-2 text-caption">
              <span className="min-w-0 flex-1">{c.label}</span>
              <b>{ko.adminDummy.people(c.count)}</b>
            </div>
          ))}
          <p className="mt-2 text-caption">{v.facts}</p>
        </div>
      </div>
      <p className="mt-2 text-caption text-muted">{v.basis}</p>
    </Card>
  );
}
