'use client';

// 내 트랙과 이어지는 SW연계전공 카드(트랙 조합 · 전공 설계). 이어지는 과정이 없으면 아무것도 그리지 않는다.
// 값과 문장은 ../viewModel.ts가 만들고 여기서는 그리기만 한다.
import { useMemo } from 'react';
import { Icon } from '@/components/icons';
import { Card, Details, SectionTitle, Tag } from '@/components/ui';
import { ko } from '@/content/ko';
import { koLinked } from '@/content/ko-linked';
import { useCalendarToday } from '@/features/calendar/store';
import { cur, directory } from '@/features/demo/data';
import type { Student } from '@/lib/curriculum/schema';
import { buildLinkedCards } from '../viewModel';

const t = koLinked;

export function LinkedMajors({ units, admissionYear, student, className = '' }: { units: readonly string[]; admissionYear: number; student: Student | null; className?: string }) {
  const today = useCalendarToday();
  const key = units.join(',');
  const cards = useMemo(() => buildLinkedCards({ cur, units: key.split(','), admissionYear, student, today, affiliationOf: (id) => directory.byUnit.get(id)?.affiliation }), [key, admissionYear, student, today]);
  if (cards.length === 0) return null;
  return (
    <section className={className} data-linked>
      <SectionTitle>{t.title}</SectionTitle>
      {cards.map((c) => (
        <Card key={c.id} className="mt-3">
          <div data-linked-major={c.id}>
            <h3 className="flex flex-wrap items-center gap-2 text-body font-bold text-deep">
              {c.name}
              {c.tag && <Tag>{c.tag}</Tag>}
            </h3>
            <p className="mt-1 text-body text-ink">{c.overlap}</p>
            <p className="text-caption text-muted" data-linked-apply>
              {c.apply}
            </p>
            {c.ask && (
              <p className="mt-1 flex items-start gap-1 text-caption text-ink">
                <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />
                {c.ask}
              </p>
            )}
            <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline underline-offset-4">
              {t.notice}
              <span className="sr-only">{ko.ui.newWindow}</span>
            </a>
            <Details>
              {c.details.map((d) => (
                <p key={d}>{d}</p>
              ))}
            </Details>
          </div>
        </Card>
      ))}
    </section>
  );
}
