'use client';

// 물어보기(AN-5): 질문 한 줄 → 굵은 답 한 줄 · 짧은 설명 · 출처. 값은 ../viewModel.ts, 찾기는 lib/ask.
// 다른 화면에서 /consult?q=질문 으로 들어오면 질문이 적힌 채 열린다(보내기는 학생이 누른다).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MAX_QUESTION } from '@/lib/ask';
import { ko } from '@/content/ko';
import { Button, Chip, FIELD, PageTitle } from '@/components/ui';
import { Icon } from '@/components/icons';
import { PageInfoPortal } from '@/components/pageInfo';
import { calendar, consultData } from '@/features/consult/useConsult';
import { useApp } from '@/features/demo/appContext';
import { cur, todayIso } from '@/features/demo/data';
import { unitName } from '@/features/names';
import { usePlanSummary } from '@/features/summary/usePlanSummary';
import { loadIndex } from '../loadIndex';
import { askStore, useTurns, type Turn } from '../store';
import { summarized } from '../summary';
import { buildAnswer, buildMineAnswers, type AskAnswer, type SourceView } from '../viewModel';

const t = ko.ask;

/** 접힌 원문(눌러서 편다). 브라우저의 details를 그대로 쓴다 */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details>
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center break-words text-left text-caption font-bold text-ink underline underline-offset-4"><span className="line-clamp-2">{title}</span></summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}

function Source({ s }: { s: SourceView }) {
  return (
    <div className="border-l-[3px] border-line pl-4" data-ask-source>
      <p className="text-caption font-bold text-ink">
        {s.where}
        {s.page && ` · ${s.page}`}
      </p>
      {s.basis && <p className="text-caption text-muted">{s.basis}</p>}
      <Fold title={t.readSource}>
        <p className="whitespace-pre-line break-words text-body text-ink">{s.text}</p>
      </Fold>
      <Chip href={s.url}>
        {t.open}
        <Icon name="external" size={16} />
      </Chip>
    </div>
  );
}

function Sources({ list, title }: { list: readonly SourceView[]; title: string }) {
  if (list.length === 0) return null;
  return (
    <Fold title={title}>
      <div className="space-y-4">
        {list.map((s) => (
          <Source key={s.index} s={s} />
        ))}
      </div>
    </Fold>
  );
}

function Answer({ a }: { a: AskAnswer }) {
  const { go, showToast } = useApp();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(a.ask!.draft);
      showToast(t.copied);
    } catch {
      showToast(t.copyFail);
    }
  };
  const help = a.ask && (
    <div className="space-y-3" data-ask-help>
      <p className="text-body text-ink">{a.ask.line}</p>
      <div>
        <p className="text-caption font-bold text-muted">{t.draftTitle}</p>
        <p className="mt-1 break-words rounded-card bg-band p-4 text-body text-ink" data-ask-draft>
          {a.ask.draft}
        </p>
      </div>
      <Chip tone="action" onClick={copy}>
        {t.copy}
      </Chip>
    </div>
  );
  return (
    <div className="max-w-[640px] space-y-3" data-ask-answer={a.kind}>
      {a.care && (
        <div className="rounded-card bg-tint2 p-4 text-body text-ink" data-ask-care>
          {a.care.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      )}
      <p className={`whitespace-pre-line break-words text-ink ${a.headline.length > 90 ? 'text-body font-bold' : 'text-section'}`} data-ask-headline>
        {a.headline}
      </p>
      {a.lines.map((x) => (
        <p key={x} className="text-body text-ink">
          {x}
        </p>
      ))}
      {a.tag && (
        <p className="text-caption font-bold text-muted" data-ask-tag>
          {a.tag}
        </p>
      )}
      {a.to && (
        <Chip tone="action" onClick={() => go(a.to!.to)}>
          {a.to.label}
          <Icon name="chevron-right" size={16} />
        </Chip>
      )}
      {a.sources[0] && <Source s={a.sources[0]} />}
      {a.sources.length > 1 && (
        <div data-ask-more>
          <p className="text-caption font-bold text-muted">{t.moreSources}</p>
          {a.sources.slice(1).map((s) => (
            <Fold key={s.index} title={s.line}>
              <Source s={s} />
            </Fold>
          ))}
        </div>
      )}
      {a.ask && (a.kind === 'source' || a.kind === 'date' ? <Fold title={t.notThis}>{help}</Fold> : help)}
      <Sources list={a.near} title={t.near(a.near.length)} />
    </div>
  );
}

function TurnRow({ turn, onRetry }: { turn: Turn; onRetry: () => void }) {
  return (
    <li data-ask-turn className="scroll-mt-24">
      <p className="ml-auto w-fit max-w-[85%] break-words rounded-card bg-blue px-4 py-3 text-body font-semibold text-on-blue">
        <span className="sr-only">{t.you}: </span>
        {turn.q}
      </p>
      <div className="mt-4">
        {turn.a ? (
          <Answer a={turn.a} />
        ) : turn.failed ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-body text-danger">{t.loadError}</p>
            <Button size="sm" kind="secondary" onClick={onRetry}>
              {ko.fail.retry}
            </Button>
          </div>
        ) : (
          <p className="text-body text-muted">{t.loading}</p>
        )}
      </div>
    </li>
  );
}

export function Ask() {
  const { student, studentId, admissionYear, log, inScene, signedIn, role } = useApp();
  // 로그인 전 · 운영자 화면에도 체험 학생 값이 들어 있다. 그 값을 이 사람의 기록이라고 답하지 않는다
  const known = inScene || (signedIn && role === 'student');
  const plan = usePlanSummary();
  const turns = useTurns(studentId);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  // 화면 안에서 넘어오면 첫 그림 때는 주소가 아직 앞 화면 것이라, 그린 뒤에 읽는다
  useEffect(() => {
    if (inScene) return;
    const q = (new URLSearchParams(window.location.search).get('q') ?? '').trim().slice(0, MAX_QUESTION);
    if (q) queueMicrotask(() => setText((now) => now || q));
  }, [inScene]);
  const count = turns.length;
  const settled = turns.at(-1)?.a;
  // 새 질문이 위 메뉴 바로 아래에 오게(긴 답도 첫 줄부터 읽는다)
  useEffect(() => {
    if (count > 0) list.current?.lastElementChild?.scrollIntoView({ block: 'start' });
  }, [count, settled]);

  const ask = async (raw: string) => {
    const q = raw.trim().slice(0, MAX_QUESTION);
    if (!q) return input.current?.focus();
    setText('');
    const id = askStore.add(studentId, q);
    try {
      const ix = await loadIndex();
      const units = [student.slots.primary, student.slots.secondary].filter((x): x is string => !!x).map((x) => unitName(cur, x));
      const a = buildAnswer(ix, q, known ? { admissionYear, units } : { admissionYear: null, units: [] }, known ? buildMineAnswers(plan) : null, consultData.desks, { cal: calendar, today: todayIso() });
      log('qa_search', { found: a.kind === 'source' || a.kind === 'mine' || a.kind === 'date' });
      askStore.settle(id, { a: inScene ? a : await summarized(q, a) });
    } catch {
      askStore.settle(id, { failed: true });
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text);
  };
  const asked = new Set(turns.map((x) => x.q));
  const examples = t.examples.filter((x) => !asked.has(x));
  return (
    <section className="max-w-[760px]" data-guide="ask" data-ask>
      <PageTitle title={t.title} sub={t.sub} subClass="block" />
      <div aria-live="polite" data-ask-log>
        {turns.length > 0 && (
          <ol ref={list} className="mb-6 space-y-6">
            {turns.map((x) => (
              <TurnRow
                key={x.id}
                turn={x}
                onRetry={() => {
                  askStore.remove(x.id);
                  void ask(x.q);
                }}
              />
            ))}
          </ol>
        )}
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <input
          ref={input}
          id="ask-input"
          type="text"
          autoComplete="off"
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t.label}
          placeholder={t.placeholder}
          maxLength={MAX_QUESTION}
          className={`${FIELD} min-w-0 flex-1`}
        />
        <Button onClick={() => void ask(text)}>{t.send}</Button>
      </form>
      {/* 묻는 칸이 먼저, 예시 질문은 그 아래 */}
      {examples.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" data-ask-examples>
          {examples.map((x) => (
            <Chip key={x} onClick={() => void ask(x)}>
              {x}
            </Chip>
          ))}
        </div>
      )}
      {turns.length > 0 && (
        <button type="button" onClick={askStore.clear} className="hdh-press mt-1 inline-flex min-h-[44px] items-center px-2 text-caption font-bold text-muted">
          {t.clear}
        </button>
      )}
      <PageInfoPortal>
        <p>{t.basis}</p>
      </PageInfoPortal>
    </section>
  );
}
