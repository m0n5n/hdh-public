'use client';

// 공지 모아 보기: 현장실습·IPP·추천채용·교환학생·해외연수. 본문은 옮기지 않고 제목·부서·날짜·원문 링크만 보여 준다.
// 정렬과 문장은 features/notices/viewModel이 만든다.
import { PageInfoPortal } from '@/components/pageInfo';
import { Fragment, useMemo, useState } from 'react';
import { loadNotices } from '@/lib/notices';
import { buildNoticesViewModel, relatedTerms, type NoticeFilter } from '@/features/notices/viewModel';
import { cur, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { ko } from '@/content/ko';
import { Card, Chip, Lead, PageTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { FreshBadge } from '@/features/sources/components/FreshBadge';

const data = loadNotices();

export function Notices() {
  const { student, isDept } = useApp();
  const [filter, setFilter] = useState<NoticeFilter>('all');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [staleAll, setStaleAll] = useState(false);
  const terms = useMemo(() => relatedTerms(student, cur), [student]);
  const vm = buildNoticesViewModel(data, { today: todayIso(), terms, filter, includeClosed, isDept, staleAll });
  const boards = (
    <p className="mt-1 flex flex-wrap gap-x-4 text-caption">
      <span className="text-muted">{vm.askBoard ?? ko.notices.sourcesTitle}</span>
      {vm.sources.map((s) => (
        <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-blue underline">
          {s.label}
        </a>
      ))}
    </p>
  );
  return (
    <div>
      <PageTitle title={ko.notices.title} sub={ko.notices.sub} />
      <div className="mb-3 flex flex-wrap gap-2">
        <FreshBadge kind="notice" />
      </div>
      <Lead>{vm.headline}</Lead>
      {vm.askBoard && <div className="mb-4" data-notices-board>{boards}</div>}
      <div className="mb-4 flex flex-wrap gap-2">
        {vm.chips.map((c) => (
          <Chip key={c.id} on={filter === c.id} onClick={() => setFilter(c.id)}>
            {c.label} {c.count}
          </Chip>
        ))}
        <Chip tone="action" onClick={() => setIncludeClosed((x) => !x)}>
          {includeClosed ? ko.notices.hideClosed : ko.notices.showClosed}
        </Chip>
      </div>
      {vm.empty && <p className="text-caption text-muted">{vm.empty}</p>}
      <ul className="space-y-2">
        {vm.items.map((it, i) => (
          <Fragment key={it.id}>
          {it.stale && !vm.items[i - 1]?.stale && (
            <li className="pt-6" data-notices-stale>
              <h2 className="text-section text-deep">{vm.staleTitle}</h2>
              <p className="text-caption text-muted">{vm.staleSub}</p>
            </li>
          )}
          <li data-notice-stale={it.stale || undefined}>
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="mb-1 flex flex-wrap gap-1">
                    <Tag tone="gray">{it.category}</Tag>
                    {it.related && <Tag tone="strong">{vm.relatedLabel}</Tag>}
                  </p>
                  <p className={`text-body font-bold ${it.closed || it.stale ? 'text-muted' : 'text-ink'}`}>{it.title}</p>
                  <p className="text-caption text-muted">{it.meta}</p>
                  <p className={`flex items-center gap-1 text-caption ${it.soon ? 'font-bold text-warn' : 'text-muted'}`}>
                    {it.soon && <Icon name="alert" size={16} />}
                    {it.deadlineText}
                  </p>
                </div>
                <Chip tone="action" href={it.url}>
                  {ko.notices.open}
                  <Icon name="external" size={16} />
                </Chip>
              </div>
            </Card>
          </li>
          {vm.staleMore && it.stale && !vm.items[i + 1]?.stale && (
            <li>
              <button type="button" onClick={() => setStaleAll(true)} data-notices-more className="hdh-press inline-flex min-h-[44px] items-center gap-1 px-2 text-caption font-bold text-ink">
                {vm.staleMore}
                <Icon name="chevron-down" size={16} />
              </button>
            </li>
          )}
          </Fragment>
        ))}
      </ul>
      <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
      {!vm.askBoard && boards}
    </div>
  );
}
