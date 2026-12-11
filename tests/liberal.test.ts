// 교양 세부 요건(학번별 실제 값, common.json liberalRules). 기대값은 학업이수가이드(2026-1) 표와 가상 학생 기록을 손으로 센 값이다.
// 영역 학점: 24학번 이후 교양필수 13 + 선택필수교양 4개 영역 15학점 + 자율선택 3 = 31, 19~23학번 교양필수 8~10 + 3개 영역 + 자율 = 28.
import { describe, expect, it } from 'vitest';
import { collegeOf } from '../src/lib/curriculum/directory';
import { StudentSchema } from '../src/lib/curriculum/schema';
import { areaAt, assess, liberalDetailOf, liberalRulesFor, offeringSemester } from '../src/lib/engine';
import { buildLiberalViewModel } from '../src/features/status/viewModel';
import { checkRoadmap, courseOptions, draftPlan, isOffered } from '../src/lib/roadmap';
import { choi, cur, han, kim, lee, park, roadmapFor, withStudent } from './fixtures';

const rulesOf = (year: number) => cur.commons.find((c) => c.years.from <= year && (c.years.to === undefined || year <= c.years.to))!.liberalRules!;
const detail = (s: typeof kim) => assess(s, cur).report.liberalDetail!;

describe('학번별 판', () => {
  it('16 / 17~18 / 19~23 / 24 이후로 나누고, 교양 최소 학점은 24 · 22 · 28 · 31', () => {
    expect(cur.commons.map((c) => [c.id, c.years, c.liberalArtsCredits, c.liberalRules?.label])).toEqual([
      ['common-2016', { from: 2016, to: 2016 }, 24, '16학번'],
      ['common-2017', { from: 2017, to: 2018 }, 22, '17~18학번'],
      ['common-2019', { from: 2019, to: 2023 }, 28, '19~23학번'],
      ['common-2024', { from: 2024 }, 31, '24학번 이후'],
    ]);
    // 졸업학점 130, 비교과 800(16학번 이후, 학업이수가이드 p.16)
    expect(cur.commons.every((c) => c.totalCredits === 130 && c.extracurricular.target === 800)).toBe(true);
  });

  it('교양필수 묶음: 24 이후 5묶음 13학점, 19~23 4묶음, 17~18 8묶음 16학점, 16 6묶음 12학점', () => {
    expect(rulesOf(2024).required.map((g) => [g.label, g.credits])).toEqual([
      ['사고와 표현', 3],
      ['영어커뮤니케이션 독해·작문', 2],
      ['영어커뮤니케이션 청취·회화', 2],
      ['AI와 SW 기초', 3],
      ['한성 이마기난스', 3],
    ]);
    expect(rulesOf(2020).required).toHaveLength(4);
    expect(rulesOf(2018).required.reduce((a, g) => a + g.credits, 0)).toBe(16);
    expect(rulesOf(2016).required.reduce((a, g) => a + g.credits, 0)).toBe(12);
  });

  it('선택필수교양 영역은 시간표 표기 다섯 개: 24 이후 4개 영역·15학점, 19~23 3개 영역(학점 기준 없음), 16~18은 배분이수 없음', () => {
    const areas = ['인문학', '사회과학', '자연과학 및 정보기술', '예술과 체육', '융합교양'];
    expect(rulesOf(2024).distribution).toMatchObject({ areas, minAreas: 4, minCredits: 15 });
    expect(rulesOf(2021).distribution).toMatchObject({ areas, minAreas: 3, minCredits: null });
    expect(rulesOf(2017).distribution).toBeNull();
    expect(rulesOf(2016).distribution).toBeNull();
    expect(rulesOf(2024).areaAliases['자연과학 및 정보기술'][0]).toBe('과학기술 상상력');
  });
});

describe('가상 학생의 교양', () => {
  it('김상상(24학번): 교양필수 5묶음, 5개 영역 18학점(15 이상), 자율선택 3 → 31 / 31 모두 채움', () => {
    const d = detail(kim);
    expect(d.label).toBe('24학번 이후');
    expect(d.required.map((g) => [g.label, g.taken, g.done])).toEqual([
      ['사고와 표현', 'GEN0925', true],
      ['영어커뮤니케이션 독해·작문', 'REQ0311', true],
      ['영어커뮤니케이션 청취·회화', 'REQ0421', true],
      ['AI와 SW 기초', 'GEN0926', true],
      ['한성 이마기난스', 'GEN0924', true],
    ]);
    // 인문학 역사와 문명, 사회과학 금융과 생활·인권,NGO,세계시민사회, 자연과학 교양정보기술, 예술과 체육 대중음악, 융합교양 생활속의 인공지능
    expect(d.distribution).toMatchObject({ minAreas: 4, minCredits: 15, earnedCredits: 18, doneAreas: 5, needAreas: 0, needCredits: 0 });
    // 31 - 교양필수 13 - 영역 15(기준까지만) = 3
    expect(d.free).toEqual({ earned: 3, required: 3 });
    expect(d).toMatchObject({ gapCredits: 0, done: true, variant: null });
  });

  it('최다미(24학번): 4개 영역은 채웠지만 영역 학점이 12 / 15라 3학점 모자람', () => {
    const d = detail(choi);
    expect(d.distribution?.areas.filter((a) => !a.done).map((a) => a.name)).toEqual(['자연과학 및 정보기술']);
    expect(d.distribution).toMatchObject({ earnedCredits: 12, doneAreas: 4, needAreas: 0, needCredits: 3 });
    expect(d.free).toEqual({ earned: 0, required: 3 });
    expect(d).toMatchObject({ gapCredits: 3, done: false });
    const r = assess(choi, cur).report;
    expect(r.liberal).toEqual({ earned: 25, required: 31 });
  });

  it('박보안(25학번, 창의융합대학): 영역 학점 16(사회봉사 Ⅰ 1학점 포함), 교양 29 / 31이라 2학점(자율선택)만 남음', () => {
    const d = detail(park);
    expect(d.distribution).toMatchObject({ earnedCredits: 16, doneAreas: 5, needCredits: 0 });
    expect(d.free).toEqual({ earned: 1, required: 3 });
    expect(d.done).toBe(true);
    expect(assess(park, cur).report.liberal).toEqual({ earned: 29, required: 31 });
  });

  it('한다온(23학번): 19~23학번 판. 옛 교양필수 네 과목으로 네 묶음을 채우고, 옛 교양필수 디자인씽킹은 융합교양 영역 학점으로 인정', () => {
    const d = detail(han);
    expect(d.label).toBe('19~23학번');
    expect(d.required.map((g) => g.taken)).toEqual(['REQ0022', 'REQ0311', 'REQ0421', 'REQ0018']);
    const areas = Object.fromEntries(d.distribution!.areas.map((a) => [a.name, [a.earned, a.courses]]));
    expect(areas['융합교양']).toEqual([11, ['REQ0025', 'GEN0727', 'GEN0726', 'GEN0847']]);
    expect(areas['자연과학 및 정보기술']).toEqual([3, ['GEN0772']]);
    expect(d.distribution).toMatchObject({ minAreas: 3, minCredits: null, doneAreas: 2, needAreas: 1, needCredits: 0 });
    // 빈 영역(인문학·사회과학·예술과 체육) 가운데 가장 적은 학점: 사회봉사 Ⅰ(예술과 체육) 1학점
    expect(d.gapCredits).toBe(1);
    // 22 - 교양필수 8 - 영역 14 = 0
    expect(d.free).toEqual({ earned: 0, required: null });
    expect(assess(han, cur).report.liberal).toEqual({ earned: 22, required: 28 });
  });

  it('이새로이(26학번 신입생): 1학기에 사고와 표현·청취·회화·한성 이마기난스를 듣고, 독해·작문과 AI와 SW 기초가 남음', () => {
    const d = detail(lee);
    expect(d.required.filter((g) => !g.done).map((g) => g.label)).toEqual(['영어커뮤니케이션 독해·작문', 'AI와 SW 기초']);
    expect(d.distribution).toMatchObject({ earnedCredits: 3, doneAreas: 1, needAreas: 3, needCredits: 12 });
    // 묶음 2 + 3 = 5, 영역 12학점(빈 영역 세 개의 최소 학점 합은 12보다 작다) → 17
    expect(d.gapCredits).toBe(17);
  });
});

describe('판정 규칙', () => {
  it('한 과목은 한 묶음에만 센다: 17~18학번이 사고와 표현(GEN0925) 하나만 들으면 사고와 표현Ⅰ·Ⅱ 가운데 한 묶음만 채운다', () => {
    const rules = rulesOf(2018);
    const s = { affiliation: '사회과학부', admissionYear: 2018 };
    const run = (records: { code: string; term: string }[]) =>
      liberalDetailOf(cur, rules, s, { records, extraByArea: new Map(), liberalEarned: 0, englishExempt: false }).required.filter((g) => g.label.startsWith('사고와 표현')).map((g) => g.done);
    expect(run([{ code: 'GEN0925', term: '2024-1' }])).toEqual([true, false]);
    // 사고와 표현 + 선택필수교양 4과목 가운데 하나(논리적 사고와 토의 토론)면 두 묶음 모두
    expect(run([{ code: 'GEN0925', term: '2024-1' }, { code: 'GEN0749', term: '2024-2' }])).toEqual([true, true]);
    // 채우는 묶음 수가 가장 많아지게 배정한다: GEN0925를 먼저 Ⅰ에 넣었더라도 REQ0020(Ⅰ 전용)이 있으면 GEN0925를 Ⅱ로 옮긴다
    const two = liberalDetailOf(cur, rules, s, { records: [{ code: 'GEN0925', term: '2024-1' }, { code: 'REQ0020', term: '2024-1' }], extraByArea: new Map(), liberalEarned: 0, englishExempt: false });
    expect(two.required.filter((g) => g.label.startsWith('사고와 표현')).map((g) => g.taken)).toEqual(['REQ0020', 'GEN0925']);
  });

  it('영역은 들은 학기의 영역으로 정한다: 미술의 이해와 감상은 2023-1까지 인문학, 2024-1부터 예술과 체육. 로드맵에 계획한 과목은 가장 최근 영역', () => {
    const art = cur.catalog.get('GEN0386')!;
    expect([areaAt(art, '2022-1'), areaAt(art, '2023-2'), areaAt(art, '2024-1'), areaAt(art, '9007-1')]).toEqual(['인문학', '인문학', '예술과 체육', '예술과 체육']);
    // 시장경제의 이해(펀딩)는 2020년 한 학기만 선택필수교양(사회과학), 그 뒤로는 일반선택
    const funding = cur.catalog.get('GEN0702')!;
    expect([areaAt(funding, '2020-1'), areaAt(funding, '2025-1')]).toEqual(['사회과학', '일반선택(펀딩)']);
    // 영역 기록보다 앞 학기는 영역 없음(확인 필요로 남긴 2019년 핵심교양과 같은 경우)
    expect(areaAt(art, '2017-1')).toBeNull();
    // 판정에서도 들은 학기의 영역으로 센다(학기 값만 보는 계산이라 입학 전 학기로 시험해 본다): 2023-1에 들었으면 인문학, 2024-1이면 예술과 체육
    const took = (term: string) => detail(withStudent(choi, { records: [...choi.records, { term, code: 'GEN0386', grade: 'A0', area: 'liberal' }] })).distribution!.areas;
    expect(took('2023-1').find((a) => a.name === '인문학')?.courses).toEqual(['GEN0386', 'GEN0690']);
    expect(took('2024-1').find((a) => a.name === '예술과 체육')?.courses).toEqual(['GEN0386', 'GEN0651']);
  });

  it('상상력인재학부(2025학번부터): 한성 이마기난스 대신 창의융합 전공탐색·AI＋X 전공탐색으로 채우고, 한성 이마기난스는 일반교양으로 센다', () => {
    const rules = rulesOf(2025);
    expect(liberalRulesFor(rules, { affiliation: '상상력인재학부', admissionYear: 2024 }).variant).toBeNull();
    const imagine = { affiliation: '상상력인재학부', admissionYear: 2025 };
    const group = (code: string) => liberalDetailOf(cur, rules, imagine, { records: [{ code, term: '2025-1' }], extraByArea: new Map(), liberalEarned: 3, englishExempt: false });
    const withImaginance = group('GEN0924');
    expect(withImaginance.variant).toBe('상상력인재학부(2025학번부터)');
    expect(withImaginance.required.find((g) => g.label === '한성 이마기난스')).toMatchObject({ done: false, options: ['GEN0988', 'GEN1041'] });
    expect(withImaginance.free.earned).toBe(3);
    expect(group('GEN1041').required.find((g) => g.label === '한성 이마기난스')).toMatchObject({ done: true, taken: 'GEN1041' });
  });

  it('글로벌인재학부(외국인 유학생): 교양필수 5과목 13학점, 한국어 집중 과목군을 더한 6개 영역 가운데 3개 영역·15학점', () => {
    const { rules, variant } = liberalRulesFor(rulesOf(2024), { affiliation: '글로벌인재학부', admissionYear: 2025 });
    expect(variant?.who).toBe('글로벌인재학부(외국인 유학생)');
    expect(rules.required.map((g) => g.oneOf[0])).toEqual(['GEN0996', 'GEN0995', 'GEN0999', 'GEN1000', 'GEN0994']);
    expect(rules.required.reduce((a, g) => a + g.credits, 0)).toBe(13);
    expect(rules.distribution).toMatchObject({ minAreas: 3, minCredits: 15 });
    expect(rules.distribution?.areas).toContain('한국어 집중 과목군');
  });

  it('영어 우수자 면제: 영어커뮤니케이션 두 묶음을 면제하지만 교양 31학점은 그대로', () => {
    const exempt = withStudent(kim, { englishExempt: true, records: kim.records.filter((r) => r.code !== 'REQ0311' && r.code !== 'REQ0421') });
    const r = assess(exempt, cur).report;
    expect(r.liberalDetail?.required.filter((g) => g.exempt).map((g) => g.label)).toEqual(['영어커뮤니케이션 독해·작문', '영어커뮤니케이션 청취·회화']);
    expect(r.liberalDetail?.done).toBe(true);
    expect(r.liberal).toEqual({ earned: 27, required: 31 });
    // 면제를 고르지 않으면 두 묶음 4학점이 모자람
    expect(assess(withStudent(exempt, { englishExempt: false }), cur).report.liberalDetail?.gapCredits).toBe(4);
  });

  it('교양필수를 빠뜨리면 그 묶음 학점만큼 더 들어야 한다(김상상이 사고와 표현을 듣지 않았다면 3학점)', () => {
    const r = assess(withStudent(kim, { records: kim.records.filter((x) => x.code !== 'GEN0925') }), cur).report;
    expect(r.liberalDetail?.required.filter((g) => !g.done).map((g) => g.label)).toEqual(['사고와 표현']);
    expect(r.liberalDetail?.gapCredits).toBe(3);
    expect(r.liberal).toEqual({ earned: 28, required: 31 });
  });
});

describe('로드맵', () => {
  it('단과대학별 1학년 교양필수 학기: 인문·사회·디자인은 1학기에 사고와 표현, IT·창의융합은 1학기에 독해·작문과 AI와 SW 기초', () => {
    const rules = rulesOf(2026);
    expect(offeringSemester(rules, '크리에이티브인문예술대학', 'GEN0925')).toBe(1);
    expect(offeringSemester(rules, '크리에이티브인문예술대학', 'REQ0311')).toBe(2);
    expect(offeringSemester(rules, 'IT공과대학', 'REQ0311')).toBe(1);
    expect(offeringSemester(rules, 'IT공과대학', 'GEN0924')).toBe(2);
    expect(offeringSemester(rules, null, 'GEN0925')).toBeNull();
    expect([collegeOf(lee), collegeOf(park), collegeOf(han), collegeOf(choi)]).toEqual(['크리에이티브인문예술대학', '창의융합대학', 'IT공과대학', '디자인대학']);
  });

  it('신입생 초안: 이새로이(크리에이티브인문예술대학)는 남은 독해·작문과 AI와 SW 기초를 1학년 2학기에 넣고, 영역 학점 칸을 채워 졸업요건을 채운다', () => {
    const draft = draftPlan(lee, cur);
    const term2 = draft.terms.find((t) => t.term === 2)!.items.flatMap((i) => (i.kind === 'course' ? [i.code] : []));
    expect(term2).toEqual(expect.arrayContaining(['REQ0311', 'GEN0926']));
    const check = checkRoadmap(lee, roadmapFor(lee, draft.terms), cur);
    expect(check.projected?.report.liberalDetail?.done).toBe(true);
    expect(check).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });

  it('영역 학점이 모자라면(최다미 12 / 15) 초안이 빈 영역 칸을 넣어 채운다', () => {
    const draft = draftPlan(choi, cur);
    const slots = draft.terms.flatMap((t) => t.items).filter((i) => i.kind === 'credits' && i.liberalArea);
    expect(slots).toEqual([{ kind: 'credits', area: 'liberal', credits: 3, liberalArea: '자연과학 및 정보기술' }]);
    expect(checkRoadmap(choi, roadmapFor(choi, draft.terms), cur)).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });

  it('지금 열리지 않는 옛 과목은 새로 고를 수 없다(사고와 표현I, 디자인씽킹)', () => {
    expect([isOffered(cur, 'REQ0001', 1), isOffered(cur, 'REQ0025', 2), isOffered(cur, 'GEN0925', 1)]).toEqual([false, false, true]);
    const options = courseOptions(choi, roadmapFor(choi), 6, cur).flatMap((g) => g.options.map((o) => o.code));
    expect(options).not.toContain('REQ0025');
  });

  it('과목 고르기: 교양은 아직 채우지 못한 영역(최다미는 자연과학 및 정보기술) 과목을 맨 위에 둔다', () => {
    const liberal = courseOptions(choi, roadmapFor(choi), 6, cur).find((g) => g.area === 'liberal')!.options;
    const firstOther = liberal.findIndex((o) => !o.fillsOpenArea);
    expect(firstOther).toBeGreaterThan(0);
    expect(liberal.slice(0, firstOther).every((o) => o.liberalArea === '자연과학 및 정보기술')).toBe(true);
    expect(liberal.slice(firstOther).some((o) => o.fillsOpenArea)).toBe(false);
  });
});

describe('교양 자세히 화면 값', () => {
  it('최다미: 영역 요약 "4개 영역 중 4개, 15학점 중 12학점", 빈 영역은 학업이수가이드 표기와 들을 수 있는 과목 안내', () => {
    const vm = buildLiberalViewModel(assess(choi, cur).report, cur)!;
    expect(vm.basis).toBe('24학번 이후 기준이에요. 학번마다 교양 요건이 달라요');
    expect(vm.summary).toBe('4개 영역 중 4개, 15학점 중 12학점');
    expect(vm.todo).toBe('선택필수교양 영역 과목을 3학점 더 들어요');
    expect(vm.credits).toBe('교양 25 / 31학점');
    expect(vm.areaCredits).toEqual({ earned: 12, required: 15 });
    expect(vm.areasTitle).toBe('선택필수교양 배분이수(4개 영역 이상, 15학점 이상)');
    expect(vm.groups.map((g) => [g.label, g.status, g.taken])).toEqual([
      ['사고와 표현', '들음', '사고와 표현'],
      ['영어커뮤니케이션 독해·작문', '들음', '영어커뮤니케이션 독해/작문 Ⅱ'],
      ['영어커뮤니케이션 청취·회화', '들음', '영어커뮤니케이션 청취/회화 Ⅱ'],
      ['AI와 SW 기초', '들음', 'AI와 SW 기초'],
      ['한성 이마기난스', '들음', '한성 이마기난스'],
    ]);
    const science = vm.areas.find((a) => a.name === '자연과학 및 정보기술')!;
    expect(science.label).toBe('자연과학 및 정보기술(과학기술 상상력)');
    expect(science.done).toBe(false);
    expect(science.suggestion).toMatch(/^이 영역에서 들을 수 있는 과목 29개 · /); // 교양교과목_영역포함 CSV의 자연과학 및 정보기술 29과목
    expect(vm.areas.find((a) => a.name === '인문학')).toMatchObject({ label: '인문학(인문학적 상상력)', courses: ['신화와 상상력'], suggestion: null });
    expect(vm.free).toBe('자율선택 0 / 3학점');
  });

  it('이새로이: 남은 묶음에는 지금 열리는 인정 과목 이름을 보여 준다', () => {
    const vm = buildLiberalViewModel(assess(lee, cur).report, cur)!;
    const reading = vm.groups.find((g) => g.label === '영어커뮤니케이션 독해·작문')!;
    expect(reading).toMatchObject({ status: '남음', taken: null, options: ['영어커뮤니케이션 독해/작문 Ⅰ', '영어커뮤니케이션 독해/작문 Ⅱ', '영어커뮤니케이션 독해/작문 Ⅲ'] });
  });

  it('한다온(19~23학번): 영역 수만 판정한다는 안내와 자율선택 범위 안내', () => {
    const vm = buildLiberalViewModel(assess(han, cur).report, cur)!;
    expect(vm.notes).toEqual(['소계 7~9학점은 안내 숫자라 영역 수만 봐요']);
    expect(vm.areaCredits).toBeNull();
    expect(vm.free).toBe('자율선택 0학점 · 일반교양 및 일반선택 자율 이수');
    expect(vm.areas.find((a) => a.name === '융합교양')?.courses).toEqual(['디자인씽킹', '생활속의 인공지능', '생활속의 빅데이터', '과학기술과 인문학']);
  });
});

describe('학생 정보', () => {
  it('영어커뮤니케이션 면제는 고르지 않으면 false', () => {
    expect(StudentSchema.parse({ ...kim, englishExempt: undefined }).englishExempt).toBe(false);
  });
});
