// 해외 프로그램 플랜: 데이터(scripts/overseas/import.mts), 로드맵 계산(lib/roadmap/overseas.ts).
// 시나리오 기대값은 docs/scenarios.md "해외 프로그램"에 적은 손 계산이다. 엔진 결과에 맞춰 고치지 않는다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPartners, buildPrograms, parseCsv, partnersText, programsText, PROGRAM_HEADERS } from '../scripts/overseas/import.mjs';
import { checkOverseas, checkRoadmap, compareOverseas, layoutOverseas, newOverseasItem, overseasData, programOf, type PlanItem, type PlanTerm } from '../src/lib/roadmap';
import { cur, han, kim, roadmapFor } from './fixtures';

const SRC = join(__dirname, '../data-sources/school/교환학생');
const data = overseasData();
const program = (id: string) => programOf(data, id)!;

describe('해외 프로그램 데이터', () => {
  it('저장소의 CSV를 다시 바꾸면 programs.json·partners.json과 같다', () => {
    expect(programsText(buildPrograms(readFileSync(join(SRC, '해외프로그램_목록.csv'), 'utf8')))).toBe(readFileSync(join(__dirname, '../src/data/overseas/programs.json'), 'utf8'));
    expect(partnersText(buildPartners(readFileSync(join(SRC, '교류대학_목록.csv'), 'utf8')))).toBe(readFileSync(join(__dirname, '../src/data/overseas/partners.json'), 'utf8'));
  });

  it('20개 프로그램의 csv 칸은 학교 CSV 한 줄과 글자까지 같고, 확인필요 칸은 unverified에 그대로 들어 있다', () => {
    const [, ...rows] = parseCsv(readFileSync(join(SRC, '해외프로그램_목록.csv'), 'utf8'));
    expect(data.programs).toHaveLength(20);
    data.programs.forEach((p, i) => {
      expect(Object.values(p.csv)).toEqual(PROGRAM_HEADERS.map((_, k) => (rows[i][k] ?? '').trim()));
      if (p.csv['확인필요']) expect(p.unverified[0]).toBe(p.csv['확인필요']);
    });
    expect(data.partners).toHaveLength(35);
    expect(data.returnSteps).toHaveLength(8);
  });

  it('로드맵에 넣을 수 있는 9개와 학점 칸은 학교 자료의 숫자를 쓴다', () => {
    expect(data.programs.filter((p) => p.plan).map((p) => p.id)).toEqual(['exchange', 'visiting', 'one-plus-one', 'semester-language', 'short-term', 'disney', 'koica', 'overseas-practicum', 'hansung-intern']);
    const maxOf = (id: string) => program(id).plan!.variants.map((v) => [v.id, v.placement, v.terms.map((t) => t.max)]);
    expect(maxOf('exchange')).toEqual([['default', 'term', [18, 18]]]);
    expect(maxOf('one-plus-one')).toEqual([['default', 'term', [15, 18]]]);
    expect(maxOf('koica')).toEqual([['short', 'vacation', [3]], ['mid', 'vacation', [9]], ['long', 'term', [15]]]);
    expect(maxOf('overseas-practicum')).toEqual([['1m', 'vacation', [3]], ['2m', 'vacation', [6]], ['4m', 'term', [15]]]);
    // 디즈니는 두 자료의 값을 다 둔다
    expect(program('disney').plan!.bases!.map((b) => [b.id, b.terms[0].max])).toEqual([['international-page', 12], ['study-guide', 21]]);
    expect(program('disney').unverified[0]).toBe('인정 학점과 본교 수업료 장학률(90% / 80%)이 두 자료에서 다름');
    expect(program('one-plus-one').unverified[0]).toContain('1학기 70%·2학기 90%');
  });

  it('common.json의 학점 상한(학번 판 모두)', () => {
    for (const v of cur.commons) {
      expect(v.overseasCredits).toMatchObject({ exchangePerTerm: 18, exchangeMaxShareOfTotal: 0.5, internationalTotal: 36, koicaTotal: 15, practicumTotal: 24, practicumPerTerm: 15, practicumMajorPerTerm: 12, globalLeaderCredits: 12, globalLeaderMajorCredits: 90 });
    }
  });
});

/** 김상상 교환학생 로드맵: 3학년 2학기(6)부터 두 학기 파견, 학기마다 제2트랙 전공선택 6 + 교양 6 + 일반선택 3 */
const exchange = (split: PlanItem[] = []): PlanTerm[] => {
  const item = newOverseasItem(program('exchange'), { majorArea: 'secondary' });
  return [
    { term: 6, items: [item, ...split] },
    { term: 8, items: [{ kind: 'activity', name: '비교과', points: 200, status: 'planned' }] },
  ];
};
const TAX: PlanItem = { kind: 'course', code: 'R013009', area: 'primary', status: 'planned' }; // 조세경제학, 제1트랙 전공필수, 2학기
const EVENT: PlanItem = { kind: 'activity', name: '학과 행사', points: 100, status: 'planned' };

describe('시나리오: 김상상 교환학생(3학년 2학기~4학년 1학기)', () => {
  const roadmap = roadmapFor(kim, exchange([TAX, EVENT]));

  it('처음 넣는 학점 나누기와 해외에서 보내는 학기', () => {
    const [p] = layoutOverseas(roadmap, kim.completedTerms);
    expect(p.terms.map((t) => [t.term, t.abroad, t.total, t.credits])).toEqual([
      [6, true, 15, [{ area: 'secondary', credits: 6 }, { area: 'liberal', credits: 6 }, { area: 'free', credits: 3 }]],
      [7, true, 15, [{ area: 'secondary', credits: 6 }, { area: 'liberal', credits: 6 }, { area: 'free', credits: 3 }]],
    ]);
  });

  it('교환학생 없이: 조세경제학(3학점)과 비교과 300점 → 남은 42학점, 5학년 1학기', () => {
    // 이수 88학점. 제1트랙 필수 3 + 선택 9 = 12, 제2트랙 필수 6 + 선택 18 = 24, 일반선택 6 → 42. 6학기 다음부터 42 ÷ 18 → 3학기
    // 비교과 520 + 100(6학기) + 200(8학기) = 820
    const { before } = checkOverseas(kim, roadmap, cur);
    expect(before.shortfall).toMatchObject({ credits: 42, points: 0 });
    expect(before.graduationLabel).toBe('5학년 1학기');
  });

  it('교환학생을 넣으면: 파견 학기의 조세경제학은 4학년 2학기로 밀리고, 비교과 100점은 0점, 5학년 2학기', () => {
    const r = checkOverseas(kim, roadmap, cur);
    expect(r.moved).toEqual([{ code: 'R013009', area: 'primary', from: 6, to: 8, required: true }]);
    expect(r.zeroedPoints).toBe(100);
    // 이수 85 + 해외 30 + 조세경제학 3 = 118. 제1트랙 필수 3 + 선택 9 = 12, 제2트랙 필수 6 + 선택(21 - 3 - 12) 6 = 12, 교양·일반선택 0
    // 남은 학점 max(130 - 118, 24) = 24. 비교과 520 + 200 = 720 → 80점 남음(1학기). 8학기 다음부터 24 ÷ 18 → 2학기 → 10학기
    expect(r.after.shortfall).toMatchObject({ credits: 24, points: 80 });
    expect(r.after.graduationLabel).toBe('5학년 2학기');
    expect(r.after.terms.filter((t) => t.abroad).map((t) => [t.term, t.credits, t.overseasCredits])).toEqual([
      [6, 15, 15],
      [7, 15, 15],
    ]);
  });

  it('글로벌리더(교환·방문 12학점 이상), P/N 없음, 합산 상한 안', () => {
    const r = checkOverseas(kim, roadmap, cur);
    expect(r.globalLeader).toEqual({ credits: 30, need: 12, majorCredits: 12, earned: true });
    expect(r.passFailCredits).toBe(0);
    expect(r.credits).toEqual({ exchange: 30, international: 30, koica: 0, practicum: 0, total: 30 });
    expect(r.warnings.filter((w) => w.kind === 'cap-total' || w.kind === 'cap-term')).toEqual([]);
  });

  it('자격: 5학기 이수(4 이상), 평점 3.82(3.50 이상), 귀국 뒤 학기 있음. 어학 성적을 안 적으면 확인 필요, iBT 65면 미달, 72면 충족', () => {
    const noScore = checkOverseas(kim, roadmap, cur);
    expect(noScore.items[0].eligibility.map((e) => [e.kind, e.ok])).toEqual([
      ['terms', true],
      ['gpa', true],
      ['language', null],
      ['term-after-return', true],
    ]);
    expect(noScore.warnings).toEqual([expect.objectContaining({ kind: 'eligibility-check', program: '교환학생' })]);
    expect(checkOverseas(kim, roadmap, cur, { scores: { iBT: 65 } }).warnings).toEqual([expect.objectContaining({ kind: 'not-eligible', eligibility: expect.objectContaining({ kind: 'language', ok: false }) })]);
    expect(checkOverseas(kim, roadmap, cur, { scores: { iBT: 72 } }).warnings).toEqual([]);
  });

  it('3학년 1학기에 떠나면(4학기 이수 필요, 김상상은 이미 5학기) 괜찮지만, 2학년 2학기 학생은 이수 학기 미달', () => {
    const early = { ...kim, completedTerms: 3 };
    const r = checkOverseas(early, roadmapFor(early, [{ term: 4, items: [newOverseasItem(program('exchange'), { majorArea: 'secondary' })] }]), cur, { scores: { iBT: 80 } });
    expect(r.warnings).toContainEqual(expect.objectContaining({ kind: 'not-eligible', eligibility: { kind: 'terms', need: 4, have: 3, ok: false } }));
  });

  it('한 학기 18학점을 넘게 적으면 경고', () => {
    const item = newOverseasItem(program('exchange'), { majorArea: 'secondary' });
    const big = { ...item, terms: [{ credits: [{ area: 'secondary' as const, credits: 12 }, { area: 'liberal' as const, credits: 9 }] }, item.terms[1]] };
    const r = checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [big] }]), cur, { scores: { iBT: 80 } });
    expect(r.warnings).toContainEqual({ kind: 'program-term-max', program: '교환학생', term: 6, credits: 21, max: 18 });
    expect(r.warnings).toContainEqual({ kind: 'cap-term', group: 'international', term: 6, credits: 21, cap: 18 });
    expect(checkRoadmap(kim, roadmapFor(kim, [{ term: 6, items: [big] }]), cur).problems).toContainEqual({ kind: 'over-credit-cap', term: 6, credits: 21, cap: 18 });
  });
});

describe('시나리오: 한다온 디즈니 프로그램(3학년 2학기 = 2026년 2학기)', () => {
  const disney = (basis?: string, extra: { area: 'secondary'; credits: number }[] = []) => {
    const item = newOverseasItem(program('disney'), { majorArea: 'secondary', basis });
    return roadmapFor(han, [{ term: 6, items: [{ ...item, terms: [{ credits: [...item.terms[0].credits, ...extra] }] }] }]);
  };

  it('국제교류 페이지 기준(일반선택 12): 일반선택이 이미 24/21이라 남은 학점은 54 그대로, 한 학기를 해외에서 보내 4학년 2학기 → 5학년 1학기', () => {
    // 프로그램 없이: 남은 54(전공 48 + 교양 28 - 22 = 6), 5학기 다음부터 54 ÷ 18 → 3학기 → 8학기
    // 넣으면: 이수 76 + 12 = 88, 일반선택 24 + 12(기준 21은 이미 넘음), 남은 max(42, 48 + 6) = 54, 6학기 다음부터 3학기 → 9학기
    const r = checkOverseas(han, disney(), cur);
    expect(r.before.shortfall?.credits).toBe(54);
    expect(r.before.graduationLabel).toBe('4학년 2학기');
    expect(r.after.shortfall?.credits).toBe(54);
    expect(r.after.graduationLabel).toBe('5학년 1학기');
    expect(r.passFailCredits).toBe(0);
    expect(r.globalLeader?.earned).toBe(false);
  });

  it('학업이수가이드 기준(교양 12 P/N): 교양 학점은 채우고 선택필수교양 한 영역(1학점)만 남아 남은 49, P/N 12학점', () => {
    // 교양 22 + 12 = 34 ≥ 28. 영역 요건은 학점 칸으로 채워지지 않아 1학점(예술과 체육 사회봉사 Ⅰ)이 남는다. 남은 max(130 - 88, 48 + 1) = 49 → 3학기 → 9학기
    const r = checkOverseas(han, disney('study-guide'), cur);
    expect(r.after.shortfall?.credits).toBe(49);
    expect(r.after.graduationLabel).toBe('5학년 1학기');
    expect(r.passFailCredits).toBe(12);
  });

  it('학업이수가이드 기준에 전공 9학점까지 더하면 한 학기 21학점이라 18학점 초과 경고(자료끼리 맞지 않는 값)', () => {
    const r = checkOverseas(han, disney('study-guide', [{ area: 'secondary', credits: 9 }]), cur);
    expect(r.warnings).toContainEqual({ kind: 'cap-term', group: 'international', term: 6, credits: 21, cap: 18 });
    expect(r.after.problems).toContainEqual({ kind: 'over-credit-cap', term: 6, credits: 21, cap: 18 });
    // 제2트랙 선택 0 + 9 → 제2트랙 남은 필수 9 + 선택 12 = 21, 제1트랙 18 → 전공 39. 남은 max(130 - 97, 39 + 1) = 40 → 9학기
    expect(r.after.shortfall?.credits).toBe(40);
    expect(r.passFailCredits).toBe(12);
  });

  it('디즈니는 2학기(7~12월)에만: 1학기에 넣으면 경고', () => {
    const item = newOverseasItem(program('disney'), { majorArea: 'secondary' });
    const r = checkOverseas(han, roadmapFor(han, [{ term: 7, items: [item] }]), cur);
    expect(r.warnings).toContainEqual(expect.objectContaining({ kind: 'not-eligible', eligibility: { kind: 'semester', need: 2, have: 1, ok: false } }));
  });
});

describe('해외 프로그램 규칙', () => {
  it('방학 프로그램은 앞 학기에 학점이 붙고 그 학기 본교 과목은 그대로 센다. 4학년 2학기 단기연수는 불가', () => {
    const short = newOverseasItem(program('short-term'), { majorArea: 'primary' });
    const r = checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [short, TAX] }]), cur, { scores: { TOEIC: 600 } });
    expect(r.moved).toEqual([]);
    expect(r.after.terms.find((t) => t.term === 6)).toMatchObject({ abroad: false, credits: 5, overseasCredits: 2 });
    expect(checkOverseas(kim, roadmapFor(kim, [{ term: 8, items: [short] }]), cur, { scores: { TOEIC: 600 } }).warnings).toContainEqual(expect.objectContaining({ kind: 'not-eligible', eligibility: { kind: 'final-term', ok: false } }));
  });

  it('KOICA 전공선택은 트랙별 3학점까지, 재학 중 15학점까지', () => {
    const mid = newOverseasItem(program('koica'), { variant: 'mid', majorArea: 'primary' });
    const midMajor = { ...mid, terms: [{ credits: [{ area: 'primary' as const, credits: 6 }] }] };
    const long = newOverseasItem(program('koica'), { variant: 'long', majorArea: 'primary' });
    const r = checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [midMajor] }, { term: 7, items: [long] }]), cur);
    expect(r.warnings).toContainEqual({ kind: 'major-per-unit', program: 'KOICA 해외봉사활동', area: 'primary', credits: 6, max: 3 });
    expect(r.warnings).toContainEqual({ kind: 'cap-total', group: 'koica', credits: 21, cap: 15 });
  });

  it('해외현장실습은 P/N, 전공선택은 학기 12학점까지. 현장실습·IPP 합산 24학점(이미 딴 학점 포함)', () => {
    const four = newOverseasItem(program('overseas-practicum'), { variant: '4m', majorArea: 'primary' });
    const major13 = { ...four, terms: [{ credits: [{ area: 'primary' as const, credits: 13 }, { area: 'free' as const, credits: 2 }] }] };
    const r = checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [major13] }]), cur, { industryCredits: 12 });
    expect(r.passFailCredits).toBe(15);
    expect(r.warnings).toContainEqual({ kind: 'bucket-max', program: '해외현장실습', term: 6, bucket: 'major', credits: 13, max: 12 });
    expect(r.warnings).toContainEqual({ kind: 'cap-term', group: 'practicum-major', term: 6, credits: 13, cap: 12 });
    expect(r.warnings).toContainEqual({ kind: 'cap-total', group: 'practicum', credits: 27, cap: 24 });
  });

  it('HANSUNG 해외인턴십: 산학협동 20학점 이상이면 지원 불가, 처음 나누기는 전공선택 9 + 일반선택 6', () => {
    const intern = newOverseasItem(program('hansung-intern'), { majorArea: 'primary' });
    expect(intern.terms).toEqual([{ credits: [{ area: 'primary', credits: 9 }, { area: 'free', credits: 6 }] }]);
    const r = checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [intern] }]), cur, { industryCredits: 20, scores: { TOEIC: 700 } });
    expect(r.warnings).toContainEqual(expect.objectContaining({ kind: 'not-eligible', eligibility: { kind: 'industry-credits', limit: 20, have: 20, ok: false } }));
  });

  it('학기어학연수는 교양 15(P/N)로 고정: 바꾸면 경고. 1+1 첫 학기는 교양만', () => {
    const lang = newOverseasItem(program('semester-language'), { majorArea: 'primary' });
    const changed = { ...lang, terms: [{ credits: [{ area: 'free' as const, credits: 15 }] }] };
    const r = checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [changed] }]), cur, { scores: { TOEIC: 600 } });
    expect(r.warnings).toContainEqual({ kind: 'fixed-changed', program: '학기어학연수', term: 6 });
    expect(r.warnings).toContainEqual({ kind: 'bucket-not-allowed', program: '학기어학연수', term: 6, area: 'free' });
    expect(newOverseasItem(program('one-plus-one'), { majorArea: 'primary' }).terms).toEqual([
      { credits: [{ area: 'liberal', credits: 15 }] },
      { credits: [{ area: 'primary', credits: 9 }, { area: 'liberal', credits: 6 }] },
    ]);
  });

  it('두 프로그램이 같은 학기를 해외에서 보내면 경고', () => {
    const a = newOverseasItem(program('visiting'), { variant: 'one', majorArea: 'primary' });
    const b = newOverseasItem(program('semester-language'), { majorArea: 'primary' });
    expect(checkOverseas(kim, roadmapFor(kim, [{ term: 6, items: [a, b] }]), cur).warnings).toContainEqual({ kind: 'overlap', term: 6, programs: ['방문학생', '학기어학연수'] });
  });
});

describe('나에게 맞는 해외 프로그램', () => {
  it('김상상(5학기 이수, 평점 3.82): TOEIC 650만 있으면 교환학생은 미달, 1+1·학기어학연수·단기연수는 지금 가능', () => {
    const fits = Object.fromEntries(compareOverseas(kim, cur, { scores: { TOEIC: 650 } }).map((f) => [f.program.id, [f.status, f.earliestTerm]]));
    expect(fits).toMatchObject({
      exchange: ['no', 6],
      visiting: ['no', 6],
      'one-plus-one': ['ok', 6],
      'semester-language': ['ok', 6],
      'short-term': ['ok', 6],
      // 디즈니는 TOEIC을 인정하지 않는다. 김상상의 6학기는 2026년 2학기
      disney: ['no', 6],
      koica: ['ok', 6],
      'overseas-practicum': ['ok', 6],
      'hansung-intern': ['check', 6],
    });
  });

  it('1학기를 마친 신입생은 학기 파견이 "나중에"(5학기부터), 단기연수는 이번 2학기를 마친 방학에 갈 수 있다(파견 때 2학기 이수)', () => {
    const fresh = { ...kim, completedTerms: 1 };
    // 단기연수 어학 기준은 TOEIC 500(또는 교내 지정 영어 비교과)이라 iBT만으로는 미달이다
    expect(compareOverseas(fresh, cur, { scores: { iBT: 90 } }).find((f) => f.program.id === 'short-term')!.status).toBe('no');
    const fits = Object.fromEntries(compareOverseas(fresh, cur, { scores: { iBT: 90, TOEIC: 700 } }).map((f) => [f.program.id, [f.status, f.earliestTerm]]));
    expect(fits.exchange).toEqual(['later', 5]);
    expect(fits['short-term']).toEqual(['ok', 2]);
  });
});

describe('해외 프로그램 화면 값', () => {
  it('김상상 교환학생: 한 줄 결론, 숫자, 옮긴 과목, 글로벌리더, 비교과 0점 안내, 귀국 후 8단계', async () => {
    const { buildOverseasPanel, overseasItemSub } = await import('../src/features/overseas/viewModel');
    const { loadNotices } = await import('../src/lib/notices');
    const roadmap = roadmapFor(kim, exchange([TAX, EVENT]));
    const vm = buildOverseasPanel(checkOverseas(kim, roadmap, cur, { scores: { iBT: 80 } }), roadmap, cur, data, loadNotices());
    expect(vm.lead).toEqual({ tone: 'warn', text: '해외 프로그램을 넣으면 졸업이 5학년 1학기에서 5학년 2학기로 바뀌어요', detail: '해외 학기의 과목은 다른 학기로 옮겨 셌어요' });
    expect(vm.numbers.map((n) => [n.label, n.value])).toEqual([
      ['졸업 시기', '5학년 1학기 → 5학년 2학기'],
      ['남은 학점', '42 → 24'],
      ['해외 인정 학점', '30학점'],
      ['평점에 안 들어가는 학점', '0학점'],
    ]);
    expect(vm.moved).toEqual(['조세경제학(전공필수): 3학년 2학기 → 4학년 2학기']);
    expect(vm.canApplyMoves).toBe(true);
    expect(vm.notes).toEqual(['해외 학기 비교과 100점은 0점(규정 확인 필요)']);
    expect(vm.badge).toEqual({ earned: true, text: '교환·방문 30학점(12 이상) → 졸업증명서에 ‘글로벌리더’ · 심화전공은 전공 90학점 이상' });
    expect(vm.checklist?.steps).toHaveLength(8);
    const [item] = vm.items;
    expect(item.when).toBe('3학년 2학기~4학년 1학기 해외');
    expect(item.terms.map((t) => [t.total, t.cells.map((c) => [c.label, c.value])])).toEqual([
      ['3학년 2학기 15학점(최대 18)', [['경제금융투자트랙 전공선택', 6], ['교양', 6], ['일반선택', 3]]],
      ['4학년 1학기 15학점(최대 18)', [['경제금융투자트랙 전공선택', 6], ['교양', 6], ['일반선택', 3]]],
    ]);
    expect(item.eligibility.map((e) => e.text)).toEqual(['4학기 이상 이수(떠날 때 5학기)', '평점 3.82(3.5 이상)', '어학 iBT 80(기준 iBT 70 또는 IELTS(점수 기준 자료에 없음) 또는 일본어(점수 기준 자료에 없음))', '귀국 뒤 본교 학기가 남아요']);
    expect(item.guide).toBe('정원은 1월에 정해지고 1학기 선발에서 대부분 차요. 1월 1차가 유리');
    // 최근 공지는 공지 데이터에 있으면 제목·게시일과 함께 날짜순
    expect(item.timeline.length).toBe(4);
    expect(item.timeline.map((n) => n.date).filter(Boolean)).toEqual([...item.timeline.map((n) => n.date).filter(Boolean)].sort());
    expect(overseasItemSub(roadmap.terms[0].items[0] as never, 6, program('exchange'))).toBe('3학년 2학기~4학년 1학기 해외 · 30학점');
  });

  it('비교: 지금 가능 → 나중에 → 확인 필요 → 어려움 순, 기간·인정 학점·비용은 학교 CSV 그대로', async () => {
    const { buildOverseasCompare } = await import('../src/features/overseas/viewModel');
    const vm = buildOverseasCompare(compareOverseas(kim, cur, { scores: { TOEIC: 650 } }), data);
    expect(vm.rows.map((r) => r.status)).toEqual([...vm.rows.map((r) => r.status)].sort((a, b) => ['ok', 'later', 'check', 'no'].indexOf(a) - ['ok', 'later', 'check', 'no'].indexOf(b)));
    const ex = vm.rows.find((r) => r.id === 'exchange')!;
    expect(ex.statusText).toBe('지금 기준으로는 어려워요');
    expect(ex.facts).toContainEqual({ label: '인정 학점', text: '학기당 최대 18' });
    expect(vm.rows.find((r) => r.id === 'disney')!.facts.find((f) => f.label === '인정 학점')!.text).toBe('국제교류 페이지: 본교 12학점(전공·일반선택 비중은 전공이 결정) / 학업이수가이드: 교양 12(P/N) + 전공 최대 9');
    expect(vm.others.map((x) => x.name)).toContain('WFK 청년봉사단(대학사회봉사협의회)');
    expect(vm.others).toHaveLength(11);
  });
});
