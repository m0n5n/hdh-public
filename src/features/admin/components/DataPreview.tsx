'use client';

// 자료 관리의 확인 결과(D-060): 고칠 곳이 있으면 그것만, 없으면 새로 · 바뀜 · 빠짐과 적용하면 달라지는 것, 그다음 적용과 파일 받기.
import { Section } from '@/components/page';
import { Button, Note, Tag } from '@/components/ui';
import { adminText } from '@/content/admin';
import type { Preview } from '../dataView';

const t = adminText.data;
const SHOWN = 6;

function List({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-1 space-y-1 text-caption text-ink">
      {items.slice(0, SHOWN).map((x, i) => (
        <li key={i} className="break-words">
          {x}
        </li>
      ))}
      {items.length > SHOWN && <li className="text-muted">{t.more(items.length - SHOWN)}</li>}
    </ul>
  );
}

export function DataPreview({ preview: p, onApply, onFile }: { preview: Preview; onApply: () => void; onFile: (f: Preview['files'][number]) => void }) {
  if (p.errors.length > 0) {
    return (
      <div role="status" data-data-errors>
        <Note title={t.errors(p.errors.length)}>
          <List items={p.errors} />
        </Note>
      </div>
    );
  }
  const groups = [
    { id: 'added', title: t.added, items: p.added },
    { id: 'changed', title: t.changed, items: p.changed.map((c) => `${c.name}: ${c.from} ${t.arrow} ${c.to}`) },
    { id: 'removed', title: t.removed, items: p.removed },
  ];
  return (
    <div data-data-preview>
      <Section card title={t.step2} right={<Tag tone="success">{t.ok}</Tag>}>
        <p role="status" className="text-caption text-muted">
          {t.rows(p.rows)}
          {p.data === null && `. ${t.nothing}`}
        </p>
        {p.warnings.length > 0 && (
          <div className="mt-4">
            <Note>
              <List items={p.warnings} />
            </Note>
          </div>
        )}
        {p.data !== null && (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {groups.map((g) => (
                <div key={g.id} data-data-diff={g.id}>
                  <p className="text-caption font-bold text-muted">
                    {g.title} <span className="tabular-nums text-ink">{t.count(g.items.length)}</span>
                  </p>
                  <List items={g.items} />
                </div>
              ))}
            </div>
            <div className="mt-4" data-data-effects>
              <Note tone="info" title={t.effects}>
                <List items={p.effects} />
              </Note>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={onApply}>
                {t.apply}
              </Button>
              <span className="text-caption text-muted">{t.applyNote}</span>
            </div>
          </>
        )}
      </Section>
      {p.files.length > 0 && (
        <Section card className="mt-4" title={t.all}>
          <ol className="list-decimal space-y-1 pl-5 text-body text-ink">
            {t.allSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <ul className="mt-4 space-y-2">
            {p.files.map((f) => (
              <li key={f.path} className="flex flex-wrap items-center gap-2">
                <Button size="sm" kind="secondary" icon="download" onClick={() => onFile(f)}>
                  {f.path.split('/').at(-1)}
                </Button>
                <span className="break-all text-caption text-muted">{t.place(f.path)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
