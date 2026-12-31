'use client';

// 졸업요건 맨 아래 접힌 칸(AO-2): 처음 펼칠 때 안의 화면을 그린다(그 코드도 그때 받는다: next/dynamic으로 불러온 부품을 넘긴다).
// 모양은 공통 접는 구역(components/page Section collapsible)과 같다. 한 번 펼친 뒤에는 접어도 안의 값(고른 학기 등)을 남겨 둔다.
import { useId, useState, type ReactNode } from 'react';
import { Collapse } from '@/components/ui';
import { Icon } from '@/components/icons';

export function OpenFold({ title, fold, defaultOpen = false, children }: { /** 옛 주소로 들어와 펼친 채로 열 때 */ defaultOpen?: boolean; title: string; /** e2e가 찾는 이름(data-req-fold) */ fold: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const [seen, setSeen] = useState(defaultOpen);
  const id = useId();
  return (
    <section data-section data-fold="" data-req-fold={fold}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen((o) => !o);
            setSeen(true);
          }}
          className="hdh-press flex min-h-[44px] w-full items-center justify-between gap-2 text-left"
        >
          <span className="min-w-0 text-section text-deep">{title}</span>
          <Icon name="chevron-down" size={20} className="hdh-chevron flex-none text-muted" />
        </button>
      </h2>
      <Collapse open={open} id={id} className="pt-4">
        {seen ? children() : null}
      </Collapse>
    </section>
  );
}
