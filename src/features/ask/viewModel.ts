// 물어보기 화면 값: 질문 → 답 한 덩이(굵은 한 줄 · 설명 · 출처 · 단추 · 보낼 글).
// 답은 세 곳에서만 온다: 이미 있는 계산(내 상황), 학교 원문의 줄(글자 그대로), 정해 둔 안내 문구. 여기서 숫자나 규정을 만들지 않는다.
import { askDate } from '../../content/askDate';
import { ko } from '../../content/ko';
import { careOf, claimsMissing, findAnswer, findNear, isSchoolTalk, kindOf, maskPersonal, readQuestion, type AskHit, type MineId } from '../../lib/ask';
import { findDates, type DateAnswer } from '../../lib/ask/dates';
import type { Calendar } from '../../lib/calendar';
import type { ConsultDesk, TopicId } from '../../lib/consult';
import type { QaIndex } from '../../lib/qa';
import type { Destination } from '../demo/screens';

const t = ko.ask;

/** 내 상황 답. 값은 홈 · 로드맵 · 졸업요건과 같은 계산(features/summary)에서 온다 */
export interface MineAnswer {
  headline: string;
  lines: string[];
  to: Destination;
  button: string;
}
export type MineAnswers = Record<MineId, MineAnswer>;

/** buildPlanSummary의 값 가운데 물어보기가 쓰는 것 */
export interface MineInput {
  left: { text: string };
  creditLine: string | null;
  when: { text: string; way: string | null };
  answers: readonly { id: string; answer: string; short: string; detail: readonly string[] }[];
}

export function buildMineAnswers(s: MineInput): MineAnswers {
  const of = (id: string) => s.answers.find((a) => a.id === id)!;
  const keep = (xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x);
  return {
    remaining: { headline: s.left.text, lines: keep([s.when.text, s.creditLine]), to: 'requirements', button: t.go.requirements },
    graduation: { headline: s.when.text, lines: keep([s.when.way]), to: 'navigate', button: t.go.navigate },
    'next-term': { headline: of('next').short, lines: keep([of('next').detail.join(' · ')]), to: 'roadmap', button: t.go.roadmap },
    'track-change-later': { headline: of('change').short, lines: [...of('change').detail], to: 'change', button: t.go.change },
    extracurricular: { headline: of('points').short, lines: [...of('points').detail], to: 'activities', button: t.go.activities },
  };
}

/** 질문 → 물어볼 곳 주제. 위에서부터 처음 맞는 것. 모르면 null(아무 창구나 대지 않는다) */
const TOPIC_TAGS: { topic: TopicId; test: RegExp }[] = [
  { topic: 'leave', test: /휴학|복학|자퇴|재입학|군입대|입대/ },
  { topic: 'transfer', test: /전과|전부\(?과|학과를? ?옮/ },
  { topic: 'exchange', test: /교환학생|해외|어학연수|방문학생/ },
  { topic: 'internship', test: /현장실습|인턴|ipp|일학습/i },
  { topic: 'multi', test: /부전공|다전공|복수전공|마이크로|md(?![a-z])|제3트랙|연계전공/i },
  { topic: 'category', test: /이수구분|두 ?트랙.*인정|양쪽.*인정|중복.*인정/ },
  { topic: 'track', test: /트랙/ },
  { topic: 'graduation', test: /졸업|졸전|유예|수료|학위/ },
  { topic: 'extracurricular', test: /비교과|포인트|인재인증/ },
  { topic: 'registration', test: /수강|정정|포기|계절학기|여름학기|겨울학기|학점이월|재수강/ },
  { topic: 'career', test: /취업|진로|자격증|채용/ },
  { topic: 'writing', test: /글쓰기|보고서|논문|자기소개서/ },
  { topic: 'study', test: /공부|학습법|성적|학사경고|평점/ },
  { topic: 'mind', test: /고민|스트레스|힘들|불안|우울|상담/ },
  { topic: 'international', test: /유학생|외국인/ },
  { topic: 'course-plan', test: /과목|전공|교양/ },
];
export const topicForQuery = (q: string): TopicId | null => TOPIC_TAGS.find((x) => x.test.test(q))?.topic ?? null;

export interface SourceView {
  /** 답으로 고른 원문 줄 */
  line: string;
  /** 색인 번호. 서버에 이 번호만 보낸다 */
  index: number;
  /** "학교 홈페이지 학사 안내 › 조기졸업" */
  where: string;
  /** "PDF 42쪽" */
  page: string | null;
  url: string;
  /** "2026-1학기 기준" / "2024학번 이후"처럼 이 원문이 언제 · 누구 것인지 */
  basis: string | null;
  text: string;
}

export interface Student {
  /** 내 정보를 넣지 않았으면 null. 체험 학생의 학번을 대신 쓰지 않는다 */
  admissionYear: number | null;
  /** "금융·데이터분석트랙과 기업ㆍ경제분석트랙" */
  units: string[];
}

export interface AskAnswer {
  /** date: 학사일정의 날짜(D-057) */
  kind: 'mine' | 'source' | 'date' | 'none' | 'off';
  /** 힘들다는 말이 있으면 답보다 먼저 보일 안내 */
  care: string[] | null;
  headline: string;
  lines: string[];
  /** 답의 근거가 어디서 왔는지 한 낱말: 내 기록으로 계산 · 학교 원문 */
  tag: string | null;
  sources: SourceView[];
  /** 찾지 못했을 때 접어 두는 비슷한 원문 */
  near: SourceView[];
  to: { to: Destination; label: string } | null;
  /** 물어볼 곳 한 줄과 보낼 글. 못 찾았을 때는 바로, 원문을 찾았을 때는 "찾던 답이 아니에요"를 누르면 보인다 */
  ask: { line: string; draft: string } | null;
}

/** 학업이수가이드는 한 학기짜리 책자라 날짜가 지난 학기 것이다 */
const TERM_OF: Record<string, string> = { guide: t.termBasis };

function sourceView(ix: QaIndex, h: AskHit, year: number | null): SourceView {
  const src = ix.raw.sources[h.paragraph.s];
  const path = h.paragraph.path.filter((p) => !/^\d+쪽$/.test(p));
  const basis = [TERM_OF[src.id], h.year === 'mine' && year !== null ? t.yearMine(year) : h.year === 'other' ? t.yearOther : null].filter(Boolean).join(' · ');
  return {
    index: h.index,
    line: plainLine(joinLine(h.line, joiner(ix))),
    where: [src.title, ...path].join(' › '),
    page: h.paragraph.page ? t.page(h.paragraph.page) : null,
    url: h.paragraph.url,
    basis: basis || null,
    text: h.paragraph.text,
  };
}

/** PDF에서 갈라진 줄을 잇는다. 갈라진 자리가 낱말 가운데인지는 색인에서 더 자주 나오는 쪽으로 정한다 */
export function joinLine(line: string, joined: (a: string, b: string) => boolean): string {
  return line.split('\n').reduce((a, b) => (a === '' ? b : joined(a.split(/\s/).pop()!, b.split(/\s/)[0]) ? a + b : `${a} ${b}`), '');
}
const corpora = new WeakMap<QaIndex, string>();
function joiner(ix: QaIndex) {
  let all = corpora.get(ix);
  if (all === undefined) corpora.set(ix, (all = ix.raw.paragraphs.map((p) => p.text).join('\n')));
  const count = (s: string) => all.split(s).length - 1;
  return (a: string, b: string) => {
    const x = a.slice(-4);
    const y = b.slice(0, 4);
    return count(x + y) > count(`${x} ${y}`);
  };
}

/** 화면에 굵게 보일 줄: 글머리 기호와 표의 세로줄만 다듬고 글자는 그대로 둔다 */
export function plainLine(line: string): string {
  return line
    .replace(/^\s*[‣※▪•○●◦■□◆▶*\-–]\s*/, '')
    // 항목 번호가 붙어 버린 줄("1통산 5회의"). 학년 · 학기처럼 뜻이 있는 숫자는 둔다
    .replace(/^\d(?=(?:통산|학사경고|재입학|각서)[가-힣 ])/, '')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .replace(/\s*\|\s*/g, ' · ')
    .trim();
}

/** 보낼 글: 학번 · 전공 · 질문. 이름은 넣지 않는다. 질문에 적힌 전화 · 학번 모양은 가린다 */
export const draftOf = (question: string, s: Student): string => t.draft(s.admissionYear, s.units, maskPersonal(question.trim()).replace(/\s+/g, ' '));

function helpOf(question: string, s: Student, desks: ReadonlyMap<TopicId, ConsultDesk>): AskAnswer['ask'] {
  const topic = topicForQuery(question);
  const desk = topic ? (desks.get(topic)?.desk ?? null) : null;
  return { line: desk ? t.askDesk(desk) : t.askUnknown, draft: draftOf(question, s) };
}

/** 학사일정의 날짜 답. 자격과 방법은 함께 찾은 규정 원문으로 이어 보인다 */
function dateAnswer(base: AskAnswer, d: DateAnswer, url: string, today: string, rules: SourceView[], ask: AskAnswer['ask']): AskAnswer {
  const period = (e: { start: string; end: string }) => askDate.period(e.start, e.end);
  const one = (e: { name: string; start: string; end: string }) => askDate.headline(e.name, period(e));
  const shown = [d.next, ...d.also].filter((e) => e !== null);
  return {
    ...base,
    kind: 'date',
    headline: d.next ? one(d.next) : askDate.none(d.last!.name),
    lines: [...(d.next && d.next.start <= today ? [askDate.ongoing] : []), ...d.also.map(one), ...(!d.next && d.last ? [askDate.last(period(d.last))] : []), askDate.check],
    tag: askDate.tag,
    sources: [{ index: -1, line: '', where: askDate.where, page: null, url, basis: null, text: (shown.length > 0 ? shown : [d.last!]).map(one).join('\n') }, ...rules],
    ask,
  };
}

export function buildAnswer(ix: QaIndex, question: string, student: Student, mine: MineAnswers | null, desks: ReadonlyMap<TopicId, ConsultDesk>, /** 학사일정과 오늘. 없으면 날짜로 답하지 않는다 */ when?: { cal: Calendar; today: string }): AskAnswer {
  const hard = careOf(question);
  const care = hard ? [...(hard === 'crisis' ? [t.crisis] : []), t.care] : null;
  const base: AskAnswer = { kind: 'off', care, headline: t.off, lines: [], tag: null, sources: [], near: [], to: null, ask: null };
  const kind = kindOf(question);
  if (kind.kind === 'mine' && !mine) return { ...base, kind: 'mine', headline: t.mineNeeded, to: { to: 'input', label: ko.landing.mine } };
  if (kind.kind === 'mine') {
    const m = mine![kind.id];
    return { ...base, kind: 'mine', headline: m.headline, lines: m.lines, tag: t.tagMine, to: { to: m.to, label: m.button } };
  }
  if (kind.kind === 'off') return base;
  // 질문에 학번을 적었으면 그 학번으로 고르고, 화면에도 그 학번을 적는다
  const year = readQuestion(ix, question).year ?? student.admissionYear;
  // 편입생이라고 적었으면 계산이 없다는 것을 먼저 말한다
  const transfer = /편입/.test(question) ? [t.transfer] : [];
  const found = findAnswer(ix, question, student.admissionYear);
  const dates = when?.cal.source ? findDates(when.cal, question, when.today) : null;
  if (dates) return dateAnswer(base, dates, when!.cal.source!, when!.today, found.found ? found.hits.slice(0, 2).map((h) => sourceView(ix, h, year)) : [], helpOf(question, student, desks));
  if (found.found) {
    const top = found.hits[0];
    const sources = found.hits.map((h) => sourceView(ix, h, year));
    const claims = claimsMissing(question, `${top.paragraph.path.join(' ')}\n${top.paragraph.text}`);
    const lines = [...transfer, ...claims.map((c) => t.claim(c)), ...(found.left ? [t.left(found.left)] : [])];
    return { ...base, kind: 'source', headline: sources[0].line, lines, tag: t.tagSource, sources, ask: helpOf(question, student, desks) };
  }
  if (hard) return { ...base, kind: 'none', headline: t.careTitle };
  if (!isSchoolTalk(question)) return base;
  return {
    ...base,
    kind: 'none',
    headline: t.none,
    lines: transfer,
    ask: helpOf(question, student, desks),
    // 답이라고 하지 않고 접어서 둔다
    near: findNear(ix, question, student.admissionYear).map((h) => sourceView(ix, h, year)),
  };
}

/** 서버가 돌려준 값(줄인 글과 근거 문단 번호)이 쓸 만한지. 아니면 원문을 그대로 둔다 */
export function withSummary(a: AskAnswer, body: unknown): AskAnswer {
  // 문단에 답이 없다고 했으면 답이라고 하지 않는다
  if (a.kind === 'source' && (body as { reason?: unknown } | null)?.reason === 'noanswer') return { ...a, kind: 'none', headline: t.none, lines: [], tag: null, sources: [], near: a.sources };
  const b = body as { ok?: unknown; lines?: unknown; cites?: unknown } | null;
  if (a.kind !== 'source' || !b || b.ok !== true || !Array.isArray(b.lines) || !Array.isArray(b.cites)) return a;
  const lines = b.lines.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  const cited = a.sources.filter((s) => (b.cites as unknown[]).includes(s.index));
  if (lines.length === 0 || cited.length === 0) return a;
  // 질문의 숫자가 원문에 없다는 말 · 못 찾은 쪽은 그대로 남긴다. 근거로 든 문단을 앞에
  return { ...a, headline: lines[0], lines: [...lines.slice(1), ...a.lines], tag: t.tagAi, sources: [...cited, ...a.sources.filter((s) => !cited.includes(s))] };
}
