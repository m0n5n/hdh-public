'use client';

// 내게 맞는 자격증(결정 89): 접수일 · 시험일 · 비교과 포인트를 보고 바로 로드맵에 넣는다. 값은 ../certLane.ts가 만든다.
import { useMemo, useState } from 'react';
import { certLane as t } from '@/content/certLane';
import { Icon } from '@/components/icons';
import { FIELD, Tag } from '@/components/ui';
import { buildCertLane, searchCerts, type CertRow } from '../certLane';

const FIRST = 3;

export function CertLane({ input, onAdd, onRemove }: { input: Parameters<typeof buildCertLane>[0]; onAdd: (row: CertRow) => void; onRemove: (row: CertRow) => void }) {
  const [all, setAll] = useState(false);
  const [word, setWord] = useState('');
  const view = useMemo(() => buildCertLane(input), [input]);
  const found = useMemo(() => (word.trim() ? searchCerts(input, word) : null), [input, word]);
  const rows = found ?? (all ? view.rows : view.rows.slice(0, FIRST));
  return (
    <section aria-label={t.title} data-cert-lane className="mt-4 rounded-card bg-card p-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-body font-bold text-deep">{t.title}</h2>
          <p className="text-caption text-muted">{t.lead}</p>
        </div>
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder={t.search} aria-label={t.search} className={`w-full sm:w-64 ${FIELD}`} />
      </div>
      {rows.length === 0 && <p className="py-3 text-caption text-muted">{found ? t.none : t.empty}</p>}
      <ul className="mt-2 grid gap-2 lg:grid-cols-3">
        {rows.map((r) => (
          <li key={r.id} data-cert={r.id} className="flex flex-col rounded-box border border-line p-3">
            <p className="text-body font-bold text-ink [word-break:keep-all]">{r.name}</p>
            {r.why && <p className="text-caption text-muted">{r.why}</p>}
            <p className="mt-1">
              <Tag tone={r.soon ? 'warn' : 'gray'}>{r.when}</Tag>
            </p>
            {r.exam && <p className="mt-1 text-caption text-ink">{r.exam}</p>}
            {r.clash && <p className="text-caption font-semibold text-warn">{r.clash}</p>}
            <p className="text-caption text-muted">{r.points}</p>
            <div className="mt-auto flex flex-wrap items-center gap-x-3 pt-1">
              {r.at ? (
                <>
                  <span className="inline-flex items-center gap-1 text-caption font-bold text-success">
                    <Icon name="check" size={16} />
                    {r.at.text}
                  </span>
                  <button type="button" aria-label={`${r.name} ${t.remove}`} onClick={() => onRemove(r)} className="hdh-press min-h-[44px] text-caption font-bold text-muted">
                    {t.remove}
                  </button>
                </>
              ) : (
                <button type="button" data-cert-add onClick={() => onAdd(r)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
                  <Icon name="plus" size={16} />
                  {t.add}
                  <span className="sr-only"> {t.addTo(r.name, r.termText)}</span>
                </button>
              )}
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline underline-offset-4">
                {t.apply}
                <span className="sr-only"> {r.name}</span>
              </a>
            </div>
          </li>
        ))}
      </ul>
      {!found && view.rows.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll((x) => !x)} className="hdh-press mt-1 inline-flex min-h-[44px] items-center text-caption font-bold text-blue">
          {all ? t.less : t.more(view.rows.length - FIRST)}
        </button>
      )}
      <p className="mt-1 text-caption text-muted">{view.basis}</p>
    </section>
  );
}
