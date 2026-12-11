// 임가온(가상 학생, #lim): 창의융합대학 융합보안학과 2023학번 심화전공, 일반휴학(2025-1부터 2학기) 뒤 2026-1 복학.
// 전공은 앞서 들었지만 교양(21 / 28)과 비교과(310점)가 남은 학생. 2026-2 수강신청 전이다.
// 기대값은 src/data/scenarios/lim-gaon.json의 기록을 손으로 센 값이다(성적은 가상 값, 과목은 학교 과목표의 실제 코드). 엔진 결과에 맞춰 고치지 않는다.
import { describe, expect, it } from 'vitest';
import limJson from '../src/data/scenarios/lim-gaon.json';
import { gpaText } from '../src/features/gpa';
import { graduationOutlook } from '../src/lib/change';
import { selectBundle } from '../src/lib/curriculum/load';
import { assess, termGpas } from '../src/lib/engine';
import { DEMO_ENROLLMENTS } from '../src/lib/school/demo';
import { byCategoryText, cur, lim } from './fixtures';

describe('임가온: 가상 학생 표시', () => {
  it('이름·성적·이력은 가상 값이라고 적혀 있다', () => {
    expect(limJson._note.startsWith('가상 학생. 이름·성적·이력은 가상 값, 과목은 학교 과목표의 실제 코드')).toBe(true);
    expect([lim.id, lim.admissionYear, lim.program, lim.slots.primary]).toEqual(['lim-gaon', 2023, 'deep', 'dept-convergence-security']);
  });
});

describe('임가온: 직전 학기(2026-1)까지', () => {
  const bundle = selectBundle(cur, lim);
  const { report } = assess(lim, cur);

  it('29과목 84학점, 평점 3.65(307 / 84, 버림), 학기별 3.72 / 3.50 / 3.50 / 3.75 / 3.80', () => {
    expect(lim.records).toHaveLength(29);
    expect(report.total).toEqual({ earned: 84, required: 130 });
    expect(gpaText(report.gpaExact)).toBe('3.65');
    expect(report.gpaExact! * 84).toBeCloseTo(307, 6);
    const terms = termGpas(cur, bundle, lim);
    expect(terms.map((t) => t.term)).toEqual(['2023-1', '2023-2', '2024-1', '2024-2', '2026-1']);
    expect(terms.map((t) => gpaText(t.exact))).toEqual(['3.72', '3.50', '3.50', '3.75', '3.80']);
  });

  it('전공 57(기초 3 + 필수 15 + 선택 39), 교양 21 / 28, 일반선택 6', () => {
    expect(byCategoryText(report.slots[0])).toEqual({ 전공기초: '3/3', 전공필수: '15/21', 전공선택: '39/54' });
    expect(report.slots[0].earned).toBe(57);
    expect(report.liberal).toEqual({ earned: 21, required: 28 });
    expect(report.free.earned).toBe(6);
  });

  it('비교과 310점, 졸업 기준 800까지 490점', () => {
    expect(report.extracurricular).toMatchObject({ earned: 310, target: 800, remaining: 490 });
  });

  it('수강 중 과목이 없고(수강신청 전), 남은 46학점은 정규 3학기(54) 안: 2028년 2월', () => {
    expect(DEMO_ENROLLMENTS.lim ?? []).toEqual([]);
    const outlook = graduationOutlook(lim, cur);
    expect(outlook).toMatchObject({ verdict: 'regular', remainingCredits: 46, regularTerms: [6, 7, 8] });
  });
});
