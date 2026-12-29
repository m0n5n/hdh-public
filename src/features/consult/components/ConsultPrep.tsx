'use client';

// 상담 준비 카드(/consult/card): 한 장짜리 카드(인쇄·PDF)가 먼저, 읽기 전용 링크·QR과 상담 기록은 그 아래 접힌 칸. 지난 상담에서 정한 것은 있을 때만 맨 위에 보인다.
import { useMemo, useState } from 'react';
import {
  DECISIONS_MAX,
  SHARE_DAYS,
  SHARE_SCOPES,
  daysBetween,
  encodeShare,
  guessLink,
  lastConsult,
  makeSnapshot,
  proposalToNote,
  shareStatus,
  suggestDue,
  type ConsultNote,
  type Decision,
  type DecisionLink,
  type ShareDays,
  type ShareScope,
} from '@/lib/consult';
import { termLabel } from '@/lib/engine';
import { regularTermNumbers } from '@/lib/roadmap';
import { ko } from '@/content/ko';
import { Button, Card, Chip, FIELD, MobileFold, Note, PageTitle, SectionTitle, Segmented, Select, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Basis } from '@/features/demo/Basis';
import { courseName, cur, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { buildCardViewModel, defaultQuestions, plainNotes, questionText } from '../viewModel';
import { calendar, consultData, useAsk, useConsultCard } from '../useConsult';
import { consultActions, useConsultStore, type ShareRecord } from '../store';
import { isoOf, monthDayOf, nowMs, randomId } from '../time';
import { CardView } from './CardView';
import { Qr } from './Qr';

const dateOf = isoOf;
const dateText = monthDayOf;

export function ConsultPrep() {
  const { studentId, student, signInAdvisor, showToast, log, representative, updateRoadmap, role, signedIn } = useApp();
  const { card, store } = useConsultCard();
  const saved = useConsultStore();
  const ask = useAsk();
  const c = ko.consult;
  const [name, setName] = useState('');
  // 교수님 제안을 받아들이면 접힌 상담 기록을 편다(옮겨진 할 일이 바로 보이게)
  const [accepted, setAccepted] = useState(0);
  const questions = store.questions ?? defaultQuestions(card.signals);
  const setQuestions = (q: (number | string)[]) => consultActions.setQuestions(studentId, q);
  // 내 카드 화면은 범위를 모두 고른 요약판으로 그린다(공유받는 사람이 보는 모양과 같다)
  const fullVm = useMemo(
    () => buildCardViewModel(cur, consultData, makeSnapshot(card, { id: 'preview0', now: 0, days: 1, scopes: SHARE_SCOPES, questions: [] })),
    [card],
  );
  const last = lastConsult(store.notes);
  const myShareIds = new Set(store.shares.map((s) => s.id));
  const proposals = saved.advisor.proposals.filter((p) => myShareIds.has(p.shareId) && !store.accepted.includes(p.id));

  const accept = (p: (typeof proposals)[number]) => {
    const today = todayIso();
    const note = proposalToNote(p, randomId());
    const withDue: ConsultNote = { ...note, decisions: note.decisions.map((d) => (d.todo ? { ...d, todo: { ...d.todo, due: suggestDue(calendar, d.todo.link, today)?.date ?? null } } : d)) };
    consultActions.saveNote(studentId, withDue);
    consultActions.accept(studentId, p.id);
    setAccepted((n) => n + 1);
    log('consult_note_create', { from: 'advisor' });
    showToast(c.proposalAccepted);
  };

  const placeToRoadmap = (noteId: string, d: Decision) => {
    const link = d.todo?.link;
    if (!link || link.kind !== 'roadmap' || !link.code || !link.term) return;
    const area = (link.area ?? 'primary') as 'primary' | 'secondary' | 'minor';
    updateRoadmap(representative.id, (r) => {
      const has = r.terms.some((t) => t.term === link.term);
      const item = { kind: 'course' as const, code: link.code!, area, status: 'planned' as const };
      const terms = has ? r.terms.map((t) => (t.term === link.term ? { ...t, items: t.items.some((i) => i.kind === 'course' && i.code === link.code) ? t.items : [...t.items, item] } : t)) : [...r.terms, { term: link.term!, items: [item] }];
      return { ...r, terms: terms.sort((a, b) => a.term - b.term) };
    });
    consultActions.recommend(studentId, { term: link.term, code: link.code });
    consultActions.updateNote(studentId, noteId, (n) => ({ ...n, decisions: n.decisions.map((x) => (x.id === d.id ? { ...x, placed: true } : x)) }));
    showToast(c.placed);
  };

  return (
    <div data-tour="consult-card" data-guide="consult-card" data-print-card className="lg:max-w-[820px]">
      <PageTitle
        title={c.cardTitle}
        sub={role === 'student' && signedIn ? c.cardSub : c.cardSample}
        right={
          <span className="no-print">
            <Button kind="secondary" icon="download" onClick={() => window.print()}>
              {c.print}
            </Button>
          </span>
        }
      />
      {last && (
        <Card className="mb-4" strong>
          <SectionTitle>{c.lastTitle}</SectionTitle>
          <p className="text-caption text-muted">{c.lastHead(last.note.date, last.note.place, last.done, last.total)}</p>
          <ul className="mt-2 space-y-1">
            {last.note.decisions.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-body">
                <Tag tone={d.done ? 'success' : 'gray'} icon={d.done ? 'check' : undefined}>
                  {d.done ? c.done : c.notYet}
                </Tag>
                <span className="min-w-0 flex-1">{d.text}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {proposals.length > 0 && (
        <div className="no-print mb-4 space-y-2">
          {proposals.map((p) => (
            <Note key={p.id} title={c.proposalTitle} tone="info">
              <ul className="list-disc space-y-1 pl-6">
                {p.decisions.map((d) => (
                  <li key={d.id}>{d.text}</li>
                ))}
              </ul>
              {p.marks.length > 0 && <p className="mt-1 text-muted">{c.proposalMarks(p.marks.length)}</p>}
              <div className="mt-2">
                <Button size="sm" onClick={() => accept(p)}>
                  {c.proposalAccept}
                </Button>
              </div>
            </Note>
          ))}
        </div>
      )}
      <article className="print-sheet rounded-card border border-edge bg-raised p-4 lg:p-6">
        <h2 className="mb-2 text-section text-deep">
          {c.cardTitle}
          <span className="ml-2 text-caption font-semibold text-muted">{todayIso()}</span>
        </h2>
        <label className="no-print mb-2 block text-caption text-muted">
          {c.nameLabel}
          <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} className={`mt-1 w-full ${FIELD}`} autoComplete="off" />
          <span className="mt-1 block">{c.nameHint}</span>
        </label>
        <CardView
          vm={fullVm}
          preview
          name={name.trim() || undefined}
          onAsk={(s) => ask(s.topic)}
          questions={<QuestionsEditor questions={questions} onChange={setQuestions} signals={card.signals} />}
          extra={
            <>
            {store.compare && store.compare.length > 0 && (
              <section className="break-inside-avoid border-t border-line-soft pt-2">
                <h3 className="text-caption font-bold text-muted">{ko.whatIf.attachTitle}</h3>
                <p className="text-caption text-muted">{ko.whatIf.attachSub}</p>
                <ul className="mt-1 space-y-1 text-caption text-ink">
                  {store.compare.map((b) => (
                    <li key={b.name}>
                      <span className="font-bold">{b.name}</span> · {b.graduation} · {b.remaining} · {b.outcome}
                    </li>
                  ))}
                </ul>
                <span className="no-print">
                  <Button size="sm" kind="ghost" onClick={() => consultActions.detachCompare(studentId)}>
                    {ko.whatIf.attachRemove}
                  </Button>
                </span>
              </section>
            )}
            {card.unverified.length > 0 ? (
              <section className="break-inside-avoid border-t border-line-soft pt-2">
                <h3 className="text-caption font-bold text-muted">{c.unverifiedCardTitle}</h3>
                <p className="text-caption text-muted">{c.unverifiedCardSub}</p>
                <ul className="mt-1 list-disc space-y-1 pl-6 text-caption text-ink">
                  {plainNotes(card.unverified).map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            </>
          }
        />
      </article>
      <div className="no-print mt-4 space-y-3">
        <MobileFold always title={c.shareTitle} summary={c.shareSub} data-guide="consult-share">
          <div className="space-y-4">
            <SharePanel card={card} questions={questions} shares={store.shares} onAdvisor={(url) => signInAdvisor(url.slice(url.indexOf('/consult/view')))} />
          </div>
        </MobileFold>
        <MobileFold key={accepted} defaultOpen={accepted > 0} always title={c.noteTitle} summary={c.noteSub} data-consult-notes="">
          <NoteEditor key={store.notes.length} studentId={studentId} />
          {store.notes.length > 0 && (
            <Card className="mt-4">
              <ul className="space-y-4" aria-label={c.noteTitle}>
                {store.notes.map((n) => (
                  <li key={n.id}>
                    <p className="text-caption font-bold text-muted">
                      {n.date} · {n.place}
                      {n.fromAdvisor && <Tag tone="blue">{c.recommended}</Tag>}
                    </p>
                    <ul className="mt-1 space-y-2">
                      {n.decisions.map((d) => (
                        <DecisionRow key={d.id} studentId={studentId} note={n} d={d} completedTerms={student.completedTerms} onPlace={() => placeToRoadmap(n.id, d)} />
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </MobileFold>
      </div>
      <Basis />
    </div>
  );
}

function QuestionsEditor({ questions, onChange, signals }: { questions: (number | string)[]; onChange: (q: (number | string)[]) => void; signals: Parameters<typeof questionText>[2] }) {
  const c = ko.consult;
  return (
    <div data-guide="consult-questions">
      <p className="no-print text-caption text-muted">{c.questionsHint}</p>
      <ol className="mt-1 space-y-1">
        {questions.map((q, i) => (
          <li key={i} className="flex items-center gap-1">
            <span className="w-6 flex-none text-caption font-bold text-muted">{i + 1}.</span>
            <input
              aria-label={c.questionLabel(i + 1)}
              value={questionText(cur, q, signals)}
              maxLength={100}
              onChange={(e) => onChange(questions.map((x, j) => (j === i ? e.target.value : x)))}
              className="min-h-[44px] w-full flex-1 rounded-box border border-dashed border-line px-2 text-body text-ink"
            />
            <span className="no-print">
              <Chip onClick={() => onChange(questions.filter((_, j) => j !== i))}>
                <Icon name="x" size={16} />
                <span className="sr-only">{c.questionRemove}</span>
              </Chip>
            </span>
          </li>
        ))}
      </ol>
      {questions.length < 5 && (
        <span className="no-print">
          <Chip tone="action" onClick={() => onChange([...questions, ''])}>
            <Icon name="plus" size={16} />
            {c.questionAdd}
          </Chip>
        </span>
      )}
    </div>
  );
}

function SharePanel({ card, questions, shares, onAdvisor }: { card: ReturnType<typeof useConsultCard>['card']; questions: (number | string)[]; shares: ShareRecord[]; onAdvisor: (url: string) => void }) {
  const { studentId, showToast, log } = useApp();
  const c = ko.consult;
  const [scopes, setScopes] = useState<ShareScope[]>(['credits', 'roadmap', 'questions']);
  const [days, setDays] = useState<ShareDays>(7);
  const [made, setMade] = useState<ShareRecord | null>(null);
  const now = nowMs();
  const make = async () => {
    if (scopes.length === 0) return showToast(c.shareNeedScope);
    const id = randomId();
    const snap = makeSnapshot(card, { id, now: nowMs(), days, scopes, questions });
    const url = `${window.location.origin}/consult/view#${await encodeShare(snap)}`;
    const rec: ShareRecord = { id, createdAt: snap.createdAt, expiresAt: snap.expiresAt, scopes: snap.scopes, revoked: false, url };
    consultActions.addShare(studentId, rec);
    setMade(rec);
    log('consult_share_create', { days, scopes: snap.scopes.length });
    showToast(c.shareMade);
  };
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(c.shareCopied);
    } catch {
      showToast(c.shareCopyFail);
    }
  };
  const current = made ? (shares.find((s) => s.id === made.id) ?? made) : null;
  return (
    <>
      <Card>
        <fieldset>
          <legend className="text-caption font-bold text-muted">{c.scopesLabel}</legend>
          <div className="mt-1 grid grid-cols-2 gap-1">
            {SHARE_SCOPES.map((s) => (
              <label key={s} className="flex min-h-[44px] items-center gap-2 text-body">
                <input type="checkbox" className="h-5 w-5 accent-blue" checked={scopes.includes(s)} onChange={(e) => setScopes((list) => (e.target.checked ? [...list, s] : list.filter((x) => x !== s)))} />
                {c.scope[s]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-2">
          <p className="mb-1 text-caption font-bold text-muted">{c.daysLabel}</p>
          <Segmented value={String(days)} options={SHARE_DAYS.map((d) => ({ id: String(d), label: c.days(d) }))} onChange={(v) => setDays(Number(v) as ShareDays)} label={c.daysLabel} />
        </div>
        <div className="mt-4">
          <Button full onClick={make} disabled={scopes.length === 0}>
            {c.shareMake}
          </Button>
        </div>
        {current && shareStatus(current, now, new Set(current.revoked ? [current.id] : [])) === 'ok' && (
          <div className="mt-4 flex flex-col items-center gap-2 border-t border-line-soft pt-4">
            <Qr text={current.url} />
            <p className="text-caption text-muted">{c.shareUntil(dateText(current.expiresAt))}</p>
            <input readOnly value={current.url} aria-label={c.shareCopy} onFocus={(e) => e.target.select()} className={`w-full text-caption ${FIELD}`} />
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" kind="secondary" onClick={() => copy(current.url)}>
                {c.shareCopy}
              </Button>
              <Button size="sm" kind="secondary" onClick={() => onAdvisor(current.url)}>
                {c.openAsAdvisor}
              </Button>
            </div>
          </div>
        )}
        <p className="mt-4 text-caption text-muted">{c.shareDemoNote}</p>
      </Card>
      {shares.length > 0 && (
        <Card>
          <SectionTitle>{c.shareList}</SectionTitle>
          <ul className="mt-2 divide-y divide-tint">
            {shares.map((s) => {
              const st = shareStatus(s, now, new Set(s.revoked ? [s.id] : []));
              return (
                <li key={s.id} className="flex min-h-[48px] flex-wrap items-center gap-2 py-1">
                  <Tag tone={st === 'ok' ? 'success' : 'gray'}>{st === 'ok' ? c.shareActive : st === 'revoked' ? c.shareRevoked : c.shareExpired}</Tag>
                  <span className="min-w-0 flex-1 basis-48 text-caption text-ink">
                    {dateText(s.createdAt)} · {s.scopes.map((x) => c.scope[x]).join(', ')}
                    <span className="block text-muted">{c.viewExpires(dateOf(s.expiresAt))}</span>
                  </span>
                  {st === 'ok' && (
                    <Button
                      size="sm"
                      kind="ghost"
                      onClick={() => {
                        consultActions.revokeShare(studentId, s.id);
                        showToast(c.shareOffDone);
                      }}
                    >
                      {c.shareOff}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}

function NoteEditor({ studentId }: { studentId: string }) {
  const { showToast, log } = useApp();
  const c = ko.consult;
  const [date, setDate] = useState(todayIso());
  const [place, setPlace] = useState('');
  const [items, setItems] = useState<string[]>(['']);
  const desks = [...new Set(['지도교수', ...[...consultData.desks.values()].flatMap((d) => (d.desk ? [d.desk] : []))])];
  const save = () => {
    const decisions = items.map((t) => t.trim()).filter(Boolean);
    if (!place.trim() || decisions.length === 0) return showToast(c.noteNeed);
    consultActions.saveNote(studentId, { id: randomId(), date, place: place.trim().slice(0, 60), topic: null, fromAdvisor: false, decisions: decisions.map((text) => ({ id: randomId(8), text: text.slice(0, 120), done: false })) });
    log('consult_note_create', { from: 'student' });
    showToast(c.noteSaved);
  };
  return (
    <Card>
      <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
        <label className="text-caption text-muted">
          {c.noteDate}
          <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayIso())} className={`mt-1 w-full ${FIELD}`} />
        </label>
        <label className="text-caption text-muted">
          {c.notePlace}
          <input value={place} list="consult-desks" maxLength={60} onChange={(e) => setPlace(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
          <datalist id="consult-desks">
            {desks.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <span className="mt-1 block">{c.notePlaceHint}</span>
        </label>
      </div>
      <div className="mt-2 space-y-1">
        {items.map((t, i) => (
          <input key={i} aria-label={c.noteDecision(i + 1)} placeholder={c.noteDecision(i + 1)} value={t} maxLength={120} onChange={(e) => setItems((list) => list.map((x, j) => (j === i ? e.target.value : x)))} className={`w-full ${FIELD}`} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.length < DECISIONS_MAX && (
          <Button size="sm" kind="ghost" icon="plus" onClick={() => setItems((list) => [...list, ''])}>
            {c.noteDecisionAdd}
          </Button>
        )}
        <Button size="sm" onClick={save}>
          {c.noteSave}
        </Button>
      </div>
    </Card>
  );
}

function DecisionRow({ studentId, note, d, completedTerms, onPlace }: { studentId: string; note: ConsultNote; d: Decision; completedTerms: number; onPlace: () => void }) {
  const { showToast } = useApp();
  const c = ko.consult;
  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState<DecisionLink>(() => d.todo?.link ?? guessLink(d.text));
  const suggestion = suggestDue(calendar, link, todayIso());
  const [due, setDue] = useState<string>('');
  const dueValue = due || suggestion?.date || '';
  const setDecision = (fn: (x: Decision) => Decision) => consultActions.updateNote(studentId, note.id, (n) => ({ ...n, decisions: n.decisions.map((x) => (x.id === d.id ? fn(x) : x)) }));
  // 정한 일을 넣을 학기 고르기: 이번 학기부터 8번째 학기까지(남은 학기 함수 하나로 센다, V-1)
  const terms = regularTermNumbers(completedTerms, false);
  return (
    <li className="rounded-box bg-tint2 p-2">
      <label className="flex min-h-[44px] items-center gap-2 text-body">
        <input type="checkbox" className="h-5 w-5 accent-blue" checked={d.done} onChange={(e) => setDecision((x) => ({ ...x, done: e.target.checked }))} />
        <span className={`min-w-0 flex-1 ${d.done ? 'text-muted line-through' : 'text-ink'}`}>{d.text}</span>
      </label>
      {d.todo ? (
        <div className="flex flex-wrap items-center gap-2 pl-7">
          <Tag tone="blue">{c.link[d.todo.link.kind]}</Tag>
          <span className="text-caption text-muted">{c.todoDue(d.todo.due ? daysBetween(todayIso(), d.todo.due) : null, d.todo.due)}</span>
          {d.todo.link.kind === 'roadmap' && d.todo.link.code && d.todo.link.term && (
            <span className="text-caption text-muted">{c.proposeCourseText(courseName(d.todo.link.code), termLabel(d.todo.link.term))}</span>
          )}
          {d.todo.link.kind === 'roadmap' && d.todo.link.code && d.todo.link.term && !d.placed && (
            <Button size="sm" kind="secondary" onClick={onPlace}>
              {c.placeToRoadmap}
            </Button>
          )}
          {d.placed && <Tag tone="success" icon="check">{c.placed}</Tag>}
        </div>
      ) : editing ? (
        <div className="mt-1 grid gap-2 pl-7 sm:grid-cols-3">
          <label className="text-caption text-muted">
            {c.linkLabel}
            <Select
              label={c.linkLabel}
              value={link.kind}
              onChange={(v) => setLink(v === 'consult' ? { kind: 'consult', topic: 'course-plan' } : ({ kind: v } as DecisionLink))}
              className="mt-1 w-full"
            >
              {(['roadmap', 'change', 'activities', 'consult', 'none'] as const).map((k) => (
                <option key={k} value={k}>
                  {c.link[k]}
                </option>
              ))}
            </Select>
          </label>
          {link.kind === 'roadmap' && (
            <label className="text-caption text-muted">
              {c.termLabel}
              <Select label={c.termLabel} value={String(link.term ?? '')} onChange={(v) => setLink({ ...link, term: v ? Number(v) : undefined })} className="mt-1 w-full">
                <option value="">-</option>
                {terms.map((t) => (
                  <option key={t} value={t}>
                    {termLabel(t)}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <label className="text-caption text-muted">
            {c.dueLabel}
            <input type="date" value={dueValue} onChange={(e) => setDue(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
          </label>
          <p className="text-caption text-muted sm:col-span-3">{suggestion ? c.dueSuggested(suggestion.event, suggestion.start, suggestion.date) : c.dueNone}</p>
          <div className="sm:col-span-3">
            <Button
              size="sm"
              onClick={() => {
                setDecision((x) => ({ ...x, todo: { due: dueValue || null, link } }));
                setEditing(false);
                showToast(c.todoMade);
              }}
            >
              {c.makeTodo}
            </Button>
          </div>
        </div>
      ) : (
        !d.done && (
          <div className="pl-7">
            <Chip tone="action" onClick={() => setEditing(true)}>
              {c.makeTodo}
            </Chip>
          </div>
        )
      )}
    </li>
  );
}
