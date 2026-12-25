'use client';

// 지도교수 화면 체험(/advisor): 학생이 공유해서 교수가 "보관"한 카드만 본다. 상담 기록을 남기면 학생에게 "정한 것" 제안으로 간다.
// 이 화면은 공유 요약판(주소 # 뒤 문자열)만 읽는다. 학생의 이수 기록·로드맵·상담 기록은 읽지 않는다.
import { useEffect, useMemo, useState } from 'react';
import { SHARE_SCOPES, decodeShare, encodeShare, inboxRow, makeSnapshot, proposableCourses, type ShareSnapshot } from '@/lib/consult';
import { termLabel } from '@/lib/engine';
import { regularTermNumbers } from '@/lib/roadmap';
import { ko } from '@/content/ko';
import { Button, Card, EmptyState, FIELD, PageTitle, SectionTitle, Select, Tag } from '@/components/ui';
import { courseName, cur, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { buildCardViewModel, defaultQuestions, scopeNames } from '../viewModel';
import { consultData, useConsultCard } from '../useConsult';
import { consultActions, revokedIds, useConsultStore } from '../store';
import { monthDayOf, nowMs, randomId } from '../time';
import { CardView } from './CardView';

const dateText = monthDayOf;

export function Advisor() {
  const saved = useConsultStore();
  const { signIn, studentId } = useApp();
  const c = ko.consult;
  const [snaps, setSnaps] = useState<Record<string, ShareSnapshot | null>>({});
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all(saved.advisor.inbox.map(async (x) => [x.shareId, await decodeShare(x.fragment)] as const)).then((list) => {
      if (alive) setSnaps(Object.fromEntries(list.map(([id, r]) => [id, r.ok ? r.snapshot : null])));
    });
    return () => {
      alive = false;
    };
  }, [saved.advisor.inbox]);
  // 처음 들어온 심사위원 · 교수가 빈 화면에서 멈추지 않게: 가상 학생의 카드 한 장을 받아 본다(이 브라우저에만). 내 기록으로 들어온 학생의 카드는 예시로 쓰지 않는다
  const { card } = useConsultCard();
  const receiveSample = async () => {
    const snap = makeSnapshot(card, { id: randomId(), now: nowMs(), days: 7, scopes: SHARE_SCOPES, questions: defaultQuestions(card.signals) });
    consultActions.keep(snap.id, await encodeShare(snap), nowMs());
    setOpen(snap.id);
  };
  const now = nowMs();
  const revoked = revokedIds(saved);
  return (
    <div>
      <PageTitle title={c.advisorTitle} sub={c.advisorSub} right={<Tag tone="warn">{c.advisorDemo}</Tag>} />
      <SectionTitle className="mb-2">{c.inboxTitle}</SectionTitle>
      {saved.advisor.inbox.length === 0 ? (
        <EmptyState art="chat" title={c.inboxEmpty} action={studentId === 'me' ? undefined : <Button onClick={() => void receiveSample()}>예시 카드 보기</Button>} />
      ) : (
        <ul className="space-y-2">
          {saved.advisor.inbox.map((x) => {
            const snap = snaps[x.shareId];
            if (!snap) return null;
            const row = inboxRow(snap, x.receivedAt, now, revoked);
            const ok = row.status === 'ok';
            return (
              <li key={x.shareId}>
                <Card strong={open === x.shareId}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block text-body font-bold text-ink">{ok ? c.inboxCard(snap.student.affiliation, snap.basis.admissionYear) : row.status === 'revoked' ? c.viewRevoked : c.viewExpired}</span>
                      <span className="block text-caption text-muted">{c.inboxRow(dateText(row.receivedAt), dateText(row.expiresAt), ok ? row.signalCount : 0)}</span>
                      {ok && <span className="block text-caption text-muted">{c.viewShared(scopeNames(row.scopes))}</span>}
                    </span>
                    {ok && (
                      <Button size="sm" kind="secondary" onClick={() => setOpen((o) => (o === x.shareId ? null : x.shareId))}>
                        {open === x.shareId ? c.inboxClose : c.inboxOpen}
                      </Button>
                    )}
                  </div>
                  {ok && open === x.shareId && <AdvisorDetail snap={snap} />}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-6">
        <Button kind="ghost" onClick={() => signIn(studentId)}>
          {c.backToStudent}
        </Button>
      </div>
    </div>
  );
}

function AdvisorDetail({ snap }: { snap: ShareSnapshot }) {
  const { showToast } = useApp();
  const c = ko.consult;
  const vm = useMemo(() => buildCardViewModel(cur, consultData, snap), [snap]);
  const courses = proposableCourses(snap);
  // 제안을 넣을 학기 고르기: 이번 학기부터 8번째 학기까지(남은 학기 함수 하나로 센다, V-1)
  const terms = regularTermNumbers(snap.student.completedTerms, false);
  const [texts, setTexts] = useState<string[]>(['']);
  const [course, setCourse] = useState(courses[0]?.code ?? '');
  const [term, setTerm] = useState(terms[0] ?? snap.student.completedTerms + 1);
  const [placements, setPlacements] = useState<{ code: string; term: number; role: string }[]>([]);
  const send = () => {
    const free = texts.map((t) => t.trim()).filter(Boolean).map((text) => ({ id: randomId(), text: text.slice(0, 120), link: { kind: 'none' as const } }));
    const placed = placements.map((p) => ({ id: randomId(), text: c.proposeCourseText(courseName(p.code), termLabel(p.term)).slice(0, 120), link: { kind: 'roadmap' as const, term: p.term, code: p.code, area: p.role } }));
    const decisions = [...placed, ...free].slice(0, 5);
    if (decisions.length === 0) return showToast(c.proposeNeed);
    consultActions.propose({ id: randomId(), shareId: snap.id, date: todayIso(), place: '지도교수', decisions, marks: placements.map((p) => ({ term: p.term, code: p.code })) });
    setTexts(['']);
    setPlacements([]);
    showToast(c.proposeSent);
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <div className="rounded-card border border-line-soft p-2">
        <CardView vm={vm} />
      </div>
      <div>
        <SectionTitle>{c.proposeTitle}</SectionTitle>
        <p className="text-caption text-muted">{c.proposeSub}</p>
        <p className="mt-2 text-caption font-bold text-muted">{c.proposeCourse}</p>
        {courses.length > 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Select label={c.proposeCourse} value={course} onChange={setCourse} className="min-w-0 flex-1 basis-48">
              {courses.map((x) => (
                <option key={x.code} value={x.code}>
                  {courseName(x.code)}
                </option>
              ))}
            </Select>
            <Select label={c.termLabel} value={String(term)} onChange={(v) => setTerm(Number(v))}>
              {terms.map((t) => (
                <option key={t} value={t}>
                  {termLabel(t)}
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              kind="secondary"
              icon="plus"
              onClick={() => {
                const role = courses.find((x) => x.code === course)?.role ?? 'primary';
                if (course && !placements.some((p) => p.code === course)) setPlacements((list) => [...list, { code: course, term, role }].slice(0, 5));
              }}
            >
              {c.recommended}
            </Button>
          </div>
        ) : (
          <p className="text-caption text-muted">{c.proposeCourseNone}</p>
        )}
        {placements.length > 0 && (
          <ul className="mt-2 space-y-1">
            {placements.map((p) => (
              <li key={p.code} className="flex items-center gap-2 text-body">
                <Tag tone="blue">{c.recommended}</Tag>
                {c.proposeCourseText(courseName(p.code), termLabel(p.term))}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 space-y-1">
          {texts.map((t, i) => (
            <input key={i} aria-label={c.noteDecision(i + 1)} placeholder={c.noteDecision(i + 1)} value={t} maxLength={120} onChange={(e) => setTexts((list) => list.map((x, j) => (j === i ? e.target.value : x)))} className={`w-full ${FIELD}`} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {texts.length + placements.length < 5 && (
            <Button size="sm" kind="ghost" icon="plus" onClick={() => setTexts((list) => [...list, ''])}>
              {c.noteDecisionAdd}
            </Button>
          )}
          <Button size="sm" onClick={send}>
            {c.proposeSend}
          </Button>
        </div>
      </div>
    </div>
  );
}
