'use client';

// 용어 사전(/glossary, M-4): 학사 용어마다 짧은 뜻, 학교 원문 문장, 원문 링크. 값은 ../viewModel.ts.
import { useEffect, useId, useState } from 'react';
import { ko } from '@/content/ko';
import { Details, FIELD, PageTitle, SectionTitle, SURFACE, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Basis } from '@/features/demo/Basis';
import { buildGlossaryView, termAnchor } from '../viewModel';

const g = ko.glossary;

export function Glossary() {
  const [q, setQ] = useState('');
  const inputId = useId();
  const view = buildGlossaryView(q);
  // 다른 화면의 말풍선에서 "용어 사전에서 보기"로 왔으면 그 용어로 내린다
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id.startsWith('t-')) document.getElementById(id)?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <div>
      <PageTitle title={g.title} sub={g.sub} />
      <label htmlFor={inputId} className="sr-only">
        {g.filter}
      </label>
      <input id={inputId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={g.filter} autoComplete="off" className={`${FIELD} mb-6 w-full lg:max-w-md`} />
      {view.groups.length === 0 && <p className="text-caption text-muted">{g.none}</p>}
      {view.groups.map((grp) => (
        <section key={grp.id} className="mb-8" aria-labelledby={`gl-${grp.id}`}>
          <SectionTitle as="h2" className="mb-2">
            <span id={`gl-${grp.id}`}>{grp.title}</span>
          </SectionTitle>
          {/* D-016 P-5: 용어 카드 n장 → 면 하나 안의 목록. 학교 원문·출처는 "자세히" 안 */}
          <ul className={`grid rounded-card p-4 lg:grid-cols-2 lg:gap-x-8 ${SURFACE[1]}`}>
            {grp.terms.map((t) => (
              <li key={t.id} id={termAnchor(t.id)} className="min-w-0 scroll-mt-24 border-b border-line-soft py-2 last:border-b-0">
                <h3 className="flex flex-wrap items-center gap-2 text-body font-bold text-deep">
                  {t.term}
                  {t.unverified && <Tag tone="warn" icon="alert">{g.unverified}</Tag>}
                </h3>
                {t.aliases.length > 0 && <p className="text-caption text-muted">{g.also(t.aliases.join(', '))}</p>}
                <p className="mt-1 text-body text-ink">{t.short}</p>
                <Details>
                  <blockquote className="border-l-4 border-line pl-2">
                    <span className="font-bold">{g.quote}</span> {t.quote}
                  </blockquote>
                  {t.unverified && <p className="text-warn">{g.unverifiedNote}</p>}
                  <a href={t.url} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-1 font-bold text-blue underline underline-offset-2">
                    {g.source}
                    <Icon name="external" size={16} />
                  </a>
                </Details>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Basis>{view.basis}</Basis>
    </div>
  );
}
