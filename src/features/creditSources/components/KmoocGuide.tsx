'use client';

// K-MOOC 유의사항(결정 83): 실제 마감일을 맨 위에, 나머지는 펼쳐서. K-MOOC를 넣는 곳과 넣은 칸의 시트에서 함께 쓴다.
import { useId, useState } from 'react';
import { kmoocGuide as t } from '@/content/kmoocGuide';
import { Icon } from '@/components/icons';
import { Collapse } from '@/components/ui';
import { todayIso } from '@/features/demo/data';
import { kmoocGuideView } from '../kmoocView';

export function KmoocGuide() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const v = kmoocGuideView(todayIso());
  return (
    <section aria-label={t.title} data-kmooc-guide className="rounded-box bg-warn-bg px-3 py-2 text-caption text-ink">
      <p className="flex items-center gap-2 font-bold text-warn">
        <Icon name="alert" size={16} className="flex-none" />
        {t.title}
      </p>
      {v.lines.map((x) => (
        <p key={x} className="mt-1 font-semibold">
          {x}
        </p>
      ))}
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 font-bold text-deep">
        {open ? t.close : t.open}
        <Icon name="chevron-down" size={16} className="hdh-chevron" />
      </button>
      <Collapse open={open} id={id}>
        <div className="space-y-2 pb-1">
          {v.groups.map((g) => (
            <div key={g.title}>
              <p className="font-bold">{g.title}</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {g.items.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
          <a href={v.url} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center font-bold text-deep underline underline-offset-4">
            {t.source}
          </a>
        </div>
      </Collapse>
    </section>
  );
}
