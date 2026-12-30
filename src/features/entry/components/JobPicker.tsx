'use client';

// 목표 직무 고르기(신입생 시작 · 목표 단계 함께): 고른 트랙 · 학과의 진로가 먼저, 많으면 접어 둔다. 목록은 ../viewModel.ts jobGroups.
import { useState, type ReactNode } from 'react';
import { Chip, MoreChip } from '@/components/ui';
import { entrySelf } from '@/content/entrySelf';
import type { JobGroup } from '../viewModel';

export function JobPicker({ groups, value, onPick, children }: { groups: readonly JobGroup[]; value: string; onPick: (id: string) => void; /** 마지막 묶음에 이어 붙일 칩(직접 쓰기) */ children?: ReactNode }) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const books = groups.length > 1;
  return (
    <div className="mt-1 space-y-3" data-job-picker>
      {groups.map((g, at) => {
        const all = open.includes(g.key);
        const first = g.jobs.length - g.hidden;
        const id = `jobs-${g.key}`;
        return (
          <div key={g.key} data-job-group={g.key}>
            {books && <p className="text-caption font-semibold text-muted">{g.title}</p>}
            {g.fields && <p className="text-caption text-muted">{g.fields}</p>}
            <div id={id} className="flex flex-wrap gap-2">
              {/* 접혀 있어도 고른 진로는 보인다 */}
              {g.jobs.map((j, i) =>
                all || i < first || j.id === value ? (
                  <Chip key={j.id} on={value === j.id} onClick={() => onPick(value === j.id ? '' : j.id)}>
                    {j.name}
                  </Chip>
                ) : null,
              )}
              {g.hidden > 0 && <MoreChip open={all} onToggle={() => setOpen(all ? open.filter((k) => k !== g.key) : [...open, g.key])} controls={id} label={entrySelf.job.more(g.hidden)} />}
              {at === groups.length - 1 && children}
            </div>
          </div>
        );
      })}
    </div>
  );
}
