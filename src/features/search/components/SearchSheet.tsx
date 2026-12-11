'use client';

// 통합 검색 시트(M-4, M-6에서 Search.tsx에서 나눔: 처음 열 때만 불러온다). PC는 Ctrl/⌘+K와 위쪽 검색 아이콘, 휴대폰은 전체 화면 시트. 화면·용어·과목·비교과·자격증·학교 규정 원문을 한 검색창에서.
// 결과는 종류별 묶음, 위아래 화살표·Enter, 최근 검색(브라우저 저장). 색인은 처음 열 때 불러온다. 값은 ../viewModel.ts와 lib/search.
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Sheet } from '@/components/sheet';
import { useSlow } from '@/components/useSlow';
import { FIELD } from '@/components/ui';
import { useFeatureGroups } from '@/features/demo/FeatureMap';
import { pathOf, useApp, withQuery, type Destination } from '@/features/demo/appContext';
import { whereOf } from '@/features/hub/wayfinding';
import { loadIndex as loadQa } from '@/features/questions/components/QaSearch';
import { moveActive, pushRecent, type SearchDoc } from '@/lib/search';
import type { QaIndex } from '@/lib/qa';
import { buildSearchIndex, buildSearchSections, screenDocs, type SearchRow } from '../viewModel';
import { store } from '@/components/storage';
import { usePlanSummary } from '@/features/summary/usePlanSummary';
import { matchQuestion, type QuestionId } from '@/features/summary/viewModel';

const s = ko.search;
const RECENT_KEY = 'hdh-search-recent-v1';

let loading: Promise<SearchDoc[]> | null = null;
function loadDocs(): Promise<SearchDoc[]> {
  loading ??= import('../data').then((m) => m.dataDocs());
  return loading;
}

function readRecent(): string[] {
  try {
    const v = JSON.parse(store.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}
function saveRecent(list: string[]) {
  try {
    store.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // 저장할 수 없으면 이번 방문 동안만 기억한다
  }
}

/** 다섯 질문 답 카드(T-1): 홈 "내 졸업 계획"과 같은 값(summary/viewModel). 누르면 근거 화면 */
function AnswerCard({ id, onGo }: { id: QuestionId; onGo: (to: Destination) => void }) {
  const plan = usePlanSummary();
  const a = plan.answers.find((x) => x.id === id);
  if (!a) return null;
  return (
    <section aria-label={s.answer} data-search-answer={id} className="mt-2 rounded-card bg-band p-4">
      <p className="text-caption font-bold text-muted">
        {s.answer} · {a.question}
      </p>
      <p className="mt-1 text-section font-bold text-ink">{a.answer}</p>
      <button type="button" onClick={() => onGo(a.to)} className="hdh-press mt-1 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
        {s.answerMore}
        <Icon name="chevron-right" size={16} />
      </button>
    </section>
  );
}

export default function SearchSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { log, signedIn, role, isDept, go } = useApp();
  const groups = useFeatureGroups();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(-1);
  const [docs, setDocs] = useState<SearchDoc[] | null>(null);
  const [qa, setQa] = useState<QaIndex | null>(null);
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlow(!docs && !failed);
  useEffect(() => {
    let alive = true;
    loadDocs().then(
      (d) => alive && setDocs(d),
      () => {
        loading = null;
        if (alive) setFailed(true);
      },
    );
    loadQa().then((ix) => alive && setQa(ix), () => undefined);
    return () => {
      alive = false;
    };
  }, [attempt]);
  const screens = useMemo(() => screenDocs(groups, (id) => whereOf(id as Destination, isDept)), [groups, isDept]);
  const ix = useMemo(() => buildSearchIndex([...screens, ...(docs ?? [])]), [screens, docs]);
  const sections = useMemo(() => buildSearchSections(ix, qa, q), [ix, qa, q]);
  const question = matchQuestion(q);
  // 묶음 순서대로 한 줄로 편 차례(위아래 화살표가 이 순서로 움직인다)
  const rows: SearchRow[] = sections.flatMap((x) => x.rows);
  const starts = sections.map((_, k) => sections.slice(0, k).reduce((a, x) => a + x.rows.length, 0));

  const pick = (row: SearchRow) => {
    const next = pushRecent(recent, q);
    setRecent(next);
    saveRecent(next);
    log('search', { kind: row.kind });
    onClose();
    if ('url' in row.to) {
      window.open(row.to.url, '_blank', 'noreferrer');
      return;
    }
    const path = pathOf(row.to.screen as Destination);
    router.push(`${row.to.query ? withQuery(path, 'q', row.to.query) : path}${row.to.hash ? `#${row.to.hash}` : ''}`);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => moveActive(a, rows.length, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
      const row = rows[active] ?? rows[0];
      if (row) {
        e.preventDefault();
        pick(row);
      }
    }
  };
  const activeId = active >= 0 && rows[active] ? `${listId}-${active}` : undefined;
  return (
    <Sheet open onClose={onClose} title={s.title} closeLabel={s.close} full wide initialFocus={inputRef}>
      <div className="sticky top-0 z-10 border-b border-line-soft bg-overlay p-4">
        <div className="relative">
          <Icon name="search" size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-label={s.title}
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(-1);
            }}
            onKeyDown={onKey}
            placeholder={s.placeholder}
            className={`${FIELD} w-full pl-10`}
          />
        </div>
        <p className="mt-1 hidden text-small text-muted sm:block">{s.hint}</p>
      </div>
      <div className="p-4 pt-2">
        {question && signedIn && role === 'student' && (
          <AnswerCard
            id={question}
            onGo={(to) => {
              log('search_answer', { id: question });
              onClose();
              router.push(pathOf(to));
            }}
          />
        )}
        {!docs && !failed && <p className="text-caption text-muted" role="status">{slow ? ko.fail.slow : s.loading}</p>}
        {failed && (
          <p className="flex flex-wrap items-center gap-2 text-caption text-danger" role="alert">
            {ko.fail.loadFailed}
            <button
              type="button"
              className="hdh-press inline-flex min-h-[44px] items-center font-bold text-blue underline underline-offset-2"
              onClick={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              {ko.fail.retry}
            </button>
          </p>
        )}
        {q.trim() === '' && (
          <div>
            {recent.length > 0 ? (
              <section>
                <div className="flex items-center justify-between">
                  <h3 className="text-caption font-bold text-muted">{s.recent}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setRecent([]);
                      saveRecent([]);
                    }}
                    className="min-h-[44px] px-2 text-caption font-semibold text-blue"
                  >
                    {s.clearRecent}
                  </button>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <li key={r}>
                      <button type="button" onClick={() => setQ(r)} className="hdh-press inline-flex min-h-[40px] items-center gap-1 rounded-chip border border-line bg-card px-3 text-caption font-semibold text-ink">
                        <Icon name="search" size={16} className="text-muted" />
                        {r}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <p className="text-caption text-muted">{s.empty}</p>
            )}
          </div>
        )}
        {q.trim() !== '' && docs && sections.length === 0 && (
          <div data-search-none>
            <p className="text-caption text-muted">{s.none(q.trim())}</p>
            {/* AC-2: 못 찾았을 때 갈 곳 둘 — 사용 가이드와 전체 메뉴 */}
            <p className="mt-2 flex flex-wrap gap-x-4">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  go('guide');
                }}
                className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue underline underline-offset-4"
              >
                {ko.way.guide}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.setTimeout(() => window.dispatchEvent(new Event('hdh:menu-open')), 0);
                }}
                className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue underline underline-offset-4"
              >
                {ko.site.allMenu}
              </button>
            </p>
          </div>
        )}
        <div id={listId} role="listbox" aria-label={s.title}>
          {sections.map((sec, k) => (
            <section key={sec.kind} role="group" aria-label={sec.title} className="mt-3">
              <h3 className="flex items-center gap-2 px-2 text-caption font-bold text-muted">
                {sec.title}
                <span className="font-semibold tabular-nums">{sec.count}</span>
              </h3>
              <ul>
                {sec.rows.map((row, j) => {
                  const i = starts[k] + j;
                  return (
                    <li key={row.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => pick(row)}
                        onMouseEnter={() => setActive(i)}
                        className={`flex min-h-[48px] w-full flex-col items-start rounded-box px-2 py-1 text-left ${i === active ? 'bg-tint' : 'hover:bg-tint2'}`}
                      >
                        <span className={`text-body font-semibold ${i === active ? 'text-blue' : 'text-ink'}`}>{row.title}</span>
                        <span className="line-clamp-1 text-caption text-muted">{row.sub}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
