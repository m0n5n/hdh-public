'use client';

import { useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { useApp } from '@/features/demo/appContext';
import type { Roadmap } from '@/lib/roadmap';
import { afterRows } from '../map';


/** 졸업 후 5년(시트 안): 1~5년 차를 한 줄씩 */
export function AfterGraduation({ roadmap }: { roadmap: Roadmap }) {
  const { updateRoadmap } = useApp();
  // AK-2: 빈 칸은 하나만 보이고 "더하기"로 다음 해를 연다
  const [extra, setExtra] = useState(0);
  const { rows, canAdd } = afterRows(roadmap.afterGraduation, extra);
  const set = (year: number, text: string) =>
    updateRoadmap(roadmap.id, (r) => ({ ...r, afterFor: undefined, afterGraduation: [...r.afterGraduation.filter((a) => a.year !== year), ...(text ? [{ year, text }] : [])].sort((a, b) => a.year - b.year) }));
  return (
    <div className="space-y-2 p-4" data-after-graduation>
      <p className="text-caption text-muted">{ko.roadmapMap.afterHint}</p>
      {rows.map((r) => (
        <label key={r.year} className="block text-caption text-muted">
          {ko.roadmapMap.afterYear(r.year)}
          <textarea value={r.text} maxLength={500} onChange={(e) => set(r.year, e.target.value)} rows={2} className="mt-1 w-full rounded-box border border-field p-2 text-body text-ink" placeholder={r.year === 1 ? '예: 데이터 직무 신입으로 입사' : ''} />
        </label>
      ))}
      {canAdd && (
        <button type="button" onClick={() => setExtra((n) => n + 1)} data-after-add className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          <Icon name="plus" size={16} /> {ko.roadmapMap.afterAdd}
        </button>
      )}
    </div>
  );
}

