'use client';

// 운영 대시보드의 "화면별 도움 됐어요 비율(날짜별)"(M-4). 체험에서는 이 브라우저에 쌓인 응답을 센다. 값은 ../viewModel.ts.
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import { Bar, Card, Tag } from '@/components/ui';
import { useFeedbackStore } from '../store';
import { buildFeedbackAdmin } from '../viewModel';

const f = ko.feedback;

export function AdminFeedback() {
  const list = useFeedbackStore();
  const view = useMemo(() => buildFeedbackAdmin(list), [list]);
  return (
    <Card className="mt-4">
      <p className="text-section text-deep">{f.adminTitle}</p>
      <p className="mb-2 text-caption text-muted">{f.adminSub}</p>
      {view.total === 0 ? (
        <p className="text-caption text-muted">{f.adminNone}</p>
      ) : (
        <>
          <div className="space-y-4">
            {view.days.map((d) => (
              <section key={d.day}>
                <h3 className="text-caption font-bold text-muted">{d.day}</h3>
                {d.rows.map((r) => (
                  <div key={r.screen} className="flex min-h-[44px] items-center gap-4 text-caption">
                    <span className="w-28 flex-none">{r.screen}</span>
                    <div className="flex-1">
                      <Bar value={r.up} max={r.total} label={`${r.screen} ${r.text}`} />
                    </div>
                    <b className="w-24 flex-none text-right tabular-nums">{r.text}</b>
                  </div>
                ))}
              </section>
            ))}
          </div>
          <p className="mt-3 text-caption font-bold text-muted">{f.adminReasons}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {view.reasons.map((r) => (
              <Tag key={r.id} tone="gray">{`${r.label} ${r.count}`}</Tag>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
