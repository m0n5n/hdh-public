// 성적표 붙여넣기 인식기(lib/entry). 고정 자료는 가상 학생 송바름(src/data/scenarios/song-bareum.json)의 기록을
// 종합정보시스템 성적 화면과 같은 모양으로 꾸민 글(tests/transcript/song-tab.txt, 이름·학번은 가짜 "홍길동 (0000000)")이다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildStudent, toCustomRecord, type Profile } from '../src/lib/entry/build-student';
import { attendedTerms, checkTotals, inferGaps, parseTranscript, sumCourses, unknownCourses } from '../src/lib/entry/parse-transcript';
import { assess } from '../src/lib/engine';
import { cur, song } from './fixtures';

const TAB = readFileSync(new URL('./transcript/song-tab.txt', import.meta.url), 'utf8');
/** 칸을 여러 칸 띄어쓰기로 바꾼 글 */
const SPACES = TAB.replace(/\t/g, '   ');
/** 칸을 한 칸 띄어쓰기로 바꾼 글(교과명 안의 띄어쓰기와 구분되지 않는다) */
const SINGLE = TAB.replace(/\t/g, ' ');
const known = (code: string) => cur.catalog.has(code);

const SONG_PROFILE: Profile = {
  displayName: song.name,
  admissionYear: 2021,
  affiliation: '사회과학부',
  college: null,
  program: 'convergence-1',
  slots: { primary: 'track-sclscn-5290', secondary: 'track-biz-econ' },
};

describe('성적표 인식: 송바름 성적표(칸이 탭)', () => {
  const p = parseTranscript(TAB);

  it('28과목 80학점, 평점총계 294.5', () => {
    expect(p.courses).toHaveLength(28);
    expect(sumCourses(p.courses)).toEqual({ attempted: 80, earned: 80, points: 294.5 });
    expect(p.ungraded).toEqual([]);
    expect(p.unreadLines).toEqual([]);
  });

  it('학기 다섯 개, 학기마다 학교 합계와 같다', () => {
    const check = checkTotals(p);
    expect(p.terms.map((t) => t.key)).toEqual(['2021-1', '2021-2', '2022-1', '2024-2', '2026-1']);
    expect(check.terms.map((t) => [t.key, t.site.earned, t.site.points, t.status])).toEqual([
      ['2021-1', 18, 63.5, 'match'],
      ['2021-2', 14, 51, 'match'],
      ['2022-1', 18, 67.5, 'match'],
      ['2024-2', 18, 69, 'match'],
      ['2026-1', 12, 43.5, 'match'],
    ]);
    expect(check.overall).toMatchObject({ status: 'match', site: { earned: 80, points: 294.5 }, school: { attempted: 80, earned: 80, points: 294.5, gpa: 3.68 } });
  });

  it('구분 → 영역: 교필·선필교·일교 교양, 일선 일반선택, 전공은 "현재 : 제n트랙"', () => {
    const byCode = new Map(p.courses.map((c) => [c.code, c]));
    expect(byCode.get('CTS0016')).toMatchObject({ category: '전기', area: 'primary', name: '경제 금융투자 이해(거시경제기초)', credits: 3, grade: 'A0', areaGuessed: false });
    expect(byCode.get('CTS0013')).toMatchObject({ area: 'secondary' });
    expect(byCode.get('R01F001')).toMatchObject({ category: '전필', area: 'primary' });
    expect(byCode.get('U122076')).toMatchObject({ category: '일교', area: 'liberal' });
    expect(byCode.get('GEN0686')).toMatchObject({ category: '선필교', area: 'liberal' });
    expect(byCode.get('Y040001')).toMatchObject({ category: '일선', area: 'free' });
  });

  it('교과명 앞 (R)은 재수강', () => {
    expect(p.courses.filter((c) => c.retake).map((c) => [c.code, c.name])).toEqual([
      ['CTS0009', '경영학의 이해'],
    ]);
  });

  it('이름·학번은 결과에 없고, 학번 앞 두 자리로 입학년도만 어림한다', () => {
    expect(JSON.stringify(p)).not.toContain('홍길동');
    expect(JSON.stringify(p)).not.toContain('0000000');
    expect(p.header).toEqual({ admissionYear: 2000, affiliation: '사회과학부', gradeYear: 3 });
    expect(parseTranscript('홍길동 (2100000) 사회과학부 3학년 재학').header.admissionYear).toBe(2021);
    expect(parseTranscript('학번: 2400000').header.admissionYear).toBe(2024);
  });

  it('이수구분별 합계 표와 개인별 교육과정 이수 현황 표를 읽는다', () => {
    expect(p.schoolCategories).toEqual({ 교필: 8, 선필교: 21, 일교: 3, 전기: 6, 전필: 6, 전선: 0, 일선: 36, 합계: 80 });
    expect(p.unitRows.map((r) => [r.slot, r.cells.map((c) => `${c.earned}/${c.required}`).join(' ')])).toEqual([
      ['primary', '3/3 6/15 9/39'],
      ['secondary', '3/3 0/15 3/39'],
      ['minor', '0/0 0/0 0/0'],
      ['total', '12/78'],
    ]);
  });

  it('송바름 과목은 모두 과목 사전에 있다', () => {
    expect(unknownCourses(p, known)).toEqual([]);
  });

  it('다닌 학기 5개, 빈 학기(휴학) 2022-2부터 4학기·2025-1부터 2학기', () => {
    expect(attendedTerms(p)).toEqual(['2021-1', '2021-2', '2022-1', '2024-2', '2026-1']);
    expect(inferGaps(p)).toEqual([
      { from: '2022-2', terms: 4 },
      { from: '2025-1', terms: 2 },
    ]);
  });
});

describe('성적표 인식: 칸 나누기가 달라도 같은 결과', () => {
  const base = parseTranscript(TAB);
  const strip = (x: ReturnType<typeof parseTranscript>) => x.courses.map((c) => ({ ...c, line: 0 }));
  it.each([
    ['여러 칸 띄어쓰기', SPACES],
    ['한 칸 띄어쓰기', SINGLE],
    ['윈도 줄바꿈(CRLF)', TAB.replace(/\n/g, '\r\n')],
  ])('%s', (_, text) => {
    const p = parseTranscript(text);
    expect(strip(p)).toEqual(strip(base));
    expect(checkTotals(p).terms.every((t) => t.status === 'match')).toBe(true);
    expect(p.schoolCategories).toEqual(base.schoolCategories);
    expect(p.unitRows).toEqual(base.unitRows);
  });

  it('줄이 섞인 경우: 메뉴 글, 빈 줄, 학기 합계가 과목보다 먼저 와도 읽는다', () => {
    const text = [
      '종합정보시스템  성적  성적조회(누적)',
      '인쇄  엑셀',
      '2026 학년도 1 학기',
      '신청학점 12 취득학점 12 평점총계 46.5 평균평점 3.87',
      '',
      '일선  정보보안개론  Y040001  3  A0',
      '페이지 1 / 1',
      '일선 암호학의 기초 Y040006 3 B+',
      '일선\t알고리즘 분석\tY040007\t3\tA+',
      '   일선   객체지향언어   Y040009   3   B+   ',
    ].join('\n');
    const p = parseTranscript(text);
    expect(p.courses.map((c) => c.code)).toEqual(['Y040001', 'Y040006', 'Y040007', 'Y040009']);
    expect(checkTotals(p).terms[0].status).toBe('match');
    expect(p.unreadLines).toEqual([]);
  });
});

describe('성적표 인식: 맞지 않는 경우', () => {
  it('한 과목이 빠지면 그 학기는 "덜 읽힘"(3학점, 평점 12 차이)', () => {
    const text = TAB.replace(/^전기\t경제 금융투자.*\n/m, '');
    const check = checkTotals(parseTranscript(text));
    expect(check.terms[0]).toMatchObject({ key: '2021-1', status: 'fewer', creditGap: 3, pointGap: 12, courseCount: 6 });
    expect(check.terms.slice(1).every((t) => t.status === 'match')).toBe(true);
    expect(check.overall).toMatchObject({ status: 'fewer', creditGap: 3 });
  });

  it('구분 칸은 있는데 과목코드가 없는 줄은 "읽지 못한 줄"로 남긴다', () => {
    const p = parseTranscript('2021 학년도 1 학기\n전기 경제원론II(거시경제기초) 3 B+');
    expect(p.courses).toEqual([]);
    expect(p.unreadLines).toEqual([{ line: 2, text: '전기 경제원론II(거시경제기초) 3 B+' }]);
  });

  it('모르는 과목코드는 "과목코드 확인 필요"로 모으고, 직접 입력 과목으로 넣을 수 있다', () => {
    const p = parseTranscript(`${TAB}\n2026 학년도 2 학기\n일교\t어딘가의 사이버강좌\tZZZ9999\t3\tP\n신청학점 3 취득학점 3 평점총계 0`);
    const unknown = unknownCourses(p, known);
    expect(unknown.map((c) => [c.code, c.name, c.term, c.grade])).toEqual([['ZZZ9999', '어딘가의 사이버강좌', '2026-2', 'P']]);
    expect(toCustomRecord(unknown[0])).toEqual({
      id: 'custom-transcript-2026-2-zzz9999',
      term: '2026-2',
      name: '어딘가의 사이버강좌',
      credits: 3,
      grade: 'P',
      source: 'regular',
      recognition: 'liberal',
      majorApproved: false,
      slot: 'primary',
    });
    // P는 평점총계에 넣지 않는다
    expect(checkTotals(p).terms.at(-1)).toMatchObject({ status: 'match', site: { earned: 3, points: 0 } });
  });

  it('빈 학기(과목이 없는 학기 머리)는 "빈 학기"로 두고 다닌 학기로 세지 않는다', () => {
    const p = parseTranscript(`${TAB}\n2026 학년도 2 학기\n`);
    expect(checkTotals(p).terms.at(-1)).toMatchObject({ key: '2026-2', status: 'empty' });
    expect(attendedTerms(p)).toHaveLength(5);
  });

  it('성적이 아직 없는 과목(수강 중)은 기록이 아니라 따로 모은다', () => {
    const p = parseTranscript('2026 학년도 2 학기\n전필 금융통계학 R01F002 3\n전필 보험시장론 R01F004 3');
    expect(p.courses).toEqual([]);
    expect(p.ungraded.map((c) => [c.code, c.credits, c.area, c.areaGuessed])).toEqual([
      ['R01F002', 3, 'primary', true],
      ['R01F004', 3, 'primary', true],
    ]);
  });

  it('계절학기: 여름은 그해 1학기, 겨울은 그해 2학기 기록으로 넣고, 합계는 따로 검산한다', () => {
    const p = parseTranscript(
      [
        '2024 학년도 1 학기',
        '일선 도시계획론 R018008 3 B+',
        '신청학점 3 취득학점 3 평점총계 10.5',
        '2024 학년도 여름 계절학기',
        '교필 사고와 표현(읽기와 쓰기) REQ0021 2 A0',
        '신청학점 2 취득학점 2 평점총계 8',
        '2024 학년도 겨울 계절학기',
        '일선 부동산학의 이해 CTS0007 3 F',
        '신청학점 3 취득학점 0 평점총계 0',
      ].join('\n'),
    );
    expect(p.terms.map((t) => [t.key, t.term, t.season])).toEqual([
      ['2024-1', '2024-1', null],
      ['2024-summer', '2024-1', 'summer'],
      ['2024-winter', '2024-2', 'winter'],
    ]);
    expect(checkTotals(p).terms.map((t) => t.status)).toEqual(['match', 'match', 'match']);
    expect(attendedTerms(p)).toEqual(['2024-1']);
  });
});

describe('성적표로 학생 값 만들기', () => {
  const p = parseTranscript(TAB);
  const s = buildStudent(p, SONG_PROFILE);

  it('기록은 송바름 시나리오(src/data/scenarios/song-bareum.json)와 같다', () => {
    expect(s.records).toEqual(song.records);
    expect(s.completedTerms).toBe(song.completedTerms);
    expect(s.entrySemester).toBe(1);
    expect(s.pastLeaves).toEqual(song.pastLeaves);
    expect(s.name).toBe('송바름');
    expect(s.id).toBe('me');
  });

  it('엔진 판정도 같다: 80학점, 교양 32, 일반선택 36', () => {
    const a = assess(s, cur).report;
    const b = assess(song, cur).report;
    expect(a.total).toEqual(b.total);
    expect(a.total.earned).toBe(80);
    expect(a.slots.map((x) => x.byCategory)).toEqual(b.slots.map((x) => x.byCategory));
    expect(a.liberal).toEqual(b.liberal);
    expect(a.free).toEqual(b.free);
  });

  it('모르는 과목을 버리거나 직접 입력 과목으로 바꾼다', () => {
    const dropped = buildStudent(p, SONG_PROFILE, { '2021-1:CTS0002': 'drop' });
    expect(dropped.records).toHaveLength(27);
    const custom = buildStudent(p, SONG_PROFILE, { '2021-1:CTS0002': 'custom' });
    expect(custom.records).toHaveLength(27);
    expect(custom.customRecords).toMatchObject([{ id: 'custom-transcript-2021-1-cts0002', name: '글로벌 비즈니스 마인드', credits: 3, recognition: 'free' }]);
    expect(assess(custom, cur).report.total.earned).toBe(80);
  });

  it('학생이 적은 휴학 학기 수가 다르면 첫 빈 학기부터 그만큼으로 둔다', () => {
    expect(buildStudent(p, { ...SONG_PROFILE, leaveTerms: 6 }).pastLeaves).toEqual(song.pastLeaves);
    expect(buildStudent(p, { ...SONG_PROFILE, leaveTerms: 3 }).pastLeaves).toEqual([{ from: '2022-2', terms: 3, kind: 'general' }]);
    expect(buildStudent(p, { ...SONG_PROFILE, leaveTerms: 0 }).pastLeaves).toBeUndefined();
  });
});
