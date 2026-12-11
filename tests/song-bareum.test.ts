// 송바름(가상 학생, #song): 사회과학부 2021학번, 휴학 뒤 3학년 2학기 복학, 학점이월 21학점, K-MOOC 수강, 제2트랙 → 융합보안학과 바꾸기 계획.
// 기대값은 src/data/scenarios/song-bareum.json의 기록을 손으로 센 값이다(성적은 가상 값, 과목은 학교 과목표의 실제 코드). 엔진 결과에 맞춰 고치지 않는다.
import { describe, expect, it } from 'vitest';
import { gpaText } from '../src/features/gpa';
import { checkChange, graduationOutlook, plannedRequest } from '../src/lib/change';
import { selectBundle } from '../src/lib/curriculum/load';
import { StudentSchema } from '../src/lib/curriculum/schema';
import { assess, termGpas } from '../src/lib/engine';
import { withInProgress, type InProgressCourse } from '../src/lib/roadmap';
import songJson from '../src/data/scenarios/song-bareum.json';
import { byCategoryText, cur, song } from './fixtures';

/** 2026-2 수강 중 7과목 21학점(lib/school/demo.ts DEMO_ENROLLMENTS와 같다) */
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];

describe('송바름: 가상 학생 표시', () => {
  it('이름·성적·이력은 가상 값이라고 적혀 있다', () => {
    expect(songJson._note.startsWith('가상 학생. 이름·성적·이력은 가상 값, 과목은 학교 과목표의 실제 코드')).toBe(true);
    expect(StudentSchema.parse(songJson).id).toBe('song-bareum');
  });
});

describe('송바름: 직전 학기(2026-1)까지', () => {
  const bundle = selectBundle(cur, song);
  const { report } = assess(song, cur);

  it('21학번 과목표가 없어 2023학번 판으로 센다(판 경고 2개)', () => {
    expect(report.versionNotes).toHaveLength(2);
    expect(report.programId).toBe('convergence-1');
  });

  it('28과목 80학점, 평점 3.68(294.5 / 80, 버림), 학기별 3.52 / 3.64 / 3.75 / 3.83 / 3.62', () => {
    expect(song.records).toHaveLength(28);
    expect(report.total).toEqual({ earned: 80, required: 130 });
    expect(gpaText(report.gpaExact)).toBe('3.68');
    expect(report.gpaExact! * 80).toBeCloseTo(294.5, 6);
    const terms = termGpas(cur, bundle, song);
    expect(terms.map((t) => t.term)).toEqual(['2021-1', '2021-2', '2022-1', '2024-2', '2026-1']);
    expect(terms.map((t) => t.credits)).toEqual([18, 14, 18, 18, 12]);
    expect(terms.map((t) => gpaText(t.exact))).toEqual(['3.52', '3.64', '3.75', '3.83', '3.62']);
  });

  it('교양 32 / 28(교필 8 + 선필교 21 + 일교 3), 외부사이버 1과목 3학점, 일반선택 36', () => {
    expect(report.liberal).toEqual({ earned: 32, required: 28 });
    expect(report.bySource.cyber).toMatchObject({ credits: 3, count: 1 });
    expect(report.free.earned).toBe(36);
  });

  it('제1트랙 금융·데이터분석 9(기초 3 + 필수 6), 제2트랙 기업ㆍ경제분석 3(기초 3)', () => {
    const [t1, t2] = report.slots;
    expect(byCategoryText(t1)).toEqual({ 전공기초: '3/3', 전공필수: '6/15', 전공선택: '0/21' });
    expect([t1.earned, t2.earned]).toEqual([9, 3]);
    expect(byCategoryText(t2)).toMatchObject({ 전공기초: '3/3', 전공필수: '0/15' });
  });

  it('남은 학점 66(전공 78 − 12가 총학점 130 − 80보다 크다), 2024-2 경영학의 이해는 재수강', () => {
    expect([report.remaining.credits, report.remaining.majorCredits]).toEqual([66, 66]);
    expect(song.records.find((r) => r.code === 'CTS0009')?.retake).toBe(true);
  });

  it('비교과 815점(졸업 기준 800 충족), 이번 학기 60점', () => {
    expect(report.extracurricular).toMatchObject({ earned: 815, target: 800, remaining: 0 });
    expect(song.currentTermPoints).toBe(60);
  });
});

describe('송바름: 이번 학기(2026-2) 21학점과 트랙 바꾸기', () => {
  it('2026-1에 12학점만 신청해 학점이월 3학점, 이번 학기 한도 21 = 수강 중 7과목 21학점', () => {
    expect(song.previousTermRegisteredCredits).toBe(12);
    expect(NOW.reduce((n, c) => n + cur.catalog.get(c.code)!.credits, 0)).toBe(21);
  });

  it('다 마치면 101학점, 남은 51학점(모두 전공): 정규 2학기 36 + 계절 12 = 48이라 지금 조합은 21학점 학기가 있어야 2028년 2월', () => {
    const done = withInProgress(song, NOW, cur);
    expect(assess(done, cur).report.total.earned).toBe(101);
    const now = graduationOutlook(song, cur, { inProgress: NOW });
    expect(now).toMatchObject({ verdict: 'extended', remainingCredits: 51, majorRemaining: 51, regularTerms: [7, 8], cap: 18, seasonalMax: 6 });
  });

  it('제2트랙을 융합보안학과로 바꾸면 일반선택으로 들은 융합보안 5과목 15학점이 전공 후보, 남은 42학점 → 계절학기 6학점이면 2028년 2월', () => {
    const request = plannedRequest(song)!;
    expect(request).toEqual({ type: 'slot', role: 'secondary', unit: 'dept-convergence-security' });
    const check = checkChange(song, request, cur, { inProgress: NOW });
    expect(check.credits?.pending.map((p) => p.code)).toEqual(['Y040015', 'Y040001', 'Y040002', 'Y040005', 'Y040004']);
    expect(check.credits?.pendingCredits).toBe(15);
    const after = graduationOutlook(song, cur, { inProgress: NOW, request });
    expect(after).toMatchObject({ verdict: 'seasonal', remainingCredits: 42, majorRemaining: 42, seasonalCredits: 6 });
  });
});
