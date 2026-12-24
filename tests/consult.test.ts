// 상담 연결(H-1): 상담 데이터, 길찾기, 위험 신호 → 질문·주제, 공유 범위·만료·취소, 할 일 마감 제안, 교수님 화면, 로그인 서비스 저장소.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDesks, buildPrograms, parsePeriod } from '../scripts/consult-import.mjs';
import { loadCalendar } from '../src/lib/calendar';
import { checkChange } from '../src/lib/change';
import {
  SHARE_MAX_DECODED,
  SHARE_MAX_FRAGMENT,
  SHARE_SCOPES,
  SIGNAL_SCOPE,
  SIGNAL_TOPIC,
  TOPIC_IDS,
  buildCard,
  collectSignals,
  consultTodos,
  daysBetween,
  decodeShare,
  encodeShare,
  guessLink,
  guideFor,
  inboxRow,
  lastConsult,
  loadConsultData,
  makeSnapshot,
  pack,
  periodsFor,
  programsFor,
  proposableCourses,
  proposalToNote,
  shareStatus,
  suggestDue,
  unpack,
  unverifiedFor,
  type ConsultCard,
  type ConsultNote,
  type RiskKind,
  type RiskSignal,
} from '../src/lib/consult';
import { assess } from '../src/lib/engine';
import { checkRoadmap, draftPlan, type Roadmap } from '../src/lib/roadmap';
import { buildCardViewModel, buildFinderViewModel, consultTodoViews, consultUsageByDay, defaultQuestions, plainNotes, questionText, signalQuestion, signalText, signalViews } from '../src/features/consult/viewModel';
import { assertNoIdentity, ConsultDbError, createShare, readShare, WRITE_LIMIT_CODE, type ConsultDb } from '../src/features/consult/remote';
import { cur, kim, lee } from './fixtures';

const data = loadConsultData();
const cal = loadCalendar();
const TODAY = '2026-11-27';
const creditsOf = (c: string) => cur.catalog.get(c)?.credits ?? 3;

function roadmapOf(s: typeof kim): Roadmap {
  return { id: 'r', title: '내 로드맵', program: s.program, slots: s.slots, additions: s.additions, terms: draftPlan(s, cur).terms, afterGraduation: [], representative: true, visibility: 'private', origin: { type: 'self' } };
}

/** 김상상이 트랙 바꾸면? 화면에서 제2트랙을 빅데이터트랙으로 바꿔 본 뒤 만든 상담 카드(시연 시나리오) */
function kimCard(): ConsultCard {
  const a = assess(kim);
  const rm = roadmapOf(kim);
  const rc = checkRoadmap(kim, rm, cur);
  const change = checkChange(kim, { type: 'slot', role: 'secondary', unit: 'track-bigdata' }, cur);
  const signals = collectSignals({ completedTerms: kim.completedTerms, assessment: a, roadmap: rc, change, creditsOf });
  return buildCard({ student: kim, assessment: a, cur, roadmap: rm, roadmapCheck: rc, signals });
}

/** 종류마다 하나씩 만든 신호(질문·주제 연결표 검사용) */
const SAMPLE: Record<RiskKind, RiskSignal> = {
  'converted-to-free': { kind: 'converted-to-free', credits: 9, count: 3 },
  'change-converted': { kind: 'change-converted', toUnit: '빅데이터트랙', credits: 9 },
  'change-later': { kind: 'change-later', toUnit: '빅데이터트랙', extraTerms: 1, label: '5학년 1학기' },
  'liberal-areas': { kind: 'liberal-areas', done: 2, min: 4 },
  'liberal-required': { kind: 'liberal-required', groups: ['AI와 SW 기초'] },
  'heavy-term': { kind: 'heavy-term', term: 6, credits: 21, cap: 18, onTime: true },
  delayed: { kind: 'delayed', label: '5학년 1학기', delayedTerms: 1 },
  'not-recently-offered': { kind: 'not-recently-offered', term: 6, code: 'T023007', lastTerm: '2024-2' },
  'not-offered': { kind: 'not-offered', term: 6, code: 'T023007', semester: 2 },
  prerequisite: { kind: 'prerequisite', term: 6, code: 'T023007', requires: 'T020039' },
  'extracurricular-tight': { kind: 'extracurricular-tight', remaining: 280, termsLeft: 3, perTermCap: 100 },
  'gpa-low': { kind: 'gpa-low', value: 1.9, min: 2 },
  'change-pending': { kind: 'change-pending', toUnit: '융합보안학과', credits: 18 },
  'change-last-chance': { kind: 'change-last-chance', toUnit: '융합보안학과', term: 7 },
};

describe('상담 자료(scripts/consult-import.mts → src/data/consult)', () => {
  const csv = readFileSync('data-sources/school/상담/상담_프로그램_2025-2026.csv', 'utf8');
  it('원자료 154줄을 다시 분류하고, 상담이 아닌 줄(ROTC 행사·예방 교육·조사)은 뺀다', () => {
    const r = buildPrograms(csv);
    expect(r.programs.length + r.excluded.length).toBe(154);
    expect(r.excluded.some((x) => /ROTC/.test(x.name))).toBe(true);
    expect(r.programs.some((p) => /ROTC|폭력예방|실태조사|Lunch with/i.test(p.name))).toBe(false);
    // 원자료에서 "마음·심리"로 잘못 들어간 표현능력 상담은 글쓰기·발표로
    expect(r.programs.filter((p) => /표현능력 상담/.test(p.name)).every((p) => p.topic === 'writing')).toBe(true);
    // 저장소 데이터는 이 도구로 만든 것과 같다(손으로 고치지 않음)
    expect(data.programs.map((p) => p.id)).toEqual(r.programs.map((p) => p.id));
  });
  it('신청 기간 읽기', () => {
    expect(parsePeriod('2025.03.09(Sun) ~ 2025.06.16(Mon)')).toEqual({ start: '2025-03-09', end: '2025-06-16' });
  });
  it('주제 17개 모두 창구 데이터가 있고, 확인하지 못한 창구는 비워 둔다', () => {
    expect(data.desks.size).toBe(TOPIC_IDS.length);
    expect(TOPIC_IDS).toHaveLength(17);
    const desks = buildDesks(readFileSync('data-sources/school/상담/상담_창구_대조_2026-11-27.csv', 'utf8'));
    expect(desks.map((d) => d.topic)).toEqual([...TOPIC_IDS]);
    expect(data.desks.get('track')!.desk).toBeNull();
    expect(data.desks.get('track')!._unverified?.length).toBeGreaterThan(0);
    expect(data.desks.get('multi')!.desk).toContain('학사운영팀');
  });
  it('사람 이름·연락처를 담지 않는다(전화번호·전자우편 모양이 없다)', () => {
    const text = readFileSync('src/data/consult/desks.json', 'utf8') + readFileSync('src/data/consult/programs.json', 'utf8');
    expect(text).not.toMatch(/\d{2,4}-\d{3,4}-\d{4}/);
    expect(text).not.toMatch(/[\w.-]+@[\w-]+\.[\w.]+/);
    expect(data.programs.every((p) => p.url.startsWith('https://hsportal.hansung.ac.kr/'))).toBe(true);
  });
});

describe('상담 길찾기', () => {
  it('트랙 선택·변경: 가장 가까운 트랙변경 신청 기간(2027.1.18~1.22)', () => {
    const p = periodsFor(cal, 'track', TODAY);
    expect(p[0]).toMatchObject({ start: '2027-01-18', end: '2027-01-22', name: '트랙변경 신청', ongoing: false });
  });
  it('졸업: 지금 신청 기간인 학위취득 유예신청도 찾는다', () => {
    expect(periodsFor(cal, 'graduation', '2026-12-01')[0]).toMatchObject({ name: '졸업예정자 학사학위취득 유예신청', ongoing: true });
  });
  it('전공 설계: 오늘 신청할 수 있는 상담(전공설계지도 AA)', () => {
    const f = programsFor(data, 'design', TODAY);
    expect(f.open.map((p) => p.name)).toContain('2026학년도 2학기 전공설계지도(AA) 상담');
    expect(f.latest).toBeNull();
  });
  it('열린 상담이 없으면 가장 최근 운영 기록과 "다음 학기 공지 확인"', () => {
    const g = guideFor(data, cal, 'mind', TODAY);
    expect(g.programs.open).toHaveLength(0);
    expect(g.programs.latest?.name).toBe('2026-2학기 집단상담 프로그램');
    const vm = buildFinderViewModel(data, g);
    expect(vm.programNote).toContain('최근 운영: 2026-2학기 집단상담 프로그램(2026.10.12~10.25 신청)');
    expect(vm.mind).toBe(true);
  });
  it('창구를 확인하지 못한 주제는 그렇다고 보인다', () => {
    const vm = buildFinderViewModel(data, guideFor(data, cal, 'track', TODAY));
    expect(vm.deskKnown).toBe(false);
    expect(vm.periods[0]).toBe('트랙변경 신청 2027.1.18~1.22');
    expect(vm.sources[0].href).toBe('https://www.hansung.ac.kr/hansung/6213/subview.do');
  });
});

describe('위험 신호 → 질문·물어볼 곳', () => {
  it('모든 신호 종류에 물어볼 곳(주제)과 공유 범위, 미리 정한 질문이 있다', () => {
    for (const kind of Object.keys(SAMPLE) as RiskKind[]) {
      expect(TOPIC_IDS).toContain(SIGNAL_TOPIC[kind]);
      expect(SHARE_SCOPES).toContain(SIGNAL_SCOPE[kind]);
      expect(signalText(cur, SAMPLE[kind]).length).toBeGreaterThan(5);
      expect(signalQuestion(cur, SAMPLE[kind])).toMatch(/\?$/);
    }
  });
  it('문장 예: 트랙 바꾸면 일반선택, 선택필수교양, 한 학기 학점', () => {
    expect(signalText(cur, SAMPLE['change-converted'])).toBe('빅데이터트랙으로 바꾸면 9학점이 일반선택으로 넘어가요');
    expect(signalText(cur, SAMPLE['liberal-areas'])).toBe('선택필수교양 4개 영역 중 2개만 채웠어요');
    expect(signalText(cur, SAMPLE['heavy-term'])).toBe('8학기 졸업에 3학년 2학기 21학점 필요(한도 18)');
  });
  it('칩: 창구가 확인된 주제는 "이건 ○○에 물어보세요"', () => {
    const [v] = signalViews(cur, data, [SAMPLE['extracurricular-tight']]);
    expect(v.topic).toBe('extracurricular');
    expect(v.chip).toBe('이건 학생성공센터에 물어보세요');
    const [t] = signalViews(cur, data, [SAMPLE['change-converted']]);
    expect(t.chip).toBe('트랙 선택·변경, 누구에게 물어볼지 보기');
  });
  it('김상상: 제2트랙을 빅데이터트랙으로 바꿔 보면 15학점이 일반선택으로 넘어간다', () => {
    const card = kimCard();
    expect(card.signals[0]).toEqual({ kind: 'change-converted', toUnit: '빅데이터트랙', credits: 15 });
    expect(card.student).toMatchObject({ admissionYear: 2024, affiliation: '사회과학부', completedTerms: 5 });
    expect(card.credits.remaining).toBe(45);
  });
  it('이새로이(1학년): 교양필수·선택필수교양 신호', () => {
    const signals = collectSignals({ completedTerms: lee.completedTerms, assessment: assess(lee), creditsOf });
    expect(signals.map((s) => s.kind)).toEqual(['liberal-required', 'liberal-areas']);
    expect(signals[1]).toEqual({ kind: 'liberal-areas', done: 1, min: 4 });
  });
  it('질문 3개: 신호 질문으로 채우고 모자라면 일반 질문', () => {
    const qs = defaultQuestions([SAMPLE['change-converted']]);
    expect(qs).toHaveLength(3);
    expect(qs[0]).toBe(0);
    expect(questionText(cur, qs[0], [SAMPLE['change-converted']])).toBe('빅데이터트랙으로 바꾸면 넘어가는 9학점을 줄일 방법이 있을까요?');
    expect(typeof qs[1]).toBe('string');
  });
  it('학교 확인이 필요한 항목: 학생의 조합 단위에 붙은 가정만', () => {
    const notes = unverifiedFor(kim);
    expect(notes.some((n) => n.includes('2023'))).toBe(true);
    expect(notes.length).toBe(new Set(notes).size);
    // 화면에는 파일 이름이나 과목코드를 내보이지 않는다(AN-5)
    const plain = plainNotes(notes);
    expect(plain).toContain('2023학번부터 적용된다고 보고 계산했다.');
    for (const n of plain) expect(n).not.toMatch(/docs\/|data-sources\/|[A-Z]\d{6}/);
  });
});

describe('공유 범위·만료·취소', () => {
  const NOW = Date.UTC(2026, 10, 27, 3, 0, 0);
  const DAY = 86_400_000;
  it('학점 현황만 고르면 로드맵·비교과·질문과 그 신호는 담기지 않는다', async () => {
    const card = kimCard();
    const roadmapSignal: RiskSignal = { kind: 'heavy-term', term: 6, credits: 21, cap: 18, onTime: true };
    const snap = makeSnapshot({ ...card, signals: [...card.signals, roadmapSignal] }, { id: 'share001', now: NOW, days: 7, scopes: ['credits'], questions: [0, '물어볼 것'] });
    expect(snap.scopes).toEqual(['credits']);
    expect(snap.roadmap).toBeUndefined();
    expect(snap.extracurricular).toBeUndefined();
    expect(snap.questions).toBeUndefined();
    expect(snap.signals.map((s) => s.kind)).toEqual(['change-converted']);
    // 주소에 담긴 문자열을 풀어도 같다(교수님 화면이 읽을 수 있는 것은 이것뿐)
    const back = await decodeShare(await encodeShare(snap));
    expect(back.ok && back.snapshot).toEqual(snap);
    const vm = buildCardViewModel(cur, data, snap);
    expect(vm.roadmap).toBeNull();
    expect(vm.extracurricular).toBeNull();
    expect(vm.hidden).toEqual(['로드맵', '비교과', '질문']);
  });
  it('이름과 학번 전체는 어떤 범위에도 담기지 않는다', async () => {
    const snap = makeSnapshot(kimCard(), { id: 'share002', now: NOW, days: 30, scopes: SHARE_SCOPES, questions: [0] });
    const json = JSON.stringify(snap) + JSON.stringify(pack(snap));
    expect(json).not.toContain(kim.name);
    expect(json).not.toContain('kim-sangsang');
    expect(() => assertNoIdentity(snap)).not.toThrow();
    expect(() => assertNoIdentity({ ...snap, name: kim.name })).toThrow();
  });
  it('압축(deflate)·비압축 모두 되돌릴 수 있고, QR에 담을 만큼 짧다', async () => {
    const snap = makeSnapshot(kimCard(), { id: 'share003', now: NOW, days: 7, scopes: SHARE_SCOPES, questions: [0, 1, '3학년 2학기에 21학점을 들어도 괜찮을까요?'] });
    const z = await encodeShare(snap);
    const plain = await encodeShare(snap, { compress: false });
    expect(z.startsWith('c1.')).toBe(true);
    expect(plain.startsWith('c0.')).toBe(true);
    expect(z.length).toBeLessThan(700);
    for (const f of [z, plain]) {
      const r = await decodeShare(`#${f}`);
      expect(r.ok && r.snapshot).toEqual(snap);
    }
  });
  it('고르지 않은 범위의 값을 끼워 넣은 링크는 받지 않는다', async () => {
    const snap = makeSnapshot(kimCard(), { id: 'share004', now: NOW, days: 7, scopes: ['questions'], questions: ['질문'] });
    const tampered = pack(snap);
    tampered[8] = [520, 800, 280, 100]; // 비교과 칸
    expect(() => unpack(tampered)).toThrow();
    expect((await decodeShare('c0.bm90LWpzb24')).ok).toBe(false);
    expect((await decodeShare('')).ok).toBe(false);
  });
  it('너무 긴 링크와 풀면 지나치게 커지는 링크(압축 폭탄)는 풀지 않는다', async () => {
    // 정상 요약판은 압축 700자 안쪽이라 상한과 거리가 멀다
    const snap = makeSnapshot(kimCard(), { id: 'share006', now: NOW, days: 7, scopes: SHARE_SCOPES, questions: [0, 1, '3학년 2학기에 21학점을 들어도 괜찮을까요?'] });
    const plain = await encodeShare(snap, { compress: false });
    expect(plain.length).toBeLessThan(SHARE_MAX_FRAGMENT / 4);
    // 링크 길이 상한을 넘으면 풀지 않는다
    expect((await decodeShare('c0.' + 'A'.repeat(SHARE_MAX_FRAGMENT))).ok).toBe(false);
    // 0이 10MB인 내용을 deflate로 줄이면 링크는 상한 안쪽이지만, 풀면 상한(64KB)을 크게 넘는다
    const zeros = new Uint8Array(10 * 1024 * 1024);
    const cs = new CompressionStream('deflate-raw');
    const out = new Response(cs.readable).arrayBuffer();
    const w = cs.writable.getWriter();
    await w.write(zeros);
    await w.close();
    const packed = new Uint8Array(await out);
    let bin = '';
    for (const b of packed) bin += String.fromCharCode(b);
    const bomb = 'c1.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(bomb.length).toBeLessThanOrEqual(SHARE_MAX_FRAGMENT);
    expect((await decodeShare(bomb)).ok).toBe(false);
    expect(SHARE_MAX_DECODED).toBeLessThan(zeros.length / 100);
  });
  it('질문 순번은 공유에 담긴 신호의 새 순번으로 바뀐다(빠진 신호의 질문은 뺀다)', () => {
    const card = { ...kimCard(), signals: [SAMPLE['heavy-term'], SAMPLE['change-converted']] };
    const snap = makeSnapshot(card, { id: 'share005', now: NOW, days: 7, scopes: ['credits', 'questions'], questions: [0, 1, '직접 쓴 질문'] });
    expect(snap.signals).toEqual([SAMPLE['change-converted']]);
    expect(snap.questions).toEqual([0, '직접 쓴 질문']);
  });
  it('기간(1·7·30일)이 지나면 만료, 학생이 끄면 취소', () => {
    for (const days of [1, 7, 30] as const) {
      const snap = makeSnapshot(kimCard(), { id: 'share006', now: NOW, days, scopes: ['credits'], questions: [] });
      expect(shareStatus(snap, NOW + days * DAY - 1000)).toBe('ok');
      expect(shareStatus(snap, NOW + days * DAY)).toBe('expired');
      expect(shareStatus(snap, NOW, new Set(['share006']))).toBe('revoked');
    }
  });
});

describe('상담 기록 → 할 일, 마감 제안', () => {
  it('마감일 제안: 로드맵은 수강신청, 트랙 변경은 트랙변경 신청 마지막 날', () => {
    expect(suggestDue(cal, { kind: 'roadmap', term: 6 }, TODAY)).toEqual({ date: '2027-02-16', event: '4학년 수강신청', start: '2027-02-16' });
    expect(suggestDue(cal, { kind: 'change' }, TODAY)).toEqual({ date: '2027-01-22', event: '트랙변경 신청', start: '2027-01-18' });
    expect(suggestDue(cal, { kind: 'consult', topic: 'leave' }, TODAY)?.date).toBe('2027-02-26');
    expect(suggestDue(cal, { kind: 'activities' }, TODAY)).toBeNull();
    expect(suggestDue(cal, { kind: 'none' }, TODAY)).toBeNull();
  });
  it('정한 것의 글로 연결 화면을 짐작한다', () => {
    expect(guessLink('제2트랙 변경 신청하기').kind).toBe('change');
    expect(guessLink('비교과 포인트 120점 채우기').kind).toBe('activities');
    expect(guessLink('계량경제학을 3학년 2학기에 듣기').kind).toBe('roadmap');
    expect(guessLink('다음 달에 다시 만나기').kind).toBe('none');
  });
  const notes: ConsultNote[] = [
    {
      id: 'n1',
      date: '2026-11-20',
      place: '지도교수',
      topic: 'course-plan',
      fromAdvisor: false,
      decisions: [
        { id: 'd1', text: '트랙 변경 신청', done: false, todo: { due: '2027-01-22', link: { kind: 'change' } } },
        { id: 'd2', text: '비교과 알아보기', done: true, todo: { due: '2026-12-01', link: { kind: 'activities' } } },
        { id: 'd3', text: '계량경제학 넣기', done: false, todo: { due: '2026-12-01', link: { kind: 'roadmap', term: 6, code: 'R01F001' } } },
        { id: 'd4', text: '할 일로 만들지 않은 것', done: false },
      ],
    },
    { id: 'n0', date: '2026-10-01', place: '학생생활상담센터', topic: 'mind', fromAdvisor: false, decisions: [{ id: 'e1', text: '집단상담 신청', done: true }] },
  ];
  it('할 일: 하지 않은 것만 마감이 가까운 순', () => {
    const t = consultTodos(notes, TODAY);
    expect(t.map((x) => x.decisionId)).toEqual(['d3', 'd1']);
    expect(t[0].daysLeft).toBe(4);
    const v = consultTodoViews(t);
    expect(v[0]).toMatchObject({ title: '계량경제학 넣기', to: 'roadmap', urgent: true, reason: '상담에서 정한 것 · 마감까지 4일(12월 1일)' });
    expect(v[1].to).toBe('change');
  });
  it('다음 상담 카드 맨 위: 가장 최근 상담과 진행 상태', () => {
    expect(lastConsult(notes)).toMatchObject({ note: { id: 'n1' }, done: 1, total: 4 });
    expect(lastConsult([])).toBeNull();
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('교수님 화면: 공유받은 것만', () => {
  const NOW = Date.UTC(2026, 10, 27);
  it('학점 현황을 공유하지 않으면 과목 제안 후보도 없다', () => {
    const card = kimCard();
    const noCredits = makeSnapshot(card, { id: 'share010', now: NOW, days: 7, scopes: ['roadmap', 'questions'], questions: [0] });
    expect(proposableCourses(noCredits)).toEqual([]);
    expect(noCredits.credits).toBeUndefined();
    const withCredits = makeSnapshot(card, { id: 'share011', now: NOW, days: 7, scopes: ['credits'], questions: [] });
    expect(proposableCourses(withCredits).map((c) => c.code)).toEqual(card.credits.slots.flatMap((s) => s.missingRequired).filter((c, i, a) => a.indexOf(c) === i));
  });
  it('목록 한 줄: 받은 날, 만료일, 위험 신호 수, 상태', () => {
    const snap = makeSnapshot(kimCard(), { id: 'share012', now: NOW, days: 1, scopes: ['credits'], questions: [] });
    expect(inboxRow(snap, NOW, NOW)).toMatchObject({ status: 'ok', signalCount: 1, scopes: ['credits'] });
    expect(inboxRow(snap, NOW, NOW + 86_400_000).status).toBe('expired');
    expect(inboxRow(snap, NOW, NOW, new Set(['share012'])).status).toBe('revoked');
  });
  it('받아들인 제안은 지도교수 상담 기록이 된다', () => {
    const note = proposalToNote({ shareId: 'share012', date: TODAY, place: '지도교수', decisions: [{ id: 'p1', text: '계량경제학을 3학년 2학기에 듣기', link: { kind: 'roadmap', term: 6, code: 'R01F001' } }], marks: [{ term: 6, code: 'R01F001' }] }, 'n9');
    expect(note).toMatchObject({ id: 'n9', fromAdvisor: true, place: '지도교수' });
    expect(note.decisions[0].todo?.link).toEqual({ kind: 'roadmap', term: 6, code: 'R01F001' });
  });
});

describe('운영 대시보드: 수만 센다', () => {
  it('날짜별 상담 카드·공유 수와 주제별 길찾기 수', () => {
    const days = consultUsageByDay(data, [
      { name: 'consult_card_create', day: '2026-11-27' },
      { name: 'consult_share_create', day: '2026-11-27' },
      { name: 'consult_topic_view', props: { topic: 'mind' }, day: '2026-11-27' },
      { name: 'consult_topic_view', props: { topic: 'mind' }, day: '2026-11-27' },
      { name: 'consult_topic_view', props: { topic: 'track' }, day: '2026-11-26' },
      { name: 'roadmap_edit', day: '2026-11-26' },
    ]);
    expect(days).toEqual([
      { day: '2026-11-26', cards: 0, shares: 0, topics: [{ topic: 'track', title: '트랙 선택·변경', count: 1 }] },
      { day: '2026-11-27', cards: 1, shares: 1, topics: [{ topic: 'mind', title: '마음·심리', count: 2 }] },
    ]);
  });
});

describe('로그인 서비스용 저장소(가짜 클라이언트)', () => {
  function fakeDb(rows: unknown[] = []) {
    const calls: { table?: string; fn?: string; row?: Record<string, unknown> }[] = [];
    const ok = <T,>(data: T) => Promise.resolve({ data, error: null });
    const db: ConsultDb = {
      rpc: (fn, args) => {
        calls.push({ fn, row: args });
        return ok(rows);
      },
      from: (table) => ({
        insert: (row) => {
          calls.push({ table, row });
          return { select: () => ({ single: () => ok({ id: 'u1', token: 't1' }) }) };
        },
        update: (row) => ({ eq: () => (calls.push({ table, row }), ok(null)) }),
        select: () => ({ order: () => ok([]) }),
      }),
    };
    return { db, calls };
  }
  it('공유 만들기: 요약판에서 화면의 임시 id를 빼고, 만료일을 함께 보낸다', async () => {
    const { db, calls } = fakeDb();
    const snap = makeSnapshot(kimCard(), { id: 'share020', now: Date.UTC(2026, 10, 27), days: 7, scopes: ['credits'], questions: [] });
    expect(await createShare(db, snap)).toEqual({ id: 'u1', token: 't1' });
    expect(calls[0].table).toBe('consult_shares');
    expect(calls[0].row?.expires_at).toBe('2026-12-04T00:00:00.000Z');
    expect(JSON.stringify(calls[0].row)).not.toContain('share020');
  });
  it('만료·취소된 토큰은 null', async () => {
    const { db } = fakeDb([]);
    expect(await readShare(db, 'nope')).toBeNull();
  });
  it('도배 제한(PT429)에 걸리면 "잠시 후 다시 해 주세요"만, 다른 오류는 그대로', async () => {
    const failing = (error: { message: string; code?: string }): ConsultDb => ({
      rpc: () => Promise.resolve({ data: null, error }),
      from: () => ({
        insert: () => ({ select: () => ({ single: () => Promise.resolve({ data: null, error }) }) }),
        update: () => ({ eq: () => Promise.resolve({ data: null, error }) }),
        select: () => ({ order: () => Promise.resolve({ data: null, error }) }),
      }),
    });
    const snap = makeSnapshot(kimCard(), { id: 'share021', now: Date.UTC(2026, 10, 27), days: 7, scopes: ['credits'], questions: [] });
    const limited = failing({ message: 'write limit', code: WRITE_LIMIT_CODE });
    await expect(createShare(limited, snap)).rejects.toThrow(new ConsultDbError('잠시 후 다시 해 주세요'));
    await expect(readShare(failing({ message: '연결이 끊겼어요', code: '08006' }), 't')).rejects.toThrow('연결이 끊겼어요');
  });
});
