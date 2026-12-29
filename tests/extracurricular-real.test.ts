// 학교 실제 자료로 바꾼 비교과: 변환 도구 규칙, 지금 모집 중, 한성인재인증, 자격증 포인트, 대외활동 포인트.
// 기대값은 data-sources/school/비교과프로그램의 학교 CSV를 보고 손으로 계산했다. 오늘 날짜는 테스트에서 고정한다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import programsJson from '../src/data/extracurricular/programs.json';
import { loadExCatalog, matchDesignated, programCoreName, recruitStatus, talentProgress } from '../src/lib/extracurricular';
import { ko } from '../src/content/ko';
import { certPoints, gradesInName } from '../src/lib/certifications/points';
import { loadCertCatalog } from '../src/lib/certifications';
import { buildActivitiesViewModel, buildCertificationsViewModel, buildOutsideViewModel, buildRecruitingViewModel, buildTalentViewModel, certPointsText } from '../src/features/extracurricular/viewModel';
import {
  aliasUnitsOf,
  build,
  competenciesNoteOf,
  decode,
  gradesFromSystem,
  MATCH_HEADERS,
  readAffiliations,
  TRACK_HEADERS,
  estimateCompetencies,
  idOf,
  matchRecruit,
  nameKey,
  offeredOf,
  parseCsv,
  periodOf,
  pointsOf,
  readUnits,
  typeOf,
  unitsOf,
} from '../scripts/extracurricular/import-annual.mjs';
import { buildPoints } from '../scripts/extracurricular/import-points.mjs';
import outsidePointsJson from '../src/data/extracurricular/outside-points.json';
import { cur, han, kim, lee, song } from './fixtures';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { sameData } from './baseline';

const catalog = loadExCatalog();
const SRC = join(__dirname, '..', 'data-sources', 'school', '비교과프로그램');
const records = (file: string) => {
  const [head, ...body] = parseCsv(decode(readFileSync(join(SRC, file))));
  return body.map((c) => Object.fromEntries(head.map((h, i) => [h.trim(), (c[i] ?? '').trim()])));
};
const ANNUAL = '2026_비교과프로그램_연간목록.csv';
const RECRUIT = '스마트자기관리시스템_모집중_비교과_2026-11-26.csv';
const MATCH = '연간목록_실제역량_매칭_2026-11-27.csv';
const TRACK = '트랙_상시_비교과_2026-11-26.csv';
const extraInputs = () => ({ match: records(MATCH), track: records(TRACK), affiliations: readAffiliations() });

describe('연간 목록 변환 규칙(scripts/extracurricular/import-annual.mts)', () => {
  it('가운뎃점은 앱의 유형 표기로, 학기 표기는 offered로(하계 → 1학기, 동계 → 2학기, 미정·상시는 확인 필요)', () => {
    expect(typeOf('특강·워크숍')).toBe('특강ㆍ워크숍');
    expect(['1학기', '2학기', '1,2학기', '하계방학', '동계방학', '하계/동계방학'].map((l) => offeredOf(l).offered)).toEqual([[1], [2], [1, 2], [1], [2], [1, 2]]);
    expect(offeredOf('미정')).toEqual({ offered: [1, 2], unverified: true });
    expect(offeredOf('상시')).toEqual({ offered: [1, 2], unverified: true });
    expect(() => offeredOf('겨울')).toThrow(/모르는 학기/);
  });

  it('범위 포인트는 최솟값과 범위 표기', () => {
    expect(pointsOf('30')).toEqual({ points: 30 });
    expect(pointsOf('10~50')).toEqual({ points: 10, pointsNote: '10~50' });
  });

  it('id는 운영부서와 이름으로 만들어 다시 돌려도 같다', () => {
    expect(idOf('교수학습센터', '2026학년도 학습컨설팅')).toBe('p26-f0c64a27');
    expect(idOf('교수학습센터', '2026학년도 학습컨설팅')).toBe(idOf(' 교수학습센터', '2026학년도 학습컨설팅 '));
  });

  it('프로그램명에 트랙 이름이 있으면 단위를 잇는다(핵심 이름 + 트랙이 함께 있어도)', () => {
    const units = readUnits();
    // 57개 단위를 넣은 뒤: 금융·데이터분석트랙(track-sclscn-5290), 사이버보안트랙(track-engineering-4980)도 이어진다
    expect(unitsOf('2026학년도 2학기 기업경제분석/금융데이터분석 경제금융투자트랙 연합 학술워크샵', units)).toEqual(['track-biz-econ', 'track-econ-fin', 'track-sclscn-5290']);
    expect(unitsOf('2026학년도 융합보안학과·사이버보안트랙 코딩캠프', units)).toEqual(['dept-convergence-security', 'track-engineering-4980']);
    expect(unitsOf('빅데이터 분석 특강', units)).toEqual([]);
  });

  it('핵심 이름은 다른 단위의 이름 전체 안에서는 찾지 않고, "전공"도 종류 낱말로 본다', () => {
    const units = readUnits();
    // "뷰티디자인매니지먼트학과" 안의 "뷰티디자인"으로 뷰티디자인학과(dept-futureplus-739)를 잇지 않는다
    expect(unitsOf('2026 뷰티디자인매니지먼트학과 MT', units)).toEqual(['dept-design-5182']);
    // "동양화·서양화전공": 동양화 + 전공
    expect(unitsOf('2026학년도 동양화·서양화전공 졸업전시회', units)).toEqual(['dept-hmnart-5650', 'dept-hmnart-5657']);
  });

  it('모집 목록에 없는 프로그램의 역량은 이름 → 유형 → 영역 순서로 세 개까지 추정한다', () => {
    // 이름: 봉사 → 글로벌 시민의식. 유형 봉사 → 글로벌 시민의식, 영역 학습역량강화 → 자기관리
    expect(estimateCompetencies('2026 사회봉사단 H.U.V', '봉사', '학습역량강화')).toEqual(['self-management', 'global-citizenship']);
    // 아무 규칙에도 안 걸리면 자기관리
    expect(estimateCompetencies('행사', '현장체험활동', '')).toEqual(['self-management']);
  });

  it('모집 목록 이름 맞추기: 연도·학기 앞머리와 기호를 떼고, 여럿이면 방학·학기가 맞는 것', () => {
    expect(nameKey('2026학년도 2학기 OcO(오시오, Open course On)')).toBe(nameKey('OcO(오시오, Open course On)'));
    expect(nameKey('26-2 지역사회봉사활동')).toBe(nameKey('2026 지역사회봉사활동'));
    expect(nameKey('2026학년도 동계 한성영어캠프')).toBe(nameKey('2026학년도 한성영어캠프'));
    const cands = [
      { id: 'a', name: '2026 내외국인 표현능력 상담', semesterLabel: '1,2학기' },
      { id: 'b', name: '2026-여름 내외국인 표현능력 상담', semesterLabel: '하계방학' },
      { id: 'c', name: '2026-겨울 내외국인 표현능력 상담', semesterLabel: '동계방학' },
    ];
    expect(matchRecruit('2026학년도 2학기 내외국인 표현능력 상담', cands)).toBe('a');
    expect(matchRecruit('2026-겨울 내외국인 표현능력 상담', cands)).toBe('c');
    expect(matchRecruit('없는 프로그램', cands)).toBeNull();
  });

  it('신청·운영 기간 읽기(시간만 있으면 하루)', () => {
    expect(periodOf('2026.10.02(Fri) ~ 2026.11.27(Fri)')).toEqual({ from: '2026-10-02', to: '2026-11-27' });
    expect(periodOf('2026.11.27(Fri) 15:00 ~ 17:00')).toEqual({ from: '2026-11-27', to: '2026-11-27' });
  });

  it.runIf(sameData)('저장소의 학교 CSV(연간 목록, 모집 목록, 실제역량 매칭, 트랙 상시)를 다시 변환하면 programs.json과 같다', () => {
    const { programs, recruiting, warnings } = build(records(ANNUAL), records(RECRUIT), readUnits(), '2026-11-26', extraInputs());
    expect(programs).toEqual(programsJson.programs);
    expect(recruiting).toEqual(programsJson.recruiting.items);
    // 매칭 CSV는 연간 목록 325줄과 하나씩 맞는다(남거나 빠진 줄이 없다)
    expect(warnings.filter((w) => w.includes('매칭 CSV'))).toEqual([]);
  });

  it('배점표 CSV를 다시 변환하면 outside-points.json과 같다', () => {
    expect(buildPoints(readFileSync(join(SRC, '교외비교과_배점표_2025-12-02.csv'), 'utf8'))).toEqual(outsidePointsJson.rows);
  });
});

describe('실제 핵심역량(스마트자기관리시스템 상세 페이지 매칭 CSV)', () => {
  const units = readUnits();
  const annualRow = (name: string, points = '20') => ({ 영역: '학습역량강화', 운영부서: '교수학습센터', 프로그램명: name, 중분류: '특강·워크숍', 학기: '1학기', 포인트: points, 기타: '' });
  const matchRow = (name: string, over: Partial<Record<string, string>> = {}) => ({
    운영부서: '교수학습센터',
    프로그램명: name,
    실제핵심역량: '창의력·글로벌 소통능력',
    기준연도: '2026',
    '인재인증(시스템)': 'N',
    '학년(시스템)': '전체 학년/전체 성별',
    맞춘방법: '이름 같음',
    ...over,
  });
  const recruitRow = (name: string) => ({
    프로그램번호: '1',
    프로그램명: name,
    운영부서: '교수학습센터',
    비교과포인트: '20',
    신청단위: '개인',
    신청기간: '2026.11.01(Sun) ~ 2026.11.30(Mon)',
    운영기간: '2026.12.01(Tue) ~ 2026.12.01(Tue)',
    핵심역량: '자기관리능력',
    분류: '학습역량강화 특강·워크숍',
    인재인증: 'N',
    상세주소: 'https://hsportal.hansung.ac.kr/ko/program/all/view/1',
  });

  it('매칭 CSV: 연간 목록 325줄과 같은 순서, 머리글이 있고 운영부서는 1번에서 고친 값', () => {
    const rows = records(MATCH);
    const annual = records(ANNUAL);
    expect(rows).toHaveLength(325);
    expect(MATCH_HEADERS.every((h) => h in rows[0])).toBe(true);
    expect(rows.map((r) => `${r['운영부서']}|${r['프로그램명']}`)).toEqual(annual.map((r) => `${r['운영부서']}|${r['프로그램명']}`));
    expect(TRACK_HEADERS.every((h) => h in records(TRACK)[0])).toBe(true);
  });

  it('우선순위: 모집 목록 > 매칭 CSV > HDH 추정', () => {
    const name = '2026 테스트 특강';
    const both = build([annualRow(name)], [recruitRow(name)], units, '2026-11-26', { match: [matchRow(name)] }).programs[0];
    expect(both.competencies).toEqual(['self-management']);
    expect(both._unverified).toBeUndefined();
    const matched = build([annualRow(name)], [], units, null, { match: [matchRow(name)] }).programs[0];
    expect(matched.competencies).toEqual(['creativity', 'global-communication']);
    expect(matched._unverified).toBeUndefined();
    // 못 찾은 줄, 역량 지수가 0이라 역량이 빈 줄은 추정으로 남는다
    const notFound = build([annualRow(name)], [], units, null, { match: [matchRow(name, { 맞춘방법: '못 찾음(이름이 비슷한 다른 프로그램만 있음)' })] }).programs[0];
    expect(notFound._unverified).toEqual(['competencies']);
    const zero = build([annualRow(name)], [], units, null, { match: [matchRow(name, { 실제핵심역량: '', 맞춘방법: '이름 같음 / 학교 역량 지수 0' })] }).programs[0];
    expect(zero._unverified).toEqual(['competencies']);
  });

  it('운영부서·이름이 같은 두 줄은 매칭 CSV도 순서대로 하나씩 쓴다(2026년 한성현장실습(국내) 100점·50점)', () => {
    const name = '2026년 한성현장실습(국내)';
    const [a, b] = build([annualRow(name, '100'), annualRow(name, '50')], [], units, null, {
      match: [matchRow(name, { 실제핵심역량: '창의력' }), matchRow(name, { 실제핵심역량: '융합능력' })],
    }).programs;
    expect([a.id.endsWith('-2'), a.competencies, b.id.endsWith('-2'), b.competencies]).toEqual([false, ['creativity'], true, ['convergence']]);
    // 실제 목록: 두 줄 모두 스마트자기관리시스템 역량(융합·자기관리·대인관계)
    const real = catalog.programs.filter((p) => p.name === name);
    expect(real.map((p) => [p.points, p.competencies, p._unverified])).toEqual([
      [100, ['convergence', 'self-management', 'interpersonal'], undefined],
      [50, ['convergence', 'self-management', 'interpersonal'], undefined],
    ]);
  });

  it('competenciesNote: 전년도(2025) 운영분, 비슷한 이름·다른 학기 운영분이면 남긴다', () => {
    expect(competenciesNoteOf('이름 같음', '2026')).toBeUndefined();
    expect(competenciesNoteOf('이름 같음 / 전년도(2025) 운영분', '2025')).toBe('2025학년도 운영분 기준');
    expect(competenciesNoteOf('비슷한 이름+운영부서 같음(0.86)', '2026')).toBe('같은 프로그램의 다른 운영분 기준');
    expect(competenciesNoteOf('이름 같음 / 다른 학기 운영분', '2026')).toBe('같은 프로그램의 다른 운영분 기준');
    expect(competenciesNoteOf('비슷한 이름+운영부서 같음(0.93) / 전년도(2025) 운영분', '2025')).toBe('같은 프로그램의 다른 운영분 기준 · 2025학년도 운영분 기준');
    const p = build([annualRow('x')], [], units, null, { match: [matchRow('x', { 기준연도: '2025', 맞춘방법: '이름 같음 / 전년도(2025) 운영분' })] }).programs[0];
    expect(p.competenciesNote).toBe('2025학년도 운영분 기준');
    // 모집 목록 값이 있으면 메모를 지운다(올해 값)
    const r = build([annualRow('x')], [recruitRow('x')], units, '2026-11-26', { match: [matchRow('x', { 기준연도: '2025', 맞춘방법: '이름 같음 / 전년도(2025) 운영분' })] }).programs[0];
    expect(r.competenciesNote).toBeUndefined();
  });

  it.runIf(sameData)('실제 목록: 역량 추정 49개(못 찾음 47 + 역량 지수 0 두 개), 2026 운영분 164개, 전년도 운영분 100개', () => {
    const annual = catalog.programs.filter((p) => !p.source);
    expect(annual.filter((p) => p._unverified?.includes('competencies'))).toHaveLength(49);
    expect(annual.filter((p) => p.competenciesNote?.includes('2025학년도'))).toHaveLength(100);
    expect(annual.filter((p) => !p.url && !p._unverified?.includes('competencies') && !p.competenciesNote?.includes('2025학년도'))).toHaveLength(164);
  });

  it('전년도 운영분 표시: 추천 카드에 작은 글씨로 "핵심역량은 2025학년도 운영분 기준이에요"', () => {
    expect(ko.extracurricular.competenciesNote('2025학년도 운영분 기준')).toBe('핵심역량은 2025학년도 운영분 기준이에요');
  });

  it('인재인증(시스템) Y면 certified', () => {
    const p = build([annualRow('x')], [], units, null, { match: [matchRow('x', { '인재인증(시스템)': 'Y' })] }).programs[0];
    expect(p.certified).toBe(true);
    const yes = records(MATCH).filter((m) => m['인재인증(시스템)'] === 'Y' && !m['맞춘방법'].startsWith('못 찾음'));
    for (const m of yes) expect(catalog.programs.some((p) => p.name === m['프로그램명'] && p.department === m['운영부서'] && p.certified), m['프로그램명']).toBe(true);
  });

  it('학년(시스템): "전체 학년"이 아니면 그 범위(여럿이면 가장 넓게), 그러면 학년 확인 필요를 뗀다', () => {
    expect(gradesFromSystem('전체 학년/전체 성별')).toBeNull();
    expect(gradesFromSystem('')).toBeNull();
    expect(gradesFromSystem('1학년/전체 성별')).toEqual({ from: 1, to: 1 });
    expect(gradesFromSystem('3학년, 4학년이상/전체 성별')).toEqual({ from: 3, to: 4 });
    expect(gradesFromSystem('4학년이상/전체 성별')).toEqual({ from: 4, to: 4 });
    expect(gradesFromSystem('1학년, 2학년, 3학년/전체 성별')).toEqual({ from: 1, to: 3 });
    expect(gradesFromSystem('3학년, 4학년이상/전체 성별 | 전체 학년/전체 성별')).toEqual({ from: 1, to: 4 });
    // 기타 칸 "신입생"(1학년, 확인 필요)인데 시스템이 1학년이면 확인 필요를 뗀다
    const row = { ...annualRow('x'), 기타: '신입생' };
    const fresh = build([row], [], units, null, { match: [matchRow('x', { '학년(시스템)': '1학년/전체 성별' })] }).programs[0];
    expect([fresh.grades, fresh._unverified]).toEqual([{ from: 1, to: 1 }, undefined]);
    expect(catalog.programs.find((p) => p.name === '2026-1 이런 수학 처음이지')?.grades).toEqual({ from: 1, to: 3 });
  });
});

describe('트랙 연결과 트랙 상시 프로그램', () => {
  const units = readUnits();
  const known = new Set(units.map((u) => u.id));
  const affiliations = readAffiliations();
  const alias = (name: string) => aliasUnitsOf(name, [], affiliations, known);

  it('학부 이름이면 그 학부 단위를 모두, 별칭(옛 학과 이름·줄임말)도 잇는다(HDH 추정)', () => {
    expect(alias('2026학년도 컴퓨터공학부 코딩라운지')).toEqual(['track-engineering-4889', 'track-bigdata', 'track-engineering-4903', 'track-engineering-4910']);
    expect(alias('2026 경제학과 관련트랙 MT')).toEqual(['track-biz-econ', 'track-econ-fin']);
    expect(alias('융합보안 진로 특강')).toEqual(['dept-convergence-security']);
    expect(alias('빅데이터 분석 특강')).toEqual([]);
    // 이름으로 이미 한 단위가 이어졌으면 그 묶음을 더하지 않는다(한국무용전공만)
    expect(aliasUnitsOf('2026-1학기 예술학부 한국무용전공 쇼케이스', ['dept-hmnart-5664'], affiliations, known)).toEqual([]);
    expect(alias('2026 예술학부 무용전공 H-Dance Festa')).toEqual(['dept-hmnart-5664', 'dept-hmnart-5671', 'dept-hmnart-5678']);
  });

  it('학부·학과 이름으로 이은 프로그램은 확인 필요(units)', () => {
    const p = catalog.programs.find((x) => x.name === '2026 경제학과 관련트랙 MT')!;
    expect(p.units).toEqual(['track-biz-econ', 'track-econ-fin']);
    expect(p._unverified).toContain('units');
    const coding = catalog.programs.find((x) => x.name === '2026학년도 컴퓨터공학부 코딩라운지')!;
    expect(coding.units).toContain('track-bigdata');
  });

  it('트랙 상시 프로그램: 기업ㆍ경제분석 3, 경제금융투자 3(복사로 보여 확인 필요), 빅데이터 5. 융합보안 진로탐색 워크숍은 포인트가 없어 넣지 않는다', () => {
    const track = catalog.programs.filter((p) => p.source);
    const count = (u: string) => track.filter((p) => p.units.includes(u)).length;
    expect([count('track-biz-econ'), count('track-econ-fin'), count('track-bigdata')]).toEqual([3, 3, 5]);
    expect(track.every((p) => p.offered.join() === '1,2' && p._unverified?.includes('offered') && p._unverified.includes('competencies'))).toBe(true);
    expect(track.filter((p) => p._unverified?.includes('copied')).map((p) => p.units[0])).toEqual(['track-econ-fin', 'track-econ-fin', 'track-econ-fin']);
    expect(catalog.programs.some((p) => p.name.includes('융합보안학과 진로탐색 워크숍'))).toBe(false);
    // 시간 구간 포인트: points는 0보다 큰 가장 낮은 값, 구간은 pointsNote·note
    const tutoring = track.find((p) => p.name === '빅데이터트랙 프로그래밍 튜터링')!;
    expect(tutoring).toMatchObject({ points: 15, pointsNote: '15~30', source: 'https://hansung.ac.kr/Engineering/4898/subview.do' });
    expect(tutoring.note).toContain('16~27시간 팀원 15·팀장 20');
    expect(track.find((p) => p.name === '빅데이터트랙 학부전공 튜터링')).toMatchObject({ points: 30, pointsNote: '30~50' });
  });
});

describe('지금 모집 중(오늘 날짜는 인자)', () => {
  it('신청 시작 전, 기간 안(마감일 당일 포함), 마감 뒤', () => {
    const p = { from: '2026-12-01', to: '2026-12-05' };
    expect(recruitStatus(p, '2026-11-26')).toEqual({ kind: 'upcoming', daysUntil: 5 });
    expect(recruitStatus(p, '2026-12-01')).toEqual({ kind: 'open', daysLeft: 4 });
    expect(recruitStatus(p, '2026-12-05')).toEqual({ kind: 'open', daysLeft: 0 });
    expect(recruitStatus(p, '2026-12-06')).toEqual({ kind: 'closed' });
  });

  it.runIf(sameData)('2026-11-26: 33개 가운데 외국인 유학생 상담을 뺀 32개, 마감이 가까운 순(11.27 마감 D-1이 먼저, 02.28 마감 D-94가 마지막)', () => {
    const vm = buildRecruitingViewModel('2026-11-26', catalog);
    expect(vm.items).toHaveLength(32);
    expect(vm.items.some((i) => i.name.includes('유학생'))).toBe(false);
    expect(vm.items[0]).toMatchObject({ no: '14089', deadline: '마감까지 1일', urgent: true });
    expect(vm.items.at(-1)).toMatchObject({ no: '14205', deadline: '마감까지 94일', urgent: false });
    expect(vm.basis).toBe('2026.11.26 목록 · 최신은 스마트자기관리시스템');
    expect(vm.listUrl).toBe('https://hsportal.hansung.ac.kr/ko/program/all');
    expect(vm.empty).toBeNull();
  });

  it.runIf(sameData)('2026-11-28: 11.27 마감 5개가 빠져 27개. 2027-03-01: 남은 것이 없다', () => {
    expect(buildRecruitingViewModel('2026-11-28', catalog).items).toHaveLength(27);
    const later = buildRecruitingViewModel('2027-03-01', catalog);
    expect(later.items).toEqual([]);
    expect(later.empty).toBe('2026.11.26 목록 가운데 지금 신청할 수 있는 프로그램이 없어요');
  });

  it.runIf(sameData)('카드 한 줄: 포인트·신청 단위·운영부서, 운영 기간, 인재인증', () => {
    const tedi = buildRecruitingViewModel('2026-11-26', catalog).items.find((i) => i.no === '14238')!;
    expect(tedi).toMatchObject({ meta: '50점 · 개인 · 행정부서 교육혁신처', run: '운영 12월 30일~1월 22일', certified: true, deadline: '마감까지 31일' });
  });
});

describe('한성인재인증(영역별 비교과 250포인트 + 지정 프로그램 2개)', () => {
  it('가이드북 p.11~13의 영역별 지정 프로그램: 창의융합 15개, 공동체 15개, 글로벌 12개', () => {
    expect(catalog.talent.areas.map((a) => [a.id, a.title, a.programs.length])).toEqual([
      ['creative-convergence', '창의적 전문인', 15],
      ['community', '포용적 사회인', 15],
      ['global', '열린 세계인', 12],
    ]);
    expect(catalog.talent.minGpa).toBe(3);
  });

  it('이름 맞추기: [말머리]·괄호·연도·학기·차수·회차를 떼고 맞춘다. 같지 않으면 지정 이름을 품은 것 가운데 가장 긴 것', () => {
    expect(programCoreName('[인재인증] 2026 제21회 한성인 글쓰기 대회')).toBe('한성인글쓰기대회');
    expect(programCoreName('2026년 2학기 현직자(졸업생) 직무 토크 콘서트')).toBe(programCoreName('현직자 직무 토크콘서트'));
    expect(programCoreName('2026-1 문학문화콘텐츠학과 특강')).toBe('문학문화콘텐츠학과특강');
    expect(programCoreName('26-2 지역사회봉사활동')).toBe('지역사회봉사활동');
    expect(programCoreName('2026학년도 기업경제분석트랙 개강총회')).toBe('기업경제분석트랙개강총회');
    const community = catalog.talent.areas.find((a) => a.id === 'community')!.programs.map((p) => p.name);
    expect(matchDesignated('2026학년도 한성튜터링', community)).toBe('한성튜터링');
    expect(matchDesignated('2026 사회봉사단 H.U.V', community)).toBe('사회봉사단');
    expect(matchDesignated('2026-겨울 내외국인 표현능력 상담', community)).toBe('표현능력상담');
    expect(matchDesignated('[인재인증] 2026 온라인 신입생 오리엔테이션', community)).toBe('신입생오리엔테이션');
    // 독서클럽과 독서클럽 발표대회가 둘 다 있으면 더 긴 이름
    expect(matchDesignated('2026 독서클럽 발표대회', community)).toBe('독서클럽 발표대회');
    expect(matchDesignated('[인재인증] 2026 독서클럽', community)).toBe('독서클럽');
    // 보기만 하는 방청·평가단은 세지 않는다
    expect(matchDesignated('2026 HS 한성인의 도전이야기 학생평가단', community)).toBeNull();
    expect(matchDesignated('2026 전공트랙 진로 설명회', community)).toBeNull();
    const creative = catalog.talent.areas.find((a) => a.id === 'creative-convergence')!.programs.map((p) => p.name);
    expect(matchDesignated('2026 제20회 한성인 프레젠테이션 대회 방청', creative)).toBeNull();
    expect(matchDesignated('2026 제20회 한성인 프레젠테이션 대회', creative)).toBe('한성인프레젠테이션대회');
  });

  it('같은 지정 프로그램을 두 번 마쳐도 하나로 센다', () => {
    const twice = { ...kim, completedPrograms: catalog.programs.filter((p) => /현직자\(졸업생\) 직무 토크 콘서트/.test(p.name)).map((p) => p.id) };
    expect(twice.completedPrograms).toHaveLength(2);
    expect(talentProgress(twice, catalog).find((a) => a.id === 'creative-convergence')).toMatchObject({ programs: 1, matched: ['현직자 직무 토크콘서트'] });
  });

  it('김상상(손 계산): 창의융합 140+120=260·지정 프로그램 0개 / 공동체 110+90=200·한성튜터링 1개 / 글로벌 40+20=60·0개', () => {
    // 마친 프로그램: 전공트랙 진로 설명회, 개강총회, 리서치 경진 대회, 한성튜터링 → 지정 프로그램은 한성튜터링(공동체)뿐
    expect(talentProgress(kim, catalog).map((a) => [a.id, a.points, a.programs, a.done])).toEqual([
      ['creative-convergence', 260, 0, false],
      ['community', 200, 1, false],
      ['global', 60, 0, false],
    ]);
    const vm = buildTalentViewModel(kim, catalog);
    expect(vm.areas.map((a) => `${a.label} | ${a.pointsText} | ${a.programsText} | ${a.status}`)).toEqual([
      '창의융합 영역(창의력+융합능력) | 비교과 260 / 250점 | 프로그램 0 / 2개 | 프로그램 2개 더 필요해요',
      '공동체 영역(자기관리 능력+대인관계능력) | 비교과 200 / 250점 | 프로그램 1 / 2개 | 50점, 프로그램 1개 더 필요해요',
      '글로벌 영역(글로벌소통능력+글로벌 시민의식) | 비교과 60 / 250점 | 프로그램 0 / 2개 | 190점, 프로그램 2개 더 필요해요',
    ]);
    expect(vm.areas.map((a) => a.matched)).toEqual([null, '인정되는 프로그램: 한성튜터링', null]);
    expect(vm.areas[0].courses).toBe('교과: 교양 AI와 SW 기초, 한성 이마기난스, 전공 캡스톤디자인 또는 종합설계, 평점 3.0 이상');
    expect(vm.areas[2].courses).toContain('영어커뮤니케이션(독해/작문), 영어커뮤니케이션(청취/회화)');
    expect(vm.areas[1].designated.startsWith('이 영역 프로그램: 신입생오리엔테이션, 진로멘토링')).toBe(true);
    expect(vm.rule).toBe('영역마다 250포인트 + 영역 프로그램 2개 이상 · 교과 조건도 함께');
    expect(vm.source.url).toBe('https://www.hansung.ac.kr/css/2640/subview.do');
  });

  it('이새로이: 신입생 오리엔테이션(자기관리) 하나 → 공동체 프로그램 1개', () => {
    expect(talentProgress(lee, catalog).map((a) => [a.id, a.points, a.programs])).toEqual([
      ['creative-convergence', 50, 0],
      ['community', 40, 1],
      ['global', 0, 0],
    ]);
  });

  it('한성도전장학금: 7학기 차 이내(김상상 다음 학기 6학기 차 → 대상)', () => {
    expect(buildTalentViewModel(kim, catalog).scholarship.status).toBe('다음 학기는 6학기 차라 대상이에요');
    expect(buildTalentViewModel({ ...kim, completedTerms: 7 }, catalog).scholarship.status).toBe('다음 학기는 8학기 차라 대상이 아니에요');
  });
});

describe('자격증 비교과 포인트(교외 비교과 배점표 2025-12-02)', () => {
  const pts = (name: string, kind: Parameters<typeof certPoints>[0]['kind']) => certPoints({ name, kind });

  it('국가기술자격: 이름의 등급(기술사 100, 기사 50, 산업기사 40, 기능사 30), 서비스 분야는 급', () => {
    expect(pts('기계기술사', 'national-technical')).toEqual({ kind: 'fixed', points: 100, upToGrade: false });
    expect(pts('정보보안기사', 'national-technical')).toEqual({ kind: 'fixed', points: 50, upToGrade: false });
    expect(pts('정보보안산업기사', 'national-technical')).toEqual({ kind: 'fixed', points: 40, upToGrade: false });
    expect(pts('컴퓨터그래픽기능사', 'national-technical')).toEqual({ kind: 'fixed', points: 30, upToGrade: false });
    expect(pts('사회조사분석사(1급·2급)', 'national-technical')).toEqual({ kind: 'by-grade', grades: [{ grade: '1급', points: 50 }, { grade: '2급', points: 40 }] });
    // 등급을 이름으로 알 수 없으면 확인 필요
    expect(pts('컴퓨터활용능력', 'national-technical')).toEqual({ kind: 'unknown' });
    expect(pts('멀티미디어콘텐츠제작전문가', 'national-technical')).toEqual({ kind: 'unknown' });
  });

  it('국가전문·국가공인·등록민간·국제: 급이 있으면 그 급, 없으면 "1급 또는 단일등급" 값을 최대로', () => {
    expect(pts('공인회계사', 'national-professional')).toEqual({ kind: 'fixed', points: 100, upToGrade: true });
    expect(pts('2급 정사서', 'national-professional')).toEqual({ kind: 'fixed', points: 80, upToGrade: false });
    expect(pts('전산세무 1급·2급', 'national-accredited')).toEqual({ kind: 'by-grade', grades: [{ grade: '1급', points: 50 }, { grade: '2급', points: 30 }] });
    expect(pts('마케팅 통계분석가 2급', 'private')).toEqual({ kind: 'fixed', points: 20, upToGrade: false });
    expect(pts('CFA(Chartered Financial Analyst)', 'international')).toEqual({ kind: 'fixed', points: 50, upToGrade: true });
  });

  it('따로 정한 시험: MOS 과목당 10(4과목 이상 50), 한국사능력검정시험 1급 50·2급 40·3급 30', () => {
    expect(pts('Microsoft Office Specialist(MOS)', 'international')).toEqual({ kind: 'per-subject', perSubject: 10, fourPlus: 50 });
    expect(pts('한국사능력검정시험', 'national-accredited')).toEqual({
      kind: 'by-grade',
      grades: [{ grade: '1급', points: 50 }, { grade: '2급', points: 40 }, { grade: '3급', points: 30 }],
    });
    expect(gradesInName('회계관리 1급·2급')).toEqual([1, 2]);
  });

  it('카드 문구', () => {
    expect(certPointsText({ kind: 'fixed', points: 50, upToGrade: false })).toBe('비교과 50포인트');
    expect(certPointsText({ kind: 'fixed', points: 100, upToGrade: true })).toBe('비교과 최대 100포인트 · 등급 확인 필요');
    expect(certPointsText({ kind: 'by-grade', grades: [{ grade: '1급', points: 50 }, { grade: '2급', points: 30 }] })).toBe('비교과 1급 50 · 2급 30포인트');
    expect(certPointsText({ kind: 'per-subject', perSubject: 10, fourPlus: 50 })).toBe('비교과 과목당 10포인트(4과목 이상 50)');
    expect(certPointsText({ kind: 'unknown' })).toBe('포인트 확인 필요');
  });

  it('자격증 화면: 카드마다 포인트, 신청 안내 링크, 어학 표(TOPIK은 확인 필요), 기관 첫 화면이면 "기관 홈페이지"', () => {
    const vm = buildCertificationsViewModel(kim, '2026-11-26');
    expect(vm.items.length).toBeGreaterThan(0);
    expect(vm.items.every((i) => i.points.startsWith('비교과') || i.points === '포인트 확인 필요')).toBe(true);
    expect(vm.claim.url).toBe('https://hsportal.hansung.ac.kr/ko/certificate/national');
    expect(vm.claim.text).toContain('취득 학기 안에 스마트자기관리시스템 → 교외비교과활동에서 신청');
    const toeic = vm.language.rows.find((r) => r.name === 'TOEIC');
    expect(toeic).toEqual({ name: 'TOEIC', levels: '850 이상 50 · 750 이상 30 · 650 이상 10', check: false });
    expect(vm.language.rows.find((r) => r.name === 'TOPIK')?.check).toBe(true);
    // TOPIK 배점은 원문(6급 20 / 5급 10 / 4급 50) 그대로 두고 "학교 확인 필요"를 붙인다
    expect(vm.language.rows.find((r) => r.name === 'TOPIK')?.levels).toBe('6급 20 · 5급 10 · 4급 50');
    expect(ko.certifications.check).toBe('학교 확인 필요');
    // 금융투자협회 일정 페이지는 "전체일정표" 탭을 눌러야 연간 표가 보인다(2026-11-26 브라우저로 확인)
    const kofia = vm.items.filter((i) => i.issuer === '금융투자협회');
    expect(kofia.length).toBeGreaterThan(0);
    expect(kofia.every((i) => i.scheduleHint === '전체일정표 탭에서 확인')).toBe(true);
    expect(vm.items.filter((i) => i.issuer !== '금융투자협회').every((i) => i.scheduleHint === null || i.id === 'policy-analyst')).toBe(true);
    // 정책분석평가사: 자격별 구분 없는 월별 달력이라 회차는 비워 두고 안내만
    const policy = loadCertCatalog().certifications.find((c) => c.id === 'policy-analyst')!;
    expect([policy.sessions, policy.scheduleHint]).toEqual([[], 'calendar']);
    expect(ko.certifications.scheduleHint[policy.scheduleHint!]).toBe('협회 일정 달력에서 확인');
    expect(vm.language.rows.find((r) => r.name === '한국사능력검정시험')?.levels).toBe('1급 50 · 2급 40 · 3급 30');
    expect(vm.language.rule).toBe('재학 중 한 번, 성적이 오르면 한 번 더');
    const certs = loadCertCatalog();
    const home = certs.certifications.filter((c) => c.applyUrlKind === 'home');
    expect(home.length).toBeGreaterThan(0);
    // 기관 첫 화면(경로·질의 없음)은 "기관 홈페이지"로만 남는다. 변호사시험은 원서접수 사이트 첫 화면이 곧 접수 페이지
    const isRoot = (u: string) => new URL(u).pathname === '/' && new URL(u).search === '';
    expect(certs.certifications.filter((c) => c.applyUrlKind !== 'home' && isRoot(c.applyUrl)).map((c) => c.id)).toEqual(['lawyer']);
    const hanVm = buildCertificationsViewModel(han, '2026-11-26');
    for (const i of [...vm.items, ...hanVm.items]) expect(i.applyLabel).toBe(certs.certifications.find((c) => c.id === i.id)?.applyUrlKind === 'home' ? '기관 홈페이지' : '신청하기');
  });
});

describe('대외활동 칸(배점표의 공모전·대회와 그 밖의 활동)', () => {
  it('국제·전국·시도 단위 × 대상·입상·입선·참가, 서포터즈 10(학기 최대 50), 교외 봉사 1시간 5(학기 최대 50)', () => {
    const vm = buildOutsideViewModel();
    expect(vm.contest.columns).toEqual(['대상', '입상', '입선', '참가']);
    expect(vm.contest.rows).toEqual([
      { scope: '국제 단위', points: [100, 50, 30, 10] },
      { scope: '전국 단위', points: [100, 50, 30, 10] },
      { scope: '시·도(지역·단체) 단위', points: [50, 30, 20, 10] },
    ]);
    expect(vm.other).toEqual([
      '서포터즈·홍보단·기자단·해외탐방단·교육 수료는 수료증이 있으면 10포인트(전시회·공연 관람과 합쳐 학기 최대 50포인트)',
      '교외 봉사(1365·VMS)는 1시간에 5포인트, 학기 최대 50포인트',
    ]);
    expect(vm.basis).toBe('교외 비교과 배점표 2025.12.02 개정 기준');
  });
});

describe('비교과를 다 채운 학생(AL-5)', () => {
  it('송바름(815점): 한 줄로 알리고, 추천은 목표 직무와 이어진 활동만', () => {
    const v = buildActivitiesViewModel(song, buildInitialRoadmap('song', song, undefined, '2026-12-23'), cur);
    expect(v.doneLine).toBe('800점을 다 채웠어요 · 815점');
    expect(v.recommendTitle).toBe('목표 직무에 도움 되는 활동');
    expect(v.recommendations.length).toBeGreaterThan(0);
  });
  it('아직 못 채운 학생(김상상)은 예전 그대로', () => {
    const v = buildActivitiesViewModel(kim, buildInitialRoadmap('kim', kim, undefined, '2026-12-23'), cur);
    expect(v.doneLine).toBeNull();
    expect(v.recommendTitle).toBe(ko.extracurricular.recommendTitle);
  });
});
