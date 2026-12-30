'use client';

// 선택필수교양 한 줄(D-068): 영역마다 들었는지 · 넣었는지 · 비었는지. 값은 ../board.ts buildLiberalLine이 만든다.
import { useId, useState } from 'react';
import { records } from '@/content/records';
import { Icon } from '@/components/icons';
import { Collapse } from '@/components/ui';
import type { LiberalLine as View } from '../board';

const t = records.liberal;

export function LiberalLine({ view, onPick }: { view: View; onPick: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section aria-label={t.title} data-liberal-line={view.done ? 'done' : 'need'} className="my-2 rounded-card bg-card px-4 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-body font-semibold text-ink">
          {t.title} <span className="tabular-nums">{view.counts.join(' · ')}</span>{' '}
          <span className={view.done ? 'text-success' : 'text-warn'} data-liberal-note>
            {view.note}
          </span>
        </p>
        <ul className="flex flex-wrap gap-1">
          {view.areas.map((a) => (
            <li key={a.name} data-liberal-area={a.name} data-state={a.state} title={a.name} className={`inline-flex min-h-[28px] items-center gap-1 rounded-chip border px-2 text-caption ${a.state === 'empty' ? 'border-dashed border-line text-muted' : a.state === 'slot' ? 'border-dashed border-warn text-warn' : 'border-transparent bg-tint font-semibold text-deep'}`}>
              {(a.state === 'done' || a.state === 'planned') && <Icon name="check" size={16} className="flex-none" />}
              {a.short} <span className="font-normal">{a.stateText}</span>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex flex-wrap items-center gap-x-3">
          {!view.done && (
            <button type="button" onClick={onPick} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
              {t.pick}
              <Icon name="chevron-right" size={16} />
            </button>
          )}
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
            {open ? t.less : t.more}
            <Icon name="chevron-down" size={16} className="hdh-chevron" />
          </button>
        </div>
      </div>
      <Collapse open={open} id={id}>
        <dl className="space-y-1 pb-2 text-caption">
          {view.areas.map((a) => (
            <div key={a.name} className="flex flex-wrap gap-x-2">
              <dt className="w-36 flex-none font-bold text-ink">{a.name}</dt>
              <dd className="min-w-0 flex-1 text-ink">{a.courses.length > 0 ? a.courses.join(', ') : a.stateText}</dd>
            </div>
          ))}
        </dl>
        {[view.others, view.legacy, view.basis].map((x) => x && (
          <p key={x} className="pb-1 text-caption text-muted">
            {x}
          </p>
        ))}
      </Collapse>
    </section>
  );
}
