'use client';

// 질문으로 찾기: 검색어를 적으면 학교 원문 문단 상위 3개를 그대로(찾은 말 강조) 보여 준다. 못 찾으면 답을 만들지 않고 상담 길찾기로 잇는다.
// 검색 색인(src/data/qa/qa-index.json, 약 490KB)은 이 화면에서만 따로 불러온다(첫 화면 번들에 넣지 않는다).
import { PageInfoPortal } from '@/components/pageInfo';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { buildQaIndex, searchQa, type QaIndex, type QaIndexRaw } from '@/lib/qa';
import { ko } from '@/content/ko';
import { Button, Card, Chip, FIELD, LoadingState, Note, SectionTitle } from '@/components/ui';
import { Icon } from '@/components/icons';
import { useSlow } from '@/components/useSlow';
import { useApp } from '@/features/demo/appContext';
import { consultData, useAsk } from '@/features/consult/useConsult';
import { buildQaViewModel, type MyAnswer } from '../viewModel';

let loading: Promise<QaIndex> | null = null;
/** 색인을 한 번만 불러와 만든다(화면을 다시 열어도 다시 받지 않는다) */
export function loadIndex(): Promise<QaIndex> {
  loading ??= import('@/data/qa/qa-index.json').then((m) => buildQaIndex((m.default ?? m) as unknown as QaIndexRaw));
  return loading;
}

export function QaSearch({ answers }: { answers: readonly MyAnswer[] }) {
  const { go, log } = useApp();
  const ask = useAsk();
  const [index, setIndex] = useState<QaIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlow(!index && !failed);
  // 다른 화면(학점 출처 카드 등)에서 /questions?q=검색어 로 들어오면 그 검색어로 바로 찾는다(이 화면은 브라우저에서만 그린다)
  const [initial] = useState(() => (typeof window === 'undefined' ? '' : (new URLSearchParams(window.location.search).get('q') ?? '').trim().slice(0, 80)));
  const [text, setText] = useState(initial);
  const [query, setQuery] = useState(initial);
  const q = ko.qa;
  useEffect(() => {
    let alive = true;
    loadIndex().then(
      (ix) => alive && setIndex(ix),
      () => {
        loading = null;
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [attempt]);
  const vm = useMemo(() => (index && query ? buildQaViewModel(index, query, searchQa(index, query), answers) : null), [index, query, answers]);
  const run = (value: string) => {
    const v = value.trim();
    setText(value);
    setQuery(v);
    if (v && index) log('qa_search', { found: searchQa(index, v).found });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(text);
  };
  return (
    <section className="mb-6" aria-labelledby="qa-search">
      <form onSubmit={submit} role="search">
        <label id="qa-search" htmlFor="qa-input" className="text-section text-deep">
          {q.label}
        </label>
        <div className="mt-2 flex gap-2">
          <input id="qa-input" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={q.placeholder} maxLength={80} className={`${FIELD} min-w-0 flex-1`} />
          <Button icon="question" onClick={() => run(text)} disabled={!index}>
            {q.search}
          </Button>
        </div>
      </form>
      {!index && !failed && (
        <div className="mt-4">
          <LoadingState title={slow ? ko.fail.slow : q.loading} />
        </div>
      )}
      {failed && (
        <div className="mt-2 flex flex-wrap items-center gap-2" role="alert">
          <p className="text-caption text-danger">{q.loadError}</p>
          <Button
            size="sm"
            kind="secondary"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            {ko.fail.retry}
          </Button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <span className="text-caption font-bold text-muted">{q.examples}</span>
        {q.exampleList.map((ex) => (
          <Chip key={ex} onClick={() => run(ex)} on={query === ex}>
            {ex}
          </Chip>
        ))}
      </div>

      {vm && vm.mine && (
        <Card className="mt-4" strong>
          <p className="text-caption font-bold text-muted">{q.mineTitle}</p>
          <button type="button" onClick={() => go(vm.mine!.to)} className="hdh-press mt-1 flex w-full items-center justify-between gap-2 text-left">
            <span>
              <span className="block text-body text-ink">{vm.mine.q}</span>
              <span className="block text-section font-bold tabular-nums text-blue">{vm.mine.a}</span>
            </span>
            <Icon name="chevron-right" />
          </button>
        </Card>
      )}

      {vm && vm.state === 'found' && (
        <div className="mt-4">
          <SectionTitle>{q.resultsTitle}</SectionTitle>
          <p className="mb-2 text-caption text-muted">{q.resultsSub}</p>
          <ol className="space-y-2">
            {vm.results.map((r) => (
              <li key={r.id}>
                <Card>
                  <p className="text-caption font-bold text-muted">
                    {r.where}
                    {r.page && ` · ${r.page}`}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words text-body text-ink">
                    {r.segments.map((s, i) =>
                      s.hit ? (
                        <mark key={i} className="rounded-sm bg-tint px-0.5 font-bold text-deep">
                          {s.text}
                        </mark>
                      ) : (
                        <span key={i}>{s.text}</span>
                      ),
                    )}
                  </p>
                  {r.note && <p className="mt-1 text-caption text-muted">{r.note}</p>}
                  <div className="mt-1">
                    <Chip href={r.url}>
                      {q.open}
                      <Icon name="external" size={16} />
                    </Chip>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      )}

      {vm && vm.state === 'not-found' && (
        <div className="mt-4">
          <Note title={q.notFound} tone="info">
            <p>{q.notFoundSub}</p>
            <div className="mt-2">
              <Chip tone="action" onClick={() => ask(vm.topic)}>
                {q.askTopic(consultData.desks.get(vm.topic)?.title ?? '')}
                <Icon name="chevron-right" size={16} />
              </Chip>
            </div>
          </Note>
        </div>
      )}
      {vm && <PageInfoPortal><p>{q.basis}</p></PageInfoPortal>}
    </section>
  );
}
