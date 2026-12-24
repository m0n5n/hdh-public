'use client';

// 첫 화면 오른쪽 카드(AN-4): 트랙 두 개를 고르면 진로 한 줄과 먼저 들을 과목 네 개가 바로 바뀐다. 표는 빌드 때 만든 것(../pairs.server.ts)을 읽기만 한다.
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { CATEGORY } from '@/components/palette';
import { Dot, Select } from '@/components/ui';
import { ko } from '@/content/ko';
import { peekPair, type PairTable } from '../pairs';

const p = ko.landing.pair;
const HUE = { primary: CATEGORY.blue, secondary: CATEGORY.amber } as const;

export function PairCard({ table }: { table: PairTable }) {
  const [pick, setPick] = useState({ a: table.first[0], b: table.first[1], changed: false });
  const view = useMemo(() => peekPair(table, pick.a, pick.b), [table, pick]);
  const colleges = useMemo(() => [...new Set(table.tracks.map((t) => t.college))].map((college) => ({ college, tracks: table.tracks.filter((t) => t.college === college) })), [table]);
  // 같은 트랙을 두 자리에 고르면 나머지 자리와 맞바꾼다(트랙 조합 화면과 같다)
  const choose = (slot: 'a' | 'b', id: string) =>
    setPick((now) => {
      const other = slot === 'a' ? 'b' : 'a';
      return { ...now, [slot]: id, [other]: now[other] === id ? now[slot] : now[other], changed: true };
    });
  return (
    <section aria-label={p.title} className="hdh-hero-card rounded-panel bg-card p-5 text-left lg:p-6" data-pair-card>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['a', 'b'] as const).map((slot) => {
          const role = slot === 'a' ? 'primary' : 'secondary';
          const label = slot === 'a' ? ko.pairs.first : ko.pairs.second;
          return (
            <label key={slot} className="block min-w-0">
              <span className="flex items-center gap-2 text-caption font-bold text-deep">
                <Dot className={HUE[role].solid} />
                {label}
              </span>
              <Select label={label} value={pick[slot]} onChange={(id) => choose(slot, id)} className="mt-1 w-full font-bold">
                {colleges.map((g) => (
                  <optgroup key={g.college} label={g.college}>
                    {g.tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            </label>
          );
        })}
      </div>
      {view && (
        <>
          <div aria-live="polite">
            <p className="mt-5 text-caption font-bold text-muted">{view.inBook ? p.inBook : p.notInBook}</p>
            <p key={`${pick.a}-${pick.b}`} className={`mt-1 font-display text-heading text-deep ${pick.changed ? 'hdh-job-in' : ''}`} data-pair-job>
              {view.career}
            </p>
          </div>
          <h2 className="mt-5 text-caption font-bold text-muted">{p.first}</h2>
          <ul className="mt-1 divide-y divide-line-soft" data-pair-first>
            {view.courses.map((c) => (
              <li key={`${c.name}-${c.slot}`} className="flex items-center gap-2 py-2 text-body text-ink">
                <Dot className={HUE[c.slot].solid} />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  <span className="sr-only">{c.slot === 'primary' ? ko.pairs.first : ko.pairs.second} </span>
                  {c.name}
                </span>
                <span className="flex-none text-caption tabular-nums text-muted">{p.when(c.year, c.semester)}</span>
              </li>
            ))}
          </ul>
          <Link href={`/explore?a=${encodeURIComponent(pick.a)}&b=${encodeURIComponent(pick.b)}`} className="hdh-press mt-3 inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue underline-offset-4 hover:underline" data-pair-all>
            {p.all}
            <Icon name="chevron-right" size={16} />
          </Link>
        </>
      )}
    </section>
  );
}
