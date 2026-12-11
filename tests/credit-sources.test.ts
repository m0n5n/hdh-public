// 학점 출처(K-MOOC, 외부사이버, 타대학 학점교류, 상상더학기, 내가그린학기) 계산.
// 규칙은 src/data/rules/credit-sources.json(학사안내 6223·6239·6240·6241·6243, 학업이수가이드 PDF 45~55쪽). 기대값은 원문 숫자로 손으로 셌다.
import { describe, expect, it } from 'vitest';
import { buildFillViewModel, sourceCards, sourceChips, sourceProblemText } from '../src/features/creditSources/viewModel';
import { buildOutlookViewModel } from '../src/features/change/viewModel';
import { plannedRequest } from '../src/lib/change';
import { buildRoadmapViewModel } from '../src/features/roadmap/viewModel';
import { creditFillPlan, graduationOutlook, type GraduationOutlook } from '../src/lib/change';
import { creditSources, CreditSourcesSchema, imagineOfferings, sourceOfCode } from '../src/lib/curriculum/credit-sources';
import { selectBundle } from '../src/lib/curriculum/load';
import { StudentSchema, type CustomRecord, type Student } from '../src/lib/curriculum/schema';
import { evaluate, exchangeEligibility, imagineEligibility, kmoocCreditsFor, kmoocEligibility, kmoocLimits } from '../src/lib/engine';
import {
  checkRoadmap,
  diplomaPreview,
  draftPlan,
  exchangeEligibilityFor,
  imagineEligibilityFor,
  inProgressOf,
  newExchangeItem,
  newKmoocItem,
  plannedPracticumCredits,
  withInProgress,
  withMySemester,
  type InProgressCourse,
  type PlanItem,
  type PlanProblem,
  type Roadmap,
} from '../src/lib/roadmap';
import rawCreditSources from '../src/data/rules/credit-sources.json';
import rawQa from '../src/data/qa/qa-index.json';
import { buildQaIndex, searchQa, type QaIndexRaw } from '../src/lib/qa';
import { cur, kim, roadmapFor, withStudent, song } from './fixtures';

const report = (s: Student) => evaluate(cur, selectBundle(cur, s), s);
const custom = (patch: Partial<CustomRecord> & Pick<CustomRecord, 'id' | 'source' | 'recognition' | 'credits' | 'grade'>): CustomRecord => ({ term: '2025-2', name: '직접 입력 과목', majorApproved: false, slot: 'primary', ...patch });
const problemsOf = (s: Student, r: Roadmap, kind: PlanProblem['kind']) => checkRoadmap(s, r, cur).problems.filter((p) => p.kind === kind);
const kmooc = (r: Roadmap, term: number, credits: number, extra: { inHouse?: boolean } = {}) => newKmoocItem(r, term, { name: `K-MOOC ${term}-${credits}`, credits, ...extra });
const add = (r: Roadmap, term: number, ...items: PlanItem[]): Roadmap =>
  r.terms.some((t) => t.term === term) ? { ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, ...items] } : t)) } : { ...r, terms: [...r.terms, { term, items }].sort((a, b) => a.term - b.term) };
/** 김상상 다음 학기(6, 2학기)부터 빈 로드맵 */
const empty = roadmapFor(kim, []);

describe('규칙 데이터', () => {
  it('형식에 맞고 다섯 제도와 원문 주소가 있다', () => {
    const d = CreditSourcesSchema.parse(rawCreditSources);
    expect(d.sources.map((x) => x.id)).toEqual(['kmooc', 'cyber', 'exchange', 'imagine-summer', 'my-semester']);
    for (const x of d.sources) expect(x.url).toMatch(/^https:\/\/www\.hansung\.ac\.kr\/hansung\/62\d\d\/subview\.do$/);
  });
  it('원문끼리 다른 값을 둘 다 적었다(K-MOOC 한도, 외부사이버 운영 여부, 학점교류 자격 학기)', () => {
    const d = creditSources();
    const topics = (id: string) => d.sources.find((x) => x.id === id)!.conflicts.map((c) => c.topic);
    expect(topics('kmooc')).toContain('한도');
    expect(topics('cyber')).toContain('운영 여부');
    expect(topics('exchange')).toContain('자격 학기');
    for (const x of d.sources) for (const c of x.conflicts) expect(c.values.length).toBeGreaterThanOrEqual(2);
  });
  it('담당 부서에 전화번호를 넣지 않았다', () => {
    expect(JSON.stringify(rawCreditSources)).not.toMatch(/(^|[^\d])\d{3}-\d{4}([^\d]|$)|760-/);
  });
  it('교류대학은 6240 표의 31개 학교 이름이다', () => {
    const partners = creditSources().sources.find((x) => x.id === 'exchange')!.partners!;
    expect(partners).toHaveLength(31);
    expect(new Set(partners).size).toBe(31);
  });
});

describe('K-MOOC(6241)', () => {
  it('이수 시간 → 학점: 375분 1학점, 750분 2학점, 1,125분 3학점, 모자라면 0', () => {
    expect(kmoocCreditsFor({ videoMinutes: 374 })).toBe(0);
    expect(kmoocCreditsFor({ videoMinutes: 375 })).toBe(1);
    expect(kmoocCreditsFor({ videoMinutes: 749 })).toBe(1);
    expect(kmoocCreditsFor({ videoMinutes: 750 })).toBe(2);
    expect(kmoocCreditsFor({ videoMinutes: 1125 })).toBe(3);
    expect(kmoocCreditsFor({ videoMinutes: 3000 })).toBe(3);
    expect(kmoocCreditsFor({ studyHours: 30 })).toBe(2);
    expect(kmoocCreditsFor({})).toBe(0);
  });

  it('P/F라 평점에 들어가지 않고, 자율교양과 졸업 학점에 든다(등급을 적어도 평점 제외)', () => {
    const before = report(kim);
    const after = report(withStudent(kim, { customRecords: [custom({ id: 'custom-kmooc-1', source: 'kmooc', recognition: 'liberal', credits: 3, grade: 'A+' })] }));
    expect(after.gpaExact).toBe(before.gpaExact);
    expect(after.total.earned).toBe(before.total.earned + 3);
    expect(after.liberal.earned).toBe(before.liberal.earned + 3);
    expect(after.bySource.kmooc).toMatchObject({ credits: 3, liberal: 3, free: 0, major: 0 });
  });

  it('인정 학점을 모르는 기록(0학점, 심의 전)은 계산에 넣지 않고 심의 전으로 센다', () => {
    const r = report(withStudent(kim, { customRecords: [custom({ id: 'custom-kmooc-ai', source: 'kmooc', recognition: 'liberal', credits: 0, grade: 'P' })] }));
    expect(r.total.earned).toBe(report(kim).total.earned);
    expect(r.bySource.kmooc).toMatchObject({ credits: 0, pending: 1 });
  });

  it('학기 한도 밖: 18학점 꽉 찬 학기에 K-MOOC 3학점을 넣어도 수강 한도를 넘지 않는다', () => {
    const r = roadmapFor(kim, draftPlan(kim, cur).terms);
    const t6 = checkRoadmap(kim, r, cur).terms.find((t) => t.term === 6)!;
    expect(t6.credits).toBe(18);
    const withK = add(r, 6, kmooc(r, 6, 3));
    const after = checkRoadmap(kim, withK, cur).terms.find((t) => t.term === 6)!;
    expect(after).toMatchObject({ credits: 18, creditCap: 18, outsideCapCredits: 3 });
    expect(after.problems.filter((p) => p.kind === 'over-credit-cap')).toEqual([]);
    expect(after.sources.kmooc).toBe(3);
  });

  it('한도(표 값): 학기당 3, 재학 중 3, 본교 개발 강좌를 들으면 재학 중 6. 넘으면 경고만(막지 않음)', () => {
    expect(kmoocLimits()).toMatchObject({ perCourse: 3, perTerm: 3, total: 3, graduatingTerm: 3 });
    expect(kmoocLimits({ anyInHouse: true }).total).toBe(6);
    const twoInTerm = add(empty, 6, kmooc(empty, 6, 3), { ...kmooc(empty, 6, 1), id: 'custom-kmooc-6-9' });
    expect(problemsOf(kim, twoInTerm, 'source-over-limit')).toContainEqual(expect.objectContaining({ source: 'kmooc', scope: 'term', credits: 4, limit: 3 }));
    const twoTerms = add(add(empty, 6, kmooc(empty, 6, 3)), 7, { ...kmooc(empty, 7, 3), id: 'custom-kmooc-7-1' });
    expect(problemsOf(kim, twoTerms, 'source-over-limit')).toContainEqual(expect.objectContaining({ source: 'kmooc', scope: 'total', term: 7, credits: 6, limit: 3 }));
    const inHouse = add(add(empty, 6, kmooc(empty, 6, 3)), 7, { ...kmooc(empty, 7, 3, { inHouse: true }), id: 'custom-kmooc-7-1' });
    expect(problemsOf(kim, inHouse, 'source-over-limit').filter((p) => p.kind === 'source-over-limit' && p.scope === 'total')).toEqual([]);
    // 경고는 막지 않는 문제(ADVISORY)라 로드맵은 그대로 점검을 끝낼 수 있다
    expect(checkRoadmap(kim, twoTerms, cur).problems.every((p) => p.kind !== 'source-ineligible')).toBe(true);
  });

  it('조기취업·창업자를 고르면 과목당 3, 학기당 6, 재학 중 12', () => {
    expect(kmoocLimits({ earlyEmployed: true })).toMatchObject({ perCourse: 3, perTerm: 6, total: 12 });
    const s = withStudent(kim, { earlyEmployed: true });
    const r = add(empty, 6, kmooc(empty, 6, 3), { ...kmooc(empty, 6, 3), id: 'custom-kmooc-6-9' });
    expect(problemsOf(s, r, 'source-over-limit').filter((p) => p.kind === 'source-over-limit' && p.scope === 'term')).toEqual([]);
  });

  it('초과학기(9학기 이상)는 인정 신청 불가', () => {
    expect(kmoocEligibility(8).ok).toBe(true);
    expect(kmoocEligibility(9)).toEqual({ ok: false, reasons: [{ kind: 'overtime', term: 9, from: 9 }] });
    const r = add(empty, 9, kmooc(empty, 9, 3));
    expect(problemsOf(kim, r, 'source-ineligible')).toEqual([expect.objectContaining({ source: 'kmooc', term: 9 })]);
  });

  it('졸업예정학기에는 최대 3학점(조기취업자 학기당 6을 써도 마지막 학기는 3)', () => {
    const s = withStudent(kim, { earlyEmployed: true });
    const r = add(empty, 8, kmooc(empty, 8, 3), { ...kmooc(empty, 8, 3), id: 'custom-kmooc-8-9' });
    expect(problemsOf(s, r, 'source-over-limit')).toContainEqual(expect.objectContaining({ source: 'kmooc', scope: 'graduating', term: 8, credits: 6, limit: 3 }));
  });
});

describe('외부사이버(6243)', () => {
  it('catalog에 U121·U122 과목이 한 번씩만 있다(성적표로 넣은 과목과 합침)', () => {
    const codes = [...cur.catalog.keys()].filter((c) => /^U12[12]/.test(c));
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(expect.arrayContaining(['U121017', 'U121038', 'U122073', 'U122070', 'U121028', 'U122077']));
    expect(codes).toHaveLength(18);
    expect(cur.catalog.get('U122070')).toMatchObject({ liberalArts: true, retired: false, lastOffered: '2026-2' });
    expect(cur.catalog.get('U121022')).toMatchObject({ retired: true, lastOffered: '2025-1' });
    expect(sourceOfCode('U122070')).toBe('cyber');
    expect(sourceOfCode('R013012')).toBe('regular');
  });

  it('학기 한도 안에서 세고, 한 학기 6학점을 넘으면 경고', () => {
    const r = add(empty, 6, ...['U121028', 'U121034', 'U122043'].map((code): PlanItem => ({ kind: 'course', code, area: 'liberal', status: 'planned' })));
    const t = checkRoadmap(kim, r, cur).terms.find((x) => x.term === 6)!;
    expect(t.credits).toBe(9);
    expect(t.outsideCapCredits).toBe(0);
    expect(t.sources.cyber).toBe(9);
    expect(t.problems).toContainEqual(expect.objectContaining({ kind: 'source-over-limit', source: 'cyber', scope: 'term', credits: 9, limit: 6 }));
    const ok = add(empty, 6, ...['U121028', 'U121034'].map((code): PlanItem => ({ kind: 'course', code, area: 'liberal', status: 'planned' })));
    expect(problemsOf(kim, ok, 'source-over-limit')).toEqual([]);
  });

  it('성적이 등급이라 평점에 들어간다(송바름 기록 1과목 3학점이 외부사이버로 잡힌다)', () => {
    const r = report(song);
    expect(r.bySource.cyber).toMatchObject({ credits: 3, liberal: 3, count: 1 });
    const withA = report(withStudent(kim, { extraRecords: [{ term: '2025-2', code: 'U122070', grade: 'C0', area: 'liberal' }] }));
    expect(withA.gpaExact).toBeLessThan(report(kim).gpaExact!);
  });
});

describe('타대학 학점교류(6240)', () => {
  it('자격: 3~7학기, 평점 3.0 이상, 휴학생 제외. 8학기 이상은 상담 안내(막지 않음)', () => {
    expect(exchangeEligibility({ term: 2, gpa: 3.5, onLeave: false })).toEqual({ ok: false, reasons: [{ kind: 'term-before', term: 2, from: 3 }] });
    expect(exchangeEligibility({ term: 3, gpa: 2.9, onLeave: false })).toEqual({ ok: false, reasons: [{ kind: 'gpa', gpa: 2.9, min: 3 }] });
    expect(exchangeEligibility({ term: 5, gpa: 3.0, onLeave: true }).ok).toBe(false);
    expect(exchangeEligibility({ term: 7, gpa: 3.0, onLeave: false })).toEqual({ ok: true, reasons: [] });
    expect(exchangeEligibility({ term: 8, gpa: 3.2, onLeave: false })).toEqual({ ok: true, reasons: [{ kind: 'term-consult', term: 8, from: 8 }] });
  });

  it('평점 2.9 학생이 학점교류를 넣으면 이유와 함께 알린다', () => {
    const low = withStudent(kim, { records: kim.records.map((r) => ({ ...r, grade: 'C+' as const })) });
    const r = add(empty, 6, newExchangeItem(empty, 6, { name: '회계원리', credits: 3, partner: '국민대학교' }));
    expect(exchangeEligibilityFor(low, r, cur, 6, false).ok).toBe(false);
    const [p] = problemsOf(low, r, 'source-ineligible');
    expect(p).toMatchObject({ source: 'exchange', reasons: [{ kind: 'gpa', min: 3 }] });
  });

  it('학기 중 6학점(학기 한도 안), 계절 6학점(계절학기 6학점 안)', () => {
    const inTerm = add(empty, 6, newExchangeItem(empty, 6, { name: 'A', credits: 6, partner: '국민대학교' }), { ...newExchangeItem(empty, 6, { name: 'B', credits: 3, partner: '국민대학교' }), id: 'custom-exchange-6-9' });
    const t = checkRoadmap(kim, inTerm, cur).terms.find((x) => x.term === 6)!;
    expect(t.credits).toBe(9);
    expect(t.problems).toContainEqual(expect.objectContaining({ kind: 'source-over-limit', source: 'exchange', scope: 'term', credits: 9, limit: 6 }));
    const season = add(empty, 7, newExchangeItem(empty, 7, { name: 'C', credits: 9, partner: '국민대학교', season: 'summer' }));
    const s7 = checkRoadmap(kim, season, cur).terms.find((x) => x.term === 7)!;
    expect(s7).toMatchObject({ credits: 0, seasonalCredits: 9, seasonalCap: 6 });
    expect(s7.problems.map((p) => p.kind)).toEqual(expect.arrayContaining(['source-over-limit', 'over-seasonal-cap']));
  });

  it('8학기 이상이면 상담 안내가 붙는다', () => {
    const r = add(empty, 8, newExchangeItem(empty, 8, { name: 'D', credits: 3, partner: '국민대학교' }));
    expect(problemsOf(kim, r, 'source-condition')).toEqual([expect.objectContaining({ source: 'exchange', reasons: [{ kind: 'term-consult', term: 8, from: 8 }] })]);
  });

  it('전공 인정 요청은 학과 승인 전 일반선택, 승인하면 그 트랙의 전공선택', () => {
    const base = report(kim);
    const pending = report(withStudent(kim, { customRecords: [custom({ id: 'custom-exchange-1', source: 'exchange', recognition: 'major-request', credits: 3, grade: 'A0' })] }));
    expect(pending.free.earned).toBe(base.free.earned + 3);
    expect(pending.slots[0].byCategory.전공선택.earned).toBe(base.slots[0].byCategory.전공선택.earned);
    const approved = report(withStudent(kim, { customRecords: [custom({ id: 'custom-exchange-1', source: 'exchange', recognition: 'major-request', majorApproved: true, credits: 3, grade: 'A0' })] }));
    expect(approved.slots[0].byCategory.전공선택.earned).toBe(base.slots[0].byCategory.전공선택.earned + 3);
    expect(approved.free.earned).toBe(base.free.earned);
    expect(approved.bySource.exchange).toMatchObject({ major: 3, free: 0 });
    // 등급 과목이라 평점에 들어간다(확인 필요 표시)
    expect(approved.gpaExact).not.toBe(base.gpaExact);
  });
});

describe('상상더학기(6223)', () => {
  const second = 6; // 김상상의 6번째 학기는 2학기
  const course = (code: string, imagine = false): PlanItem => ({ kind: 'course', code, area: 'primary', status: 'planned', ...(imagine ? { source: 'imagine-summer' as const } : {}) });
  const termOf = (r: Roadmap) => checkRoadmap(kim, r, cur).terms.find((t) => t.term === second)!;

  it('여름에 넣은 과목은 2학기 과목으로 센다(학기 한도·졸업 계산 모두 2학기)', () => {
    const r = add(empty, second, course('R013009', true), course('R013014'));
    const t = termOf(r);
    expect(t.semester).toBe(2);
    expect(t).toMatchObject({ credits: 6, imagineCredits: 3 });
    expect(t.sources['imagine-summer']).toBe(3);
  });

  it('여름 9학점까지, 2학기와 합쳐 그 학기 한도(18) 안', () => {
    const codes = ['R013009', 'R013014', 'R01F004', 'R010005'];
    const over9 = add(empty, second, ...codes.map((c) => course(c, true)));
    expect(termOf(over9).problems).toContainEqual(expect.objectContaining({ kind: 'source-over-limit', source: 'imagine-summer', scope: 'summer', credits: 12, limit: 9 }));
    const draft = roadmapFor(kim, draftPlan(kim, cur).terms);
    const full = add(draft, second, course('R013015', true));
    const t = termOf(full);
    expect(t.credits).toBe(21);
    expect(t.problems.map((p) => p.kind)).toContain('over-credit-cap');
  });

  it('제외: 2학기가 아님, 8학기차 이상 하계 졸업 예정, 2학기 휴학 예정', () => {
    expect(imagineEligibility({ semester: 1, prevTerm: 4, summerGraduation: false, leaveNext: false }).reasons).toEqual([{ kind: 'not-second-term' }]);
    expect(imagineEligibility({ semester: 2, prevTerm: 8, summerGraduation: true, leaveNext: false }).reasons).toEqual([{ kind: 'summer-graduation', term: 8 }]);
    expect(imagineEligibility({ semester: 2, prevTerm: 7, summerGraduation: true, leaveNext: false }).ok).toBe(true);
    expect(imagineEligibility({ semester: 2, prevTerm: 5, summerGraduation: false, leaveNext: true }).reasons).toEqual([{ kind: 'leave-next' }]);
    // 로드맵: 5학기를 마치고 휴학할 학생은 그 뒤 2학기(6)에 상상더학기를 열 수 없다
    const onLeave = withStudent(kim, { plannedLeaves: [{ afterTerm: 5, terms: 1 }] });
    expect(imagineEligibilityFor(onLeave, empty, { graduationTerm: 8 }, second).reasons).toContainEqual({ kind: 'leave-next' });
    // 계획이 8학기(1학기)에 끝나는 학생은 9학기(2학기) 앞 여름에 들을 수 없다
    const ends8 = withStudent(kim, { entrySemester: 2 });
    expect(imagineEligibilityFor(ends8, empty, { graduationTerm: 8 }, 9).reasons).toContainEqual({ kind: 'summer-graduation', term: 8 });
  });

  it('시간표 이름에 (상상더학기)가 붙은 과목을 개설 기록으로 안다', () => {
    const o = imagineOfferings();
    expect(o.get('V020027')).toEqual(['2025-2', '2026-2']);
    expect(o.get('GEN0907')).toEqual(['2025-2', '2026-2']);
    expect(o.has('R013009')).toBe(false);
  });
});

describe('내가그린학기(6239, 학업이수가이드)', () => {
  it('진로탐색: 고른 인정 학점이 그 학기 수강 학점에 들어간다', () => {
    const res = withMySemester(empty, 7, { track: 'career', program: 'career-design', credits: 9 })!;
    const t = checkRoadmap(kim, res.roadmap, cur).terms.find((x) => x.term === 7)!;
    expect(t).toMatchObject({ credits: 9, mySemester: 'career' });
    expect(t.sources['my-semester']).toBe(9);
    // 원문에 없는 학점(5)은 고를 수 없어 첫 값(3)으로 넣는다
    expect((withMySemester(empty, 7, { track: 'career', program: 'career-design', credits: 5 })!.added as { credits: number }).credits).toBe(3);
  });

  it('산학협력 현장실습은 현장실습 모듈과 같은 칸이라 두 번 세지 않고, 졸업장 미리보기 산학협력에 들어간다', () => {
    const once = withMySemester(empty, 7, { track: 'industry', program: 'domestic-4m' })!;
    expect(once.added).toMatchObject({ kind: 'credits', practicum: 'domestic-4m', credits: 15 });
    const twice = withMySemester(once.roadmap, 7, { track: 'industry', program: 'domestic-4m' })!;
    expect(twice.added).toBeNull();
    expect(plannedPracticumCredits(twice.roadmap, kim.completedTerms).total).toBe(15);
    const d = diplomaPreview(kim, twice.roadmap, cur);
    expect(d.industry).toMatchObject({ planned: 15, need: 15, earned: true });
    const t = d.check.terms.find((x) => x.term === 7)!;
    expect(t.credits).toBe(15);
    expect(t.sources['my-semester']).toBe(15);
  });

  it('글로벌리더 교환학생은 해외 프로그램 항목으로 들어가 졸업장 미리보기 글로벌리더에 센다', () => {
    const res = withMySemester(empty, 7, { track: 'global', program: 'visiting' })!;
    expect(res.added).toMatchObject({ kind: 'overseas', programId: 'visiting' });
    const again = withMySemester(res.roadmap, 7, { track: 'global', program: 'visiting' })!;
    expect(again.added).toBeNull();
    const d = diplomaPreview(kim, again.roadmap, cur);
    expect(d.global.planned).toBeGreaterThan(0);
    expect(again.roadmap.terms.find((t) => t.term === 7)!.items.filter((i) => i.kind === 'overseas')).toHaveLength(1);
  });

  it('창업기업실습은 4학기 이상 이수가 조건이라 4번째 학기에 넣으면 알린다', () => {
    const young = withStudent(kim, { completedTerms: 2, records: kim.records.filter((r) => r.term < '2025-1') });
    const res = withMySemester(roadmapFor(young, []), 4, { track: 'startup', program: 'startup-company' })!;
    expect(problemsOf(young, res.roadmap, 'source-ineligible')).toEqual([expect.objectContaining({ source: 'my-semester', reasons: [{ kind: 'min-terms', need: 4, done: 3 }] })]);
  });

  it('과정의 한 학기 범위(산학협력 3~15)를 넘으면 알린다', () => {
    const a = withMySemester(empty, 7, { track: 'industry', program: 'domestic-4m' })!;
    const b = withMySemester(a.roadmap, 7, { track: 'industry', program: 'industry-edu', credits: 3 })!;
    expect(problemsOf(kim, b.roadmap, 'source-over-limit')).toContainEqual(expect.objectContaining({ source: 'my-semester', scope: 'term', credits: 18, limit: 15 }));
  });
});

describe('졸업 내비 "학점 채우는 방법"', () => {
  const base = graduationOutlook(kim, cur);
  /** 전공만 30학점 남고 남은 정규 학기가 하나(18학점)인 경우 */
  const majorOnly: GraduationOutlook = {
    ...base,
    remainingCredits: 30,
    completedTerms: 7,
    regularTerms: [8],
    seasons: 1,
    assessment: {
      ...base.assessment,
      report: {
        ...base.assessment.report,
        liberal: { earned: 31, required: 31 },
        liberalDetail: null,
        free: { earned: 21, required: 21 },
        remaining: { credits: 30, majorCredits: 30 },
      },
    },
  };

  it('전공 부족을 K-MOOC로 채운다고 하지 않는다(K-MOOC는 자율교양만)', () => {
    const plan = creditFillPlan(majorOnly, kim);
    expect(plan).toMatchObject({ needed: true, gap: 12, regularCapacity: 18, areas: { major: 30, liberal: 0, free: 0, other: 0 } });
    const k = plan.methods.find((m) => m.id === 'kmooc')!;
    expect(k.fills.major).toBe(false);
    expect(k.usable).toBe(0);
    expect(plan.methods.find((m) => m.id === 'seasonal')!.usable).toBe(6);
    // 계절학기 6을 써도 6학점이 남아 한 학기 늦어진다
    expect(plan.withMethods).toMatchObject({ gapLeft: 6, graduationTerm: 9 });
    const vm = buildFillViewModel(plan);
    expect(vm.methods.find((m) => m.id === 'kmooc')!.noMajor).toBe('전공은 채울 수 없어요');
    expect(vm.methods.find((m) => m.id === 'kmooc')!.usable).toBeNull();
  });

  it('교양이 모자라면 K-MOOC가 한도 밖 3학점을 채운다', () => {
    const liberal: GraduationOutlook = {
      ...majorOnly,
      remainingCredits: 21,
      assessment: { ...majorOnly.assessment, report: { ...majorOnly.assessment.report, liberal: { earned: 28, required: 31 }, remaining: { credits: 21, majorCredits: 18 } } },
    };
    const plan = creditFillPlan(liberal, kim);
    expect(plan.gap).toBe(3);
    expect(plan.methods.find((m) => m.id === 'kmooc')!.usable).toBe(3);
    expect(plan.withMethods).toMatchObject({ gapLeft: 0, graduationTerm: 8 });
  });

  it('외부사이버·상상더학기·내가그린학기는 학기 한도 안이라 더하는 학점이 없다', () => {
    const plan = creditFillPlan(majorOnly, kim);
    for (const id of ['cyber', 'imagine-summer', 'my-semester'] as const) expect(plan.methods.find((m) => m.id === id)).toMatchObject({ extra: 0, usable: 0, insideCap: true });
    expect(plan.methods.find((m) => m.id === 'exchange-seasonal')!.sharedWith).toBe('seasonal');
  });

  it('남은 학점이 정규 학기로 채워지면 needed가 false', () => {
    expect(creditFillPlan(base, kim).needed).toBe(false);
  });
});

describe('화면 값', () => {
  it('제도 카드마다 원문 Q&A 문단으로 가는 주소가 있다', () => {
    const cards = sourceCards();
    expect(cards).toHaveLength(5);
    expect(cards[0].qaHref).toBe(`/consult?tab=questions&q=${encodeURIComponent('K-MOOC 학점인정')}`);
    expect(cards.find((c) => c.id === 'kmooc')!.unverified).toBe(true);
  });
  it('제도 카드의 검색어로 원문 Q&A에서 그 제도의 학교 페이지 문단을 찾는다', () => {
    const ix = buildQaIndex(rawQa as unknown as QaIndexRaw);
    for (const c of sourceCards()) {
      const res = searchQa(ix, decodeURIComponent(c.qaHref.split('q=')[1]));
      expect(res.found, c.name).toBe(true);
      expect(res.hits.slice(0, 3).some((h) => h.paragraph.url === c.url), c.name).toBe(true);
    }
  });
  it('이수 현황 교양 카드에 "외부사이버 3학점"(송바름)과 K-MOOC 자율교양 칩', () => {
    expect(sourceChips(report(song))).toEqual([{ source: 'cyber', where: 'liberal', text: '외부사이버 3학점' }]);
    const k = report(withStudent(kim, { customRecords: [custom({ id: 'custom-kmooc-1', source: 'kmooc', recognition: 'liberal', credits: 3, grade: 'P' })] }));
    expect(sourceChips(k)[0].text).toBe('K-MOOC 3학점(자율교양)');
  });
  it('로드맵 학기 막대는 수강신청 학점과 한도 밖(K-MOOC)을 나눈다', () => {
    const r = add(empty, 6, kmooc(empty, 6, 2), { kind: 'course', code: 'R013009', area: 'primary', status: 'planned' });
    const vm = buildRoadmapViewModel(checkRoadmap(kim, r, cur), r, cur);
    const t = vm.terms.find((x) => x.term === 6)!;
    expect(t.bar).toMatchObject({ inCap: 3, cap: 18, outCap: 2 });
    expect(t.bar.text).toBe('수강신청 3 / 18학점 · 한도 밖 K-MOOC 2학점');
    expect(t.sourceChips).toEqual(['K-MOOC 2학점']);
  });
});

describe('문장', () => {
  it('자격이 안 되는 까닭을 문장으로(평점 2.9라 3.0 이상 필요)', () => {
    expect(sourceProblemText({ kind: 'source-ineligible', term: 6, source: 'exchange', reasons: [{ kind: 'gpa', gpa: 2.9, min: 3 }] })).toBe('학점교류: 평점 2.90라 3.0 이상이 필요해요');
    expect(sourceProblemText({ kind: 'source-over-limit', term: 6, source: 'cyber', scope: 'term', credits: 9, limit: 6 })).toBe('외부사이버 학기당 한도 6학점 넘음(9학점) · 넘는 학점은 인정 안 될 수 있어요');
    expect(sourceProblemText({ kind: 'over-seasonal-cap', term: 7, credits: 9, cap: 6 })).toBe('계절학기 9학점 · 한 번에 6학점까지(학점교류 포함)');
  });
  it('트랙 바꾸면?: 학점 채우는 방법을 쓴 예상 졸업(송바름 지금 조합과 바꾼 조합)', () => {
    const NOW: InProgressCourse[] = ['R01F004', 'R013014', 'R010090', 'R010012'].map((code) => ({ code, area: 'primary' as const }));
    const now = graduationOutlook(song, cur, { inProgress: NOW });
    const after = graduationOutlook(song, cur, { inProgress: NOW, request: plannedRequest(song)! });
    const vm = buildOutlookViewModel({ student: song, cur, now, after, inProgress: NOW.length });
    // 4과목(12학점)만 마친다고 본 경우. 바꾼 조합(융합보안학과)은 남은 학점이 줄어 한 학기 빨라진다
    expect(vm.fill).toEqual({ now: '계절학기·K-MOOC를 쓰면 2028년 8월 졸업', after: '계절학기·K-MOOC를 쓰면 2028년 2월 졸업' });
  });
});

describe('시나리오(docs/scenarios.md)', () => {
  it('김상상: K-MOOC 1과목(6학기)·상상더학기 1과목(8학기)을 넣어도 졸업 시기와 학기 한도는 그대로', () => {
    const r = roadmapFor(kim, draftPlan(kim, cur).terms);
    const before = checkRoadmap(kim, r, cur);
    const t8 = r.terms.find((t) => t.term === 8)!;
    const moved: Roadmap = {
      ...r,
      terms: r.terms.map((t) => (t.term === 8 ? { ...t, items: t.items.map((i, n) => (n === 0 && i.kind === 'course' ? { ...i, source: 'imagine-summer' as const } : i)) } : t)),
    };
    const withBoth = add(moved, 6, newKmoocItem(moved, 6, { name: 'K-MOOC 강좌', videoMinutes: 1125 }));
    const after = checkRoadmap(kim, withBoth, cur);
    expect(t8.items[0]).toMatchObject({ kind: 'course' });
    expect(before.graduationLabel).toBe('4학년 2학기');
    expect(after.graduationLabel).toBe('4학년 2학기');
    const a6 = after.terms.find((t) => t.term === 6)!;
    const a8 = after.terms.find((t) => t.term === 8)!;
    expect(a6).toMatchObject({ credits: 18, creditCap: 18, outsideCapCredits: 3 });
    expect(a8).toMatchObject({ credits: before.terms.find((t) => t.term === 8)!.credits, imagineCredits: 3 });
    expect(after.projected!.report.total.earned).toBe(before.projected!.report.total.earned + 3);
    expect(after.problems.filter((p) => p.kind.startsWith('source') || p.kind === 'over-credit-cap')).toEqual([]);
  });

  it('송바름: 학점교류 계절(여름, 7학기 뒤) 6학점을 넣으면 계절학기 6/6, 학기 한도는 그대로, 자격 충족', () => {
    const NOW: InProgressCourse[] = [
      { code: 'R01F004', area: 'primary' },
      { code: 'R013014', area: 'primary' },
      { code: 'R010012', area: 'primary' },
      { code: 'R010090', area: 'primary' },
      { code: 'R013009', area: 'secondary' },
      { code: 'Y040005', area: 'free' },
      { code: 'Y040004', area: 'free' },
    ];
    const r = roadmapFor(song, [{ term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) }, ...draftPlan(withInProgress(song, NOW, cur), cur).terms]);
    const before = checkRoadmap(song, r, cur);
    const item = newExchangeItem(r, 7, { name: '학점교류 과목', credits: 6, partner: '국민대학교', season: 'summer' });
    const withX = add(r, 7, item);
    const after = checkRoadmap(song, withX, cur);
    const t7 = after.terms.find((t) => t.term === 7)!;
    expect(t7).toMatchObject({ seasonalCredits: 6, seasonalCap: 6, credits: before.terms.find((t) => t.term === 7)!.credits });
    expect(exchangeEligibilityFor(song, withX, cur, 7, true)).toEqual({ ok: true, reasons: [] });
    expect(after.problems.filter((p) => p.kind.startsWith('source') || p.kind === 'over-seasonal-cap')).toEqual([]);
    expect(after.projected!.report.total.earned).toBe(before.projected!.report.total.earned + 6);
    expect(after.graduationLabel).toBe(before.graduationLabel);
    expect(inProgressOf(song, withX)).toHaveLength(7);
    // 학점만 보는 "학점 채우는 방법": 남은 51학점(모두 전공)은 정규 2학기 36 + 계절 12 = 48로 3학점 모자라 계절학기를 써도 5학년 1학기
    const plan = creditFillPlan(graduationOutlook(song, cur, { inProgress: NOW }), song);
    expect(plan).toMatchObject({ needed: true, remaining: 51, regularOnly: { label: '5학년 1학기' }, withMethods: { label: '5학년 1학기', gapLeft: 3 } });
  });
});

describe('직접 입력 과목 형식', () => {
  it('가짜 과목코드 대신 custom- id만 받는다', () => {
    const ok = StudentSchema.safeParse({ ...kim, customRecords: [custom({ id: 'custom-kmooc-ai', source: 'kmooc', recognition: 'liberal', credits: 0, grade: 'P' })] });
    expect(ok.success).toBe(true);
    const bad = StudentSchema.safeParse({ ...kim, customRecords: [custom({ id: 'KMOOC001' as never, source: 'kmooc', recognition: 'liberal', credits: 3, grade: 'P' })] });
    expect(bad.success).toBe(false);
  });
});
