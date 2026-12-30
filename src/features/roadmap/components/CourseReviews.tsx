'use client';

// 과목 시트의 교수님 · 수강평(결정 82): 에브리타임 연결을 보여 주는 가상 예시. 바깥 주소로 가지 않고 요청도 보내지 않는다.
import { useId, useState } from 'react';
import { reviews as t, virtualProf } from '@/content/reviews';
import { Icon } from '@/components/icons';
import { Collapse, Tag } from '@/components/ui';

export function CourseReviews({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const prof = virtualProf(code);
  return (
    <section aria-label={t.title} data-course-reviews className="rounded-box border border-line px-3 py-2">
      <p className="flex flex-wrap items-center gap-2 text-caption font-bold text-muted">
        {t.title}
        <Tag tone="warn">{t.badge}</Tag>
      </p>
      <p className="mt-1 text-body font-semibold text-ink">{t.prof(prof)}</p>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-left text-caption font-bold text-blue">
        {open ? t.close : t.open}
        <Icon name="chevron-down" size={16} className="hdh-chevron flex-none" />
      </button>
      <Collapse open={open} id={id}>
        <ul className="space-y-1 pb-2">
          {t.list[prof].map((x) => (
            <li key={x} className="rounded-box bg-band px-3 py-2 text-caption text-ink">
              {x}
            </li>
          ))}
        </ul>
      </Collapse>
      <p className="text-caption text-muted">{t.note}</p>
    </section>
  );
}
