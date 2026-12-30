'use client';
// K-MOOC 칸의 과목 시트 안(AF-5): 이수 시간(동영상 분 · 학습인정 시간) → 예상 학점, 본교 개발 강좌, 진행 단계, 인정받는 순서와 원문 링크.
// 값과 문장은 kmoocView.ts가 만든다. 여기서는 그리기와 입력만.
import { useState } from 'react';
import { FIELD } from '@/components/ui';
import { ko } from '@/content/ko';
import type { KmoocStep, PlanItem } from '@/lib/roadmap';
import { KmoocGuide } from './KmoocGuide';
import { kmoocItemView, withKmoocStep, withKmoocTime } from '../kmoocView';

type CustomItem = Extract<PlanItem, { kind: 'custom' }>;
const k = ko.kmooc;

export function KmoocPanel({ item, onChange }: { item: CustomItem; onChange: (next: CustomItem) => void }) {
  const v = kmoocItemView(item);
  const [unit, setUnit] = useState<'minutes' | 'hours'>(v.time?.unit ?? 'minutes');
  const [raw, setRaw] = useState(v.time ? String(v.time.value) : '');
  return (
    <div data-kmooc-panel className="space-y-3 rounded-box border border-line p-3 text-caption">
      <p className="font-bold text-ink" data-kmooc-sub>
        {v.sub}
      </p>
      <KmoocGuide />
      <div>
        <p className="mb-1 font-bold text-muted">{k.timeLabel}</p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={unit}
            onChange={(e) => {
              const u = e.target.value as 'minutes' | 'hours';
              setUnit(u);
              if (raw.trim() !== '') onChange(withKmoocTime(item, u, raw));
            }}
            className={FIELD}
            aria-label={k.timeLabel}
          >
            {(['minutes', 'hours'] as const).map((u) => (
              <option key={u} value={u}>
                {k.unit[u]}
              </option>
            ))}
          </select>
          <input
            inputMode="numeric"
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              onChange(withKmoocTime(item, unit, e.target.value));
            }}
            className={`w-28 ${FIELD}`}
            aria-label={k.timeAria(k.unit[unit])}
            data-kmooc-time
          />
          <span className="tabular-nums font-bold text-ink" data-kmooc-right>
            {v.right}
          </span>
        </div>
        {v.hint && <p className="mt-1 text-warn">{v.hint}</p>}
        <p className="mt-1 text-muted">{v.table}</p>
      </div>
      <label className="flex min-h-[44px] items-center gap-2">
        <input type="checkbox" checked={v.inHouse} onChange={(e) => onChange({ ...item, inHouse: e.target.checked || undefined })} />
        {k.inHouse}
      </label>
      <label className="block">
        <span className="mb-1 block font-bold text-muted">{k.stepLabel}</span>
        <select value={v.step} onChange={(e) => onChange(withKmoocStep(item, e.target.value as KmoocStep))} className={`w-full ${FIELD}`} data-kmooc-step>
          {v.steps.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-muted">{v.counts}</span>
      </label>
      <div>
        <p className="mb-1 font-bold text-muted">{k.procedureTitle}</p>
        <ol className="list-decimal space-y-0.5 pl-5 text-ink">
          {v.procedure.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="mt-1 text-muted">{v.deadline}</p>
        <p className="text-muted">{v.limits}</p>
        <a href={v.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-[44px] items-center font-bold text-blue underline underline-offset-4">
          {k.source}
        </a>
      </div>
    </div>
  );
}
