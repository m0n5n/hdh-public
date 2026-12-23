'use client';

// 비교과 화면 맨 위 포인트 6칸 요약과 "내가 한 활동 기록하기"(운영 기록). 값은 viewModel에서만 받는다.
// 운영 기록 자료(1,079개)는 이 카드가 보일 때만 불러온다(useOperatedCatalog).
import { useEffect, useId, useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import {
  buildMyActivitiesViewModel,
  buildOperatedSearchViewModel,
  buildPointSummaryViewModel,
  recordOptionsFor,
  withOperatedLogs,
} from '@/features/extracurricular/operatedViewModel';
import { recordOperated, type OperatedCatalog } from '@/lib/extracurricular/operated';
import { Card, Chip, Details, FIELD, LoadingState, SectionTitle, Tag } from '@/components/ui';
import { ListRow, Section } from '@/components/page';
import { Icon } from '@/components/icons';

const o = ko.operatedLog;

/** 운영 기록 자료를 필요할 때 불러온다. 불러오기 전에는 null */
export function useOperatedCatalog(): OperatedCatalog | null {
  const [catalog, setCatalog] = useState<OperatedCatalog | null>(null);
  useEffect(() => {
    let alive = true;
    void import('@/lib/extracurricular/operated-data').then((m) => {
      if (alive) setCatalog(m.loadOperated());
    });
    return () => {
      alive = false;
    };
  }, []);
  return catalog;
}

/**
 * 학교 스마트자기관리시스템 화면처럼 6칸: 이번 학기 취득, 지난 학기 이월, 다음 학기 이월, 소멸, 전체 누적, 졸업 인정.
 * D-016 P-5: 비교과 화면에서는 "비교과 포인트" 접힌 줄 안에 한 줄 목록으로(카드 안 칸 카드 대신). 경고는 늘 보인다
 */
export function PointSummaryCard({ planLost, said = false }: { planLost: number; /** 바로 위 줄이 이미 졸업 인정 점수를 말했으면 접힌 줄에 되풀이하지 않는다 */ said?: boolean }) {
  const { student } = useApp();
  const vm = useMemo(() => buildPointSummaryViewModel(student, cur, planLost), [student, planLost]);
  const recognized = vm.cells.find((c) => c.key === 'recognized');
  return (
    <>
      {vm.warnings.length > 0 && (
        <p className="flex flex-wrap gap-1">
          {vm.warnings.map((w) => (
            <Tag key={w} tone="warn" icon="alert">
              {w}
            </Tag>
          ))}
        </p>
      )}
      <Section collapsible title={vm.title} summary={recognized && !said ? `${recognized.label} ${recognized.value}점` : undefined}>
        <p className="px-2 text-caption text-muted">{vm.term}</p>
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {vm.cells.map((c) => (
            <ListRow key={c.key} as="li" title={c.label} value={`${c.value}점`} />
          ))}
        </ul>
        <Details className="mt-1">
          <p>{vm.cap}</p>
          {vm.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </Details>
      </Section>
    </>
  );
}

/** 내가 한 활동 기록하기: 운영 기록을 이름으로 찾아 고르면 포인트와 인재인증이 이수 기록에 들어간다 */
export function OperatedLogCard() {
  const { student, baseStudent, operatedLogs, setOperated, showToast, log } = useApp();
  const catalog = useOperatedCatalog();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Record<string, number>>({});
  const inputId = useId();
  const search = useMemo(() => (catalog ? buildOperatedSearchViewModel(student, query, cur, catalog) : null), [catalog, student, query]);
  const mine = useMemo(() => (catalog ? buildMyActivitiesViewModel(student, operatedLogs, catalog) : null), [catalog, student, operatedLogs]);

  const add = (id: string, name: string) => {
    if (!catalog) return;
    const op = catalog.byId.get(id);
    if (!op) return;
    const points = picked[id];
    const res = recordOperated(student, op, { ...recordOptionsFor(student, cur, catalog), points });
    if (!res.ok) {
      showToast(o.fail[res.reason]);
      return;
    }
    setOperated([...operatedLogs, { id, ...(points !== undefined ? { points } : {}) }], res.student);
    log('operated_record', { program: id, points: res.points });
    showToast(o.added(name, res.points, res.recognized));
  };
  const remove = (id: string, name: string) => {
    if (!catalog) return;
    const rest = operatedLogs.filter((l) => l.id !== id);
    setOperated(rest, withOperatedLogs(baseStudent, rest, cur, catalog));
    log('operated_remove', { program: id });
    showToast(o.removed(name));
  };

  return (
    <Card>
      <SectionTitle className="mb-1">{o.title}</SectionTitle>
      <p className="mb-2 text-caption text-muted">{o.sub}</p>
      <label htmlFor={inputId} className="text-caption font-semibold text-ink">
        {o.searchLabel}
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={o.searchPlaceholder}
        maxLength={60}
        className={`${FIELD} mt-1 w-full`}
      />
      {!search ? (
        <div className="mt-4">
          <LoadingState title={o.loading} />
        </div>
      ) : (
        <>
          <p className="mt-2 text-caption font-semibold text-ink">
            {search.pastTitle}
            {search.found && <span className="ml-1 font-normal text-muted">{search.found}</span>}
          </p>
          <p className="text-caption text-muted">{search.pastSub}</p>
          {search.empty && <p className="mt-1 text-caption text-muted">{search.empty}</p>}
          {search.rows.length > 0 && (
            <ul className="mt-2 max-h-[480px] space-y-2 overflow-y-auto">
              {search.rows.map((r) => (
                <li key={r.id} className="rounded-box border border-line px-4 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-body font-bold text-ink">{r.name}</p>
                      <p className="text-caption text-muted">{r.meta}</p>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {r.certified && <Tag tone="blue">{o.certified}</Tag>}
                        {r.recurring && <Tag tone="info">{o.recurring}</Tag>}
                        {r.annual && <Tag tone="gray">{o.annual}</Tag>}
                      </span>
                    </div>
                    {r.recorded ? (
                      <span className="min-w-0 pt-1">
                        <Tag tone="success">{o.recorded}</Tag>
                      </span>
                    ) : r.blocked ? null : (
                      <Chip tone="action" onClick={() => add(r.id, r.name)}>
                        {o.record}
                      </Chip>
                    )}
                  </div>
                  {r.pointsOptions && !r.recorded && !r.blocked && (
                    <div className="mt-1">
                      <p className="text-caption text-muted">{o.pickPoints}</p>
                      <span className="flex flex-wrap gap-1">
                        {r.pointsOptions.map((p) => (
                          <Chip key={p} on={picked[r.id] === p} onClick={() => setPicked((all) => ({ ...all, [r.id]: p }))}>
                            {p}점
                          </Chip>
                        ))}
                      </span>
                    </div>
                  )}
                  {r.blocked && <p className="mt-1 text-caption text-muted">{r.blocked}</p>}
                  <Details>
                    {r.recurring && <p>{o.recurringNote}</p>}
                    <p>
                      <a className="underline" href={r.url} target="_blank" rel="noreferrer">
                        {o.open} <Icon name="external" size={16} />
                      </a>
                    </p>
                  </Details>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {mine && (
        <div className="mt-4">
          <p className="text-caption font-semibold text-ink">{mine.title}</p>
          {mine.empty ? (
            <p className="text-caption text-muted">{mine.empty}</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {mine.items.map((it) => (
                <li key={it.id} className="flex min-h-[44px] items-center gap-2 text-caption">
                  <span className="min-w-0 flex-1">
                    <span className="block text-ink">{it.name}</span>
                    <span className="block text-muted">
                      {it.meta}
                      {it.note ? ` · ${it.note}` : ''}
                    </span>
                  </span>
                  {it.certified && <Tag tone="blue">{o.certified}</Tag>}
                  {it.removable && (
                    <Chip tone="action" onClick={() => remove(it.id, it.name)}>
                      {o.remove}
                    </Chip>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {search && <p className="mt-2 text-caption text-muted">{search.basis}</p>}
    </Card>
  );
}
