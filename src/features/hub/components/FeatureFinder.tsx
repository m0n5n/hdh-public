'use client';

// 도움 › 기능 한눈에(/help/features, T-2): 모든 기능을 "이럴 때 써요" 문장으로 찾는다(예: "휴학하면 졸업이 얼마나 밀릴까?" → 휴학 타임머신).
// 값은 ../uses.ts(메뉴와 같은 기능 표 + ko.hub.uses 문장). 맨 위에 "처음 안내 다시 보기"(홈 위 3장 안내, T-2).
import { useId, useState } from 'react';
import { ko } from '@/content/ko';
import { FIELD } from '@/components/ui';
import { ListRow, PageHeader, Section } from '@/components/page';
import { Basis } from '@/features/demo/Basis';
import { useApp } from '@/features/demo/appContext';
import { openSearch } from '@/features/search/components/Search';
import { resetGuide } from '@/features/home/guide';
import { featureUses, filterUses, usesFeatureCount } from '../uses';

const u = ko.uses;

export function FeatureFinder() {
  const { go, isDept } = useApp();
  const [q, setQ] = useState('');
  const inputId = useId();
  const all = featureUses(isDept);
  const groups = filterUses(all, q);
  return (
    <div>
      <PageHeader title={u.title} sub={u.sub} />
      <div className="mb-6 flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <label htmlFor={inputId} className="block text-caption font-bold text-muted">
            {u.searchLabel}
          </label>
          <input id={inputId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={u.search} autoComplete="off" className={`mt-1 w-full ${FIELD}`} />
        </div>
        <button
          type="button"
          onClick={() => {
            resetGuide();
            go('home');
          }}
          className="hdh-press inline-flex min-h-[48px] items-center rounded-box border border-line bg-raised px-4 text-caption font-bold text-deep"
        >
          {ko.guide.reopen}
        </button>
      </div>
      <p className="mb-4 text-caption text-muted" aria-live="polite">
        {u.count(usesFeatureCount(groups))}
      </p>
      {groups.length === 0 ? (
        <div className="space-y-2">
          <p className="text-body text-ink">{u.none(q)}</p>
          <button type="button" onClick={openSearch} className="hdh-press inline-flex min-h-[44px] items-center text-caption font-bold text-blue">
            {u.openSearch}
          </button>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-x-10">
          {groups.map((g) => (
            <Section key={g.id} title={g.title}>
              <ul data-uses={g.id}>
                {g.rows.map((r) => (
                  <ListRow key={`${r.key}-${r.sentence}`} as="li" title={r.sentence} sub={r.name} onClick={() => go(r.screen)} />
                ))}
              </ul>
            </Section>
          ))}
        </div>
      )}
      <Basis />
    </div>
  );
}
