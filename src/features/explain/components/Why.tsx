'use client';

// 숫자 옆의 작은 "왜?"(M-4): 누르면 그 숫자가 어떤 기록과 어떤 규칙으로 나왔는지 단계별로 보여 준다. 값은 ../viewModel.ts.
import { useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Sheet } from '@/components/sheet';
import type { ExplainView } from '../viewModel';

const e = ko.explain;
const FIRST_RECORDS = 8;

export function Why({ view, className = '' }: { view: ExplainView | null; className?: string }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (!view) return null;
  const records = all ? view.records : view.records.slice(0, FIRST_RECORDS);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={e.buttonLabel(view.title)}
        data-why={view.id}
        className={`hdh-press hdh-hit inline-flex min-h-[32px] min-w-[32px] flex-none items-center justify-center gap-0.5 rounded-chip border border-line bg-card px-1.5 text-small font-bold text-blue hover:bg-tint2 ${className}`}
      >
        <Icon name="question" size={16} />
        {e.button}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={view.title} closeLabel={e.close}>
        <div className="p-4">
          <p className="font-display text-section tabular-nums text-deep">{view.result}</p>
          <ol className="mt-3 space-y-2">
            {view.steps.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-tint text-caption font-bold tabular-nums text-deep">{i + 1}</span>
                <span className="min-w-0 flex-1 text-body text-ink">
                  {s.text}
                  {s.rule && (
                    <a href={s.rule.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex min-h-[32px] items-center gap-0.5 text-caption font-semibold text-blue underline underline-offset-2">
                      {e.rule}: {s.rule.label}
                      <Icon name="external" size={16} />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {view.records.length > 0 && (
            <section className="mt-4">
              <h3 className="text-caption font-bold text-muted">
                {e.records} · {view.recordsTotal}학점
              </h3>
              <ul className="mt-1 divide-y divide-line-soft">
                {records.map((r) => (
                  <li key={r.key} className="flex min-h-[40px] items-center gap-2 py-1">
                    <span className="min-w-0 flex-1">
                      <span className="block text-caption font-semibold text-ink">{r.label}</span>
                      {r.sub && <span className="block text-small text-muted">{r.sub}</span>}
                    </span>
                    <span className="flex-none text-caption font-bold tabular-nums text-deep">{r.credits}</span>
                  </li>
                ))}
              </ul>
              {view.records.length > FIRST_RECORDS && (
                <button type="button" onClick={() => setAll((v) => !v)} className="hdh-press mt-1 min-h-[44px] text-caption font-bold text-blue">
                  {all ? e.recordsLess : e.recordsMore(view.records.length - FIRST_RECORDS)}
                </button>
              )}
            </section>
          )}
          <p className="mt-4 text-small text-muted">{e.basis}</p>
        </div>
      </Sheet>
    </>
  );
}
