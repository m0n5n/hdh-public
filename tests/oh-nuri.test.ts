// 오누리(가상 학생, #oh): 창의융합대학 융합보안학과 2023학번 심화전공, 군휴학(2024-2부터 3학기) 뒤 2026-1 복학, 2026-2에 5과목 15학점 수강 중.
// 기대값은 src/data/scenarios/oh-nuri.json의 기록을 손으로 센 값이다(성적은 가상 값, 과목은 학교 과목표의 실제 코드). 엔진 결과에 맞춰 고치지 않는다.
import { describe, expect, it } from 'vitest';
import ohJson from '../src/data/scenarios/oh-nuri.json';
import { gpaText } from '../src/features/gpa';
import { graduationOutlook } from '../src/lib/change';
import { selectBundle } from '../src/lib/curriculum/load';
import { assess, termGpas } from '../src/lib/engine';
import { DEMO_ENROLLMENTS } from '../src/lib/school/demo';
import { withInProgress } from '../src/lib/roadmap';
import { byCategoryText, cur, oh } from './fixtures';

const NOW = DEMO_ENROLLMENTS.oh!;

describe('오누리: 가상 학생 표시', () => {
  it('이름·성적·이력은 가상 값이라고 적혀 있다', () => {
    expect(ohJson._note.startsWith('가상 학생. 이름·성적·이력은 가상 값, 과목은 학교 과목표의 실제 코드')).toBe(true);
    expect([oh.id, oh.admissionYear, oh.program, oh.slots.primary]).toEqual(['oh-nuri', 2023, 'deep', 'dept-convergence-security']);
  });
});

describe('오누리: 직전 학기(2026-1)까지', () => {
  const bundle = selectBundle(cur, oh);
  const { report } = assess(oh, cur);

  it('2023학번 판 그대로(판 경고 없음), 심화전공 기준 3 + 21 + 54 = 78', () => {
    expect(bundle.versionNotes).toEqual([]);
    expect(report.slots[0].required).toBe(78);
  });

  it('24과목 70학점, 평점 3.66(256.5 / 70, 버림), 학기별 3.76 / 3.38 / 3.75 / 3.75', () => {
    expect(oh.records).toHaveLength(24);
    expect(report.total).toEqual({ earned: 70, required: 130 });
    expect(gpaText(report.gpaExact)).toBe('3.66');
    expect(report.gpaExact! * 70).toBeCloseTo(256.5, 6);
    const terms = termGpas(cur, bundle, oh);
    expect(terms.map((t) => t.term)).toEqual(['2023-1', '2023-2', '2024-1', '2026-1']);
    expect(terms.map((t) => gpaText(t.exact))).toEqual(['3.76', '3.38', '3.75', '3.75']);
  });

  it('교양 28 / 28로 다 채웠고 일반선택 3, 전공 39(기초 3 + 필수 6 + 선택 30)', () => {
    expect(report.liberal).toEqual({ earned: 28, required: 28 });
    expect(report.free.earned).toBe(3);
    expect(byCategoryText(report.slots[0])).toEqual({ 전공기초: '3/3', 전공필수: '6/21', 전공선택: '30/54' });
    expect(report.slots[0].earned).toBe(39);
  });

  it('군휴학 3학기, 4학기를 다녀 이번 학기가 5학기째', () => {
    expect(oh.pastLeaves).toEqual([{ from: '2024-2', terms: 3, kind: 'military' }]);
    expect(oh.completedTerms).toBe(4);
  });

  it('비교과 430점, 졸업 기준 800까지 370점', () => {
    expect(report.extracurricular).toMatchObject({ earned: 430, target: 800, remaining: 370 });
  });
});

describe('오누리: 이번 학기(2026-2) 15학점', () => {
  it('수강 중 5과목 15학점(같은 과목코드 재수강은 넣지 않음: 로드맵 점검이 같은 코드를 중복으로 본다)', () => {
    expect(NOW.map((c) => c.code)).toEqual(['Y040012', 'Y040023', 'Y040033', 'Y040013', 'Y040036']);
    expect(NOW.reduce((n, c) => n + cur.catalog.get(c.code)!.credits, 0)).toBe(15);
    expect(oh.records.find((r) => r.code === 'Y040004')?.grade).toBe('D0');
  });

  it('다 마치면 85학점(70 + 15), 남은 45학점은 정규 3학기(18 × 3 = 54) 안: 2028년 8월', () => {
    const done = withInProgress(oh, NOW, cur);
    const r = assess(done, cur).report;
    expect(r.total.earned).toBe(85);
    const outlook = graduationOutlook(oh, cur, { inProgress: NOW });
    expect(outlook).toMatchObject({ verdict: 'regular', remainingCredits: 45, regularTerms: [6, 7, 8] });
  });
});
