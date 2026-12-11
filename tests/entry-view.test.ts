// 성적표 붙여넣기·온보딩 화면 값(features/entry/viewModel.ts)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { buildStudent } from '../src/lib/entry/build-student';
import { parseTranscript } from '../src/lib/entry/parse-transcript';
import { assess } from '../src/lib/engine';
import {
  admissionYears,
  affiliationOptions,
  buildSchoolCompare,
  buildTranscriptView,
  guessArea,
  programOptions,
  searchCourses,
  targetTerms,
  unitsOfAffiliation,
  welcomeText,
} from '../src/features/entry/viewModel';
import { cur, song } from './fixtures';

const TAB = readFileSync(new URL('./transcript/song-tab.txt', import.meta.url), 'utf8');
const known = (code: string) => cur.catalog.has(code);
const dir = loadDirectory();

describe('인식 결과 화면 값', () => {
  const v = buildTranscriptView(parseTranscript(TAB), known);

  it('맨 위 한 줄과 입학년도 확인 질문', () => {
    expect(v.summary).toBe('28과목 80학점을 읽었어요');
    expect(parseTranscript('홍길동 (2100000) 사회과학부').header.admissionYear).toBe(2021);
    expect(buildTranscriptView(parseTranscript('홍길동 (2100000) 사회과학부'), known).yearAsk).toBe('21학번(2021 입학)으로 볼게요. 맞나요?');
  });

  it('학기별 검산 줄: 모두 "학교 합계와 같아요"', () => {
    expect(v.terms.map((t) => [t.label, t.line, t.text])).toEqual([
      ['2021학년도 1학기', '18학점 · 평점총계 63.5', '학교 합계와 같아요'],
      ['2021학년도 2학기', '14학점 · 평점총계 51', '학교 합계와 같아요'],
      ['2022학년도 1학기', '18학점 · 평점총계 67.5', '학교 합계와 같아요'],
      ['2024학년도 2학기', '18학점 · 평점총계 69', '학교 합계와 같아요'],
      ['2026학년도 1학기', '12학점 · 평점총계 43.5', '학교 합계와 같아요'],
    ]);
    expect(v.overall).toMatchObject({ line: '80학점 · 평점총계 294.5', tone: 'ok' });
  });

  it('한 과목이 빠지면 "1과목(3학점)이 덜 읽혔어요"', () => {
    const w = buildTranscriptView(parseTranscript(TAB.replace(/^일선\t경영정보학원론.*\n/m, '')), known);
    expect(w.terms[2]).toMatchObject({ text: '1과목(3학점)이 덜 읽혔어요', tone: 'warn' });
  });

  it('과목 줄: 영역 글자와 재수강 표시', () => {
    expect(v.courses.find((c) => c.code === 'CTS0009')).toMatchObject({ name: '경영학의 이해', retake: true, category: '일선' });
    expect(v.courses.find((c) => c.code === 'GEN0686')).toMatchObject({ retake: false, area: '교양', category: '선필교' });
    expect(v.courses.find((c) => c.code === 'CTS0013')).toMatchObject({ area: '제2트랙' });
    expect(buildTranscriptView(parseTranscript(TAB), known, true).courses.find((c) => c.code === 'CTS0013')?.area).toBe('제2전공');
  });

  it('모르는 코드는 "학기:코드" 열쇠로 모은다', () => {
    const w = buildTranscriptView(parseTranscript(`2026 학년도 1 학기\n일교 어딘가의 강좌 ZZZ9999 3 A0`), known);
    expect(w.unknown).toEqual([{ key: '2026-1:ZZZ9999', term: '2026학년도 1학기', name: '어딘가의 강좌', credits: 3, code: 'ZZZ9999', grade: 'A0' }]);
  });
});

describe('학교 화면과 사이트 계산 비교(송바름)', () => {
  const p = parseTranscript(TAB);
  const s = buildStudent(p, { displayName: '나', admissionYear: 2021, affiliation: '사회과학부', college: null, program: 'convergence-1', slots: { primary: 'track-sclscn-5290', secondary: 'track-biz-econ' } });
  const report = assess(s, cur).report;
  const vm = buildSchoolCompare(p, report)!;

  it('이수구분별 합계와 이수 현황 표가 사이트 계산과 같다', () => {
    expect(vm.rows.map((r) => [r.label, r.school, r.site, r.same])).toEqual([
      ['취득 학점 합계', '80', '80', true],
      ['교양(교필·선필교·일교)', '32', '32', true],
      ['전공기초', '6', '6', true],
      ['전공필수', '6', '6', true],
      ['전공선택', '0', '0', true],
      ['일반선택', '36', '36', true],
      ['제1트랙 전공기초', '3 / (3)', '3 / (3)', true],
      ['제1트랙 전공필수', '6 / (15)', '6 / (15)', true],
      ['제1트랙 전공 소계', '9 / (39)', '9 / (39)', true],
      ['제2트랙 전공기초', '3 / (3)', '3 / (3)', true],
      ['제2트랙 전공필수', '0 / (15)', '0 / (15)', true],
      ['제2트랙 전공 소계', '3 / (39)', '3 / (39)', true],
      ['부전공 전공기초', '0 / (0)', '0 / (0)', true],
      ['부전공 전공필수', '0 / (0)', '0 / (0)', true],
      ['부전공 전공 소계', '0 / (0)', '0 / (0)', true],
      ['전공 총합계', '12 / (78)', '12 / (78)', true],
    ]);
    expect(vm.conclusion).toBe('모든 줄이 학교 화면과 같아요.');
  });

  it('다르면 어느 줄이 다른지 쓴다', () => {
    const changed = parseTranscript(TAB.replace('취득\t8\t21\t3\t6\t6\t0\t36\t80', '취득\t8\t21\t3\t6\t9\t0\t36\t83'));
    const w = buildSchoolCompare(changed, report)!;
    expect(w.allSame).toBe(false);
    expect(w.conclusion).toContain('다른 줄: 취득 학점 합계, 전공필수');
  });

  it('표가 없으면 비교하지 않는다', () => {
    expect(buildSchoolCompare(parseTranscript('2026 학년도 1 학기\n일선 정보보안개론 Y040001 3 A0'), report)).toBeNull();
  });

  it('첫 화면 알림: 성적표에서 28과목, 남은 학점 50', () => {
    expect(welcomeText(28, report)).toBe('성적표에서 28과목을 읽었어요. 남은 학점 50');
  });
});

describe('온보딩 고르기 값', () => {
  it('소속에는 사회과학부가 있고, 그 트랙에 금융·데이터분석트랙이 있다', () => {
    expect(affiliationOptions(dir, cur).map((o) => o.id)).toContain('사회과학부');
    expect(unitsOfAffiliation(dir, cur, '사회과학부').map((o) => o.id)).toEqual(expect.arrayContaining(['track-sclscn-5290', 'track-biz-econ']));
  });

  it('입학년도는 기준 연도부터 내려가고, 이수 과정마다 자리가 있다', () => {
    const years = admissionYears(cur, 2026);
    expect(years[0]).toBe(2026);
    expect(years).toContain(2021);
    expect(programOptions(cur, 2021).map((p) => [p.id, p.roles])).toEqual([
      ['convergence-1', ['primary', 'secondary']],
      ['convergence-2', ['primary', 'minor']],
      ['deep', ['primary']],
    ]);
  });

  it('과목 찾기와 수강 중 과목의 자리', () => {
    expect(searchCourses(cur, '금융통계').map((o) => o.id)).toContain('R01F002');
    expect(searchCourses(cur, '')).toEqual([]);
    expect(guessArea(cur, song, 'R01F002')).toBe('primary');
    expect(guessArea(cur, song, 'Y040004')).toBe('free');
  });

  it('목표 졸업 학기', () => {
    expect(targetTerms('2026-2', 3)).toEqual([
      { id: '2026-2', label: '2026년 2학기까지(2027년 2월 졸업)' },
      { id: '2027-1', label: '2027년 1학기까지(2027년 8월 졸업)' },
      { id: '2027-2', label: '2027년 2학기까지(2028년 2월 졸업)' },
    ]);
  });
});
