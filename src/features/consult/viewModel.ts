// 상담 연결 화면 값: 위험 신호 문장·질문·물어볼 곳 칩, 상담 카드(공유 요약판) 문장, 길찾기, 할 일, 운영 통계.
// 계산은 lib/consult가 하고, 여기서는 문장(content/ko.ts)과 표시 상태만 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import { termLabel } from '../../lib/engine/graduation';
import {
  SHARE_SCOPES,
  SIGNAL_TOPIC,
  isUrl,
  signalKey,
  type ConsultData,
  type ConsultTodo,
  type RiskSignal,
  type ShareScope,
  type ShareSnapshot,
  type TopicGuide,
  type TopicId,
} from '../../lib/consult';
import { courseName, unitName } from '../names';

// ---------- 위험 신호 ----------
export interface SignalView {
  key: string;
  text: string;
  question: string;
  topic: TopicId;
  /** "이건 ○○에 물어보세요" */
  chip: string;
}

export function signalText(cur: Curriculum, s: RiskSignal): string {
  const t = ko.consult.signal;
  switch (s.kind) {
    case 'converted-to-free':
      return t[s.kind](s.credits, s.count);
    case 'change-converted':
      return t[s.kind](s.toUnit, s.credits);
    case 'change-later':
      return t[s.kind](s.toUnit, s.extraTerms);
    case 'liberal-areas':
      return t[s.kind](s.done, s.min);
    case 'liberal-required':
      return t[s.kind](s.groups);
    case 'heavy-term':
      return t[s.kind](termLabel(s.term), s.credits, s.cap, s.onTime);
    case 'delayed':
      return t[s.kind](s.delayedTerms);
    case 'not-recently-offered':
      return t[s.kind](courseName(cur, s.code), s.lastTerm);
    case 'not-offered':
      return t[s.kind](courseName(cur, s.code), s.semester, termLabel(s.term));
    case 'prerequisite':
      return t[s.kind](courseName(cur, s.code), courseName(cur, s.requires));
    case 'extracurricular-tight':
      return t[s.kind](s.remaining, s.termsLeft, s.perTermCap);
    case 'gpa-low':
      return t[s.kind](s.value, s.min);
    case 'change-pending':
      return t[s.kind](s.toUnit, s.credits);
    case 'change-last-chance':
      return t[s.kind]();
  }
}

/** 신호마다 미리 정해 둔 질문(규칙 기반, AI가 만들지 않는다) */
export function signalQuestion(cur: Curriculum, s: RiskSignal): string {
  const q = ko.consult.question;
  switch (s.kind) {
    case 'converted-to-free':
      return q[s.kind](s.credits);
    case 'change-converted':
      return q[s.kind](s.toUnit, s.credits);
    case 'change-later':
      return q[s.kind](s.toUnit);
    case 'liberal-areas':
      return q[s.kind]();
    case 'liberal-required':
      return q[s.kind](s.groups[0] ?? '');
    case 'heavy-term':
      return q[s.kind](termLabel(s.term), s.credits);
    case 'delayed':
      return q[s.kind]();
    case 'not-recently-offered':
      return q[s.kind](courseName(cur, s.code));
    case 'not-offered':
      return q[s.kind](courseName(cur, s.code));
    case 'prerequisite':
      return q[s.kind](courseName(cur, s.code), courseName(cur, s.requires));
    case 'extracurricular-tight':
      return q[s.kind](s.remaining);
    case 'gpa-low':
      return q[s.kind]();
    case 'change-pending':
      return q[s.kind](s.toUnit);
    case 'change-last-chance':
      return q[s.kind]();
  }
}

export function askChip(data: ConsultData, topic: TopicId): string {
  const d = data.desks.get(topic)!;
  return ko.consult.askChip(d.desk, d.title);
}

export function signalViews(cur: Curriculum, data: ConsultData, signals: readonly RiskSignal[]): SignalView[] {
  return signals.map((s) => ({ key: signalKey(s), text: signalText(cur, s), question: signalQuestion(cur, s), topic: SIGNAL_TOPIC[s.kind], chip: askChip(data, SIGNAL_TOPIC[s.kind]) }));
}

/** 처음 보일 질문 3개: 앞의 위험 신호 순번(숫자)으로 채우고, 모자라면 일반 질문(글)으로 채운다 */
export function defaultQuestions(signals: readonly RiskSignal[], count = 3): (number | string)[] {
  const out: (number | string)[] = signals.slice(0, count).map((_, i) => i);
  for (const g of ko.consult.genericQuestions) if (out.length < count) out.push(g);
  return out;
}

export function questionText(cur: Curriculum, q: number | string, signals: readonly RiskSignal[]): string {
  if (typeof q === 'string') return q;
  const s = signals[q];
  return s ? signalQuestion(cur, s) : '';
}

// ---------- 상담 카드(공유 요약판) ----------
export function slotLabelOf(unitKind: string, role: string): string {
  const isTrack = unitKind === 'track';
  if (role === 'primary') return isTrack ? '제1트랙' : '학과 전공';
  if (role === 'secondary') return isTrack ? '제2트랙' : '제2전공';
  return '부전공';
}

export interface CardViewModel {
  basis: string;
  basics: { label: string; value: string }[];
  credits: { head: string; rows: { label: string; value: string; sub?: string }[] } | null;
  extracurricular: string | null;
  roadmap: { head: string; rows: { label: string; value: string }[] } | null;
  signals: SignalView[];
  questions: string[];
  /** 공유하지 않은 범위 이름 */
  hidden: string[];
  scopes: string[];
}

export function scopeNames(scopes: readonly ShareScope[]): string[] {
  return scopes.map((s) => ko.consult.scope[s]);
}

export function buildCardViewModel(cur: Curriculum, data: ConsultData, snap: ShareSnapshot): CardViewModel {
  const c = ko.consult;
  const programName = cur.programs.find((p) => p.id === snap.basis.programId)?.name ?? snap.basis.programId;
  const combo = [...snap.student.units.map((u) => `${slotLabelOf(u.unitKind, u.role)} ${unitName(cur, u.unitId)}`), ...snap.student.additions.map((a) => `${a.type === 'md' ? 'MD' : '부전공'} ${unitName(cur, a.unitId)}`)].join(' · ');
  const [y, m, d] = snap.basis.rulesUpdatedAt.split('-').map(Number);
  const cr = snap.credits;
  return {
    basis: ko.basis(snap.basis.admissionYear, y, m, d) + ` · ${programName}`,
    basics: [
      { label: c.basicsTitle, value: `${c.admission(snap.basis.admissionYear)} · ${c.completed(snap.student.completedTerms)}` },
      { label: c.affiliation, value: snap.student.affiliation },
      { label: c.combo, value: combo },
    ],
    credits: cr
      ? {
          head: c.creditsHead(cr.remaining, cr.remainingMajor, termLabel(cr.graduationTerm)),
          rows: [
            { label: c.creditsTotal, value: ko.progress(cr.total[0], cr.total[1]) },
            ...cr.slots.map((s) => {
              const earned = s.byCategory.reduce((a, p) => a + p[0], 0);
              const required = s.byCategory.reduce((a, p) => a + p[1], 0);
              return {
                label: c.slotRow(slotLabelOf(s.unitKind, s.role), unitName(cur, s.unitId)),
                value: ko.progress(Math.min(earned, required), required),
                sub: [c.byCategory(...s.byCategory), s.missingRequired.length > 0 ? c.missingRequired(s.missingRequired.map((x) => courseName(cur, x))) : ''].filter(Boolean).join(' · '),
              };
            }),
            { label: c.liberalRow, value: ko.progress(cr.liberal[0], cr.liberal[1]), sub: cr.liberalAreas ? c.liberalAreas(cr.liberalAreas[0], cr.liberalAreas[1]) : undefined },
            ...(cr.retake ? [{ label: ko.retake.cardLabel, value: ko.retake.cardLine(cr.retake[0], cr.retake[1]) }] : []),
          ],
        }
      : null,
    extracurricular: snap.extracurricular ? c.extraRow(snap.extracurricular.earned, snap.extracurricular.target, snap.extracurricular.remaining) : null,
    roadmap:
      snap.roadmap === undefined
        ? null
        : snap.roadmap === null || snap.roadmap.terms.length === 0
          ? { head: c.roadmapNone, rows: [] }
          : { head: c.roadmapHead(termLabel(snap.roadmap.graduationTerm)), rows: snap.roadmap.terms.map((t) => ({ label: termLabel(t.term), value: c.roadmapTerm(t.courses, t.credits) })) },
    signals: signalViews(cur, data, snap.signals),
    questions: (snap.questions ?? []).map((q) => questionText(cur, q, snap.signals)).filter(Boolean),
    hidden: scopeNames(SHARE_SCOPES.filter((s) => !snap.scopes.includes(s))),
    scopes: scopeNames(snap.scopes),
  };
}

/** 확인할 항목(데이터의 _unverified)에서 저장소 파일 이름 · 과목코드 같은 작업 메모를 빼고 학생이 읽을 말만 남긴다 */
export function plainNotes(notes: readonly string[]): string[] {
  const plain = notes.map((n) =>
    n
      .replace(/\s*\([^()]*(?:docs\/|data-sources\/)[^()]*\)/g, '')
      .replace(/\s*\((?:[A-Z]{1,3}\d{3,}\s*)+\)/g, '')
      .replace(/적용학번시작 2023은 .*가정이다/, '2023학번부터 적용된다고 보고 계산했다'),
  );
  return [...new Set(plain)];
}

// ---------- 길찾기 ----------
export interface FinderViewModel {
  title: string;
  when: string;
  desk: string;
  deskKnown: boolean;
  how: string;
  sources: { text: string; href: string | null }[];
  unverified: string[];
  programs: { name: string; department: string; when: string; url: string }[];
  programNote: string | null;
  periods: string[];
  mind: boolean;
}

export function buildFinderViewModel(data: ConsultData, guide: TopicGuide): FinderViewModel {
  const c = ko.consult;
  const { desk, programs } = guide;
  const list = [...programs.open.map((p) => ({ p, when: c.programOpen(p.apply.end) })), ...programs.upcoming.slice(0, 2).map((p) => ({ p, when: c.programUpcoming(p.apply.start) }))];
  return {
    title: desk.title,
    when: desk.when,
    desk: desk.desk ?? c.deskUnknown,
    deskKnown: desk.desk !== null,
    how: desk.how ?? c.howUnknown,
    sources: desk.sources.map((s) => (isUrl(s) ? { text: s.replace(/^https?:\/\/(www\.)?/, ''), href: s } : { text: c.sourceFile(s), href: null })),
    unverified: desk._unverified ?? [],
    programs: list.map(({ p, when }) => ({ name: p.name, department: p.department, when, url: p.url })),
    programNote: list.length > 0 ? null : programs.latest ? c.programLatest(programs.latest.name, programs.latest.apply.start, programs.latest.apply.end) : programs.hasAny ? c.programNone : c.programNoData,
    periods: guide.periods.map((p) => c.period(p.name, p.start, p.end, p.ongoing)),
    mind: guide.topic === 'mind',
  };
}

// ---------- 할 일 ----------
/** 연결 화면 → 화면 id(features/demo/screens의 Destination과 같은 값. consult-card는 상담 화면의 탭) */
export const LINK_SCREEN = { roadmap: 'roadmap', change: 'change', activities: 'activities', consult: 'consult', none: 'consult-card' } as const;

export interface TodoView {
  id: string;
  title: string;
  reason: string;
  to: (typeof LINK_SCREEN)[keyof typeof LINK_SCREEN];
  urgent: boolean;
}

export function consultTodoViews(todos: readonly ConsultTodo[]): TodoView[] {
  return todos.map((t) => ({
    id: `consult-${t.noteId}-${t.decisionId}`,
    title: t.text,
    reason: `${ko.consult.todoFrom} · ${ko.consult.todoDue(t.daysLeft, t.due)}`,
    to: LINK_SCREEN[t.link.kind],
    urgent: t.daysLeft !== null && t.daysLeft <= 7,
  }));
}

// ---------- 교수님 화면 ----------
// ---------- 운영 대시보드 ----------
export interface ConsultUsageDay {
  day: string;
  cards: number;
  shares: number;
  topics: { topic: TopicId; title: string; count: number }[];
}

/** 사용 기록에서 상담 카드 생성·공유 수와 주제별 길찾기 수만 날짜별로 센다(내용은 보지 않는다) */
export function consultUsageByDay(data: ConsultData, events: readonly { name: string; props?: Record<string, string | number | boolean>; day: string }[]): ConsultUsageDay[] {
  const by = new Map<string, ConsultUsageDay>();
  const get = (day: string) => by.get(day) ?? by.set(day, { day, cards: 0, shares: 0, topics: [] }).get(day)!;
  for (const e of events) {
    if (e.name === 'consult_card_create') get(e.day).cards++;
    else if (e.name === 'consult_share_create') get(e.day).shares++;
    else if (e.name === 'consult_topic_view') {
      const topic = e.props?.topic as TopicId | undefined;
      const desk = topic ? data.desks.get(topic) : undefined;
      if (!topic || !desk) continue;
      const d = get(e.day);
      const t = d.topics.find((x) => x.topic === topic);
      if (t) t.count++;
      else d.topics.push({ topic, title: desk.title, count: 1 });
    }
  }
  return [...by.values()].sort((a, b) => a.day.localeCompare(b.day)).map((d) => ({ ...d, topics: d.topics.sort((a, b) => b.count - a.count) }));
}
