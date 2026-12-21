// 재수강 계산기(AK-3, lib/retake). 기대값은 손으로 센 값이다.
// 학교 기준: 수강신청 안내 6225(2026.01.23) · 학업이수가이드 p.13 — C+ 이하(11학번부터 F도), 학기당 3학점 · 재학 중 12학점(4학년은 학기 제한 없음),
// F 재수강 · 계절학기 재수강은 12학점에 세지 않음, 재수강 성적은 최고 A0, 마지막 성적만 남음.
import { describe, expect, it } from 'vitest';
import { selectBundle } from '../src/lib/curriculum/load';
import type { Student } from '../src/lib/curriculum/schema';
import { evaluate } from '../src/lib/engine';
import {
  bestRetakePlan,
  gpaAfter,
  gpaAfterByEngine,
  gpaBaseOf,
  gradeEligible,
  placeRetakes,
  planForTarget,
  remainingRetakeCredits,
  retakeCandidates,
  retakeGain,
  retakeLimitProblems,
  usedRetakeCredits,
  type RetakeCandidate,
} from '../src/lib/retake';
import { checkRoadmap } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, withStudent } from './fixtures';

// 가상 학생(김상상 2024학번 바탕). 평점에 넣는 과목 7개 19학점.
// 합 = C+ 2.5×3 + B0 3.0×3 + C0 2.0×3 + D0 1.0×3 + F 0×3 + D+ 1.5×2 + C0 2.0×2 = 7.5 + 9 + 6 + 3 + 0 + 3 + 4 = 32.5 → 32.5 / 19
const s: Student = withStudent(kim, {
  records: [
    { term: '2024-1', code: 'CTS0013', grade: 'C+', area: 'primary' },
    { term: '2024-1', code: 'R013012', grade: 'B0', area: 'primary' },
    { term: '2024-2', code: 'R013013', grade: 'C0', area: 'primary' },
    { term: '2024-2', code: 'R013008', grade: 'D0', area: 'primary' },
    { term: '2025-1', code: 'R013009', grade: 'F', area: 'primary' },
    { term: '2025-1', code: 'CAA0004', grade: 'D+', area: 'free' },
    { term: '2025-1', code: 'P020027', grade: 'C0', area: 'free' },
  ],
});
const bundle = selectBundle(cur, s);
const rule = bundle.common.retake!;
const report = evaluate(cur, bundle, s);
const base = gpaBaseOf(report);
const list = retakeCandidates(cur, rule, s);
const gain = (c: RetakeCandidate) => retakeGain(cur, rule, s.records, c, 'A0');
const byCode = (code: string) => list.find((c) => c.code === code)!;

describe('재수강할 수 있는 성적', () => {
  it('C+는 되고 B0는 안 된다(경계)', () => {
    expect(gradeEligible(rule, 'C+', 2024)).toBeNull();
    expect(gradeEligible(rule, 'B0', 2024)).toBe('grade');
  });
  it('F는 11학번부터: 2010학번은 안 되고 2011학번은 된다', () => {
    expect(gradeEligible(rule, 'F', 2010)).toBe('f-before');
    expect(gradeEligible(rule, 'F', 2011)).toBeNull();
  });
  it('후보: B0 과목은 빠지고, 폐지 과목(무용의 이해)은 "재수강 불가"로 남는다', () => {
    expect(list.map((c) => c.code)).not.toContain('R013012');
    expect(byCode('CAA0004')).toMatchObject({ eligible: false, block: 'retired' });
    expect(list.filter((c) => c.eligible).map((c) => c.code).sort()).toEqual(['CTS0013', 'P020027', 'R013008', 'R013009', 'R013013']);
    expect(byCode('R013009').isF).toBe(true);
  });
  it('이름이 바뀐 같은 과목은 새 코드로 신청한다(자료구조 Y040003 → 자료구조 및 실습 Y030010)', () => {
    const old = withStudent(kim, { records: [{ term: '2024-1', code: 'Y040003', grade: 'C0', area: 'free' }] });
    expect(retakeCandidates(cur, rule, old)[0]).toMatchObject({ code: 'Y040003', target: 'Y030010', eligible: true });
  });
});

describe('재수강 한도', () => {
  it('쓴 학점: C+ → B+ 재수강은 3학점, F → A0 재수강은 0학점, R 표시만 있으면 3학점', () => {
    expect(usedRetakeCredits(cur, [{ term: '2024-1', code: 'CTS0013', grade: 'C+' }, { term: '2024-2', code: 'CTS0013', grade: 'B+' }])).toBe(3);
    expect(usedRetakeCredits(cur, [{ term: '2024-1', code: 'CTS0013', grade: 'F' }, { term: '2024-2', code: 'CTS0013', grade: 'A0' }])).toBe(0);
    expect(usedRetakeCredits(cur, [{ term: '2024-2', code: 'CTS0013', grade: 'A0', retake: true }])).toBe(3);
    expect(remainingRetakeCredits(rule, 15)).toBe(0);
  });
  it('한 학기 3학점을 넘으면 경고, 4학년(7학기)은 학기 제한 없음', () => {
    expect(retakeLimitProblems(rule, 0, [{ term: 5, credits: 6, limitCredits: 6 }])).toEqual([{ kind: 'retake-over-term', term: 5, credits: 6, limit: 3 }]);
    expect(retakeLimitProblems(rule, 0, [{ term: 7, credits: 6, limitCredits: 6 }])).toEqual([]);
  });
  it('12학점을 넘는 학기에 한 번 경고: 이미 9학점 + 4학년 6학점 = 15', () => {
    expect(retakeLimitProblems(rule, 9, [{ term: 7, credits: 6, limitCredits: 6 }, { term: 8, credits: 3, limitCredits: 3 }])).toEqual([{ kind: 'retake-over-total', term: 7, credits: 15, limit: 12 }]);
  });
  it('F 재수강과 계절학기 재수강은 12학점에 세지 않는다', () => {
    expect(retakeLimitProblems(rule, 12, [{ term: 5, credits: 3, limitCredits: 0 }])).toEqual([]);
    expect(retakeLimitProblems(rule, 12, [{ term: 5, credits: 6, limitCredits: 6, seasonal: true }])).toEqual([]);
  });
});

describe('재수강 뒤 평점(손으로 센 값)', () => {
  it('지금 평점 32.5 / 19', () => {
    expect(base.credits).toBe(19);
    expect(report.gpaExact).toBeCloseTo(32.5 / 19, 10);
  });
  it('① 경제원론I C+ → A0: 32.5 + (4.0 − 2.5) × 3 = 37 → 37 / 19 = 1.947', () => {
    expect(gpaAfter(base, [gain(byCode('CTS0013'))])).toBeCloseTo(37 / 19, 10);
  });
  it('② 산업조직이론 D0 → B+: 32.5 + (3.5 − 1.0) × 3 = 40 → 40 / 19 = 2.105', () => {
    expect(gpaAfter(base, [retakeGain(cur, rule, s.records, byCode('R013008'), 'B+')])).toBeCloseTo(40 / 19, 10);
  });
  it('최고 A0: A+를 받아도 A0로 센다', () => {
    expect(retakeGain(cur, rule, s.records, byCode('CTS0013'), 'A+').sum).toBe(gain(byCode('CTS0013')).sum);
  });
  it('③ 12학점으로 가장 많이 올리기: 한도 과목 4개(11학점) 모두 + F(한도 밖) → 32.5 + 4.5 + 6 + 9 + 4 + 12 = 68 → 68 / 19 = 3.579', () => {
    const best = bestRetakePlan(base, list, gain, 12);
    expect(best.codes).toEqual(['R013009', 'CTS0013', 'P020027', 'R013008', 'R013013']);
    expect(best.limitCredits).toBe(11);
    expect(best.gpa).toBeCloseTo(68 / 19, 10);
  });
  it('한도 6학점이면 산업조직이론(+9) + 재정학(+6) = 15, F +12 → 59.5 / 19', () => {
    const best = bestRetakePlan(base, list, gain, 6);
    expect(best.codes).toEqual(['R013009', 'R013008', 'R013013']);
    expect(best.gpa).toBeCloseTo(59.5 / 19, 10);
  });
  it('같은 입력이면 같은 조합(두 번 계산해도 같다)', () => {
    expect(bestRetakePlan(base, list, gain, 5)).toEqual(bestRetakePlan(base, [...list].reverse(), gain, 5));
  });
  it('판정 모듈로 다시 세도 같다(이수 학점은 그대로: 두 번 세지 않음)', () => {
    const best = bestRetakePlan(base, list, gain, 12);
    const picks = best.codes.map((code) => ({ candidate: byCode(code), expected: 'A0' as const }));
    expect(gpaAfterByEngine(cur, bundle, s, picks, '2026-2')).toBeCloseTo(68 / 19, 10);
    const after = evaluate(cur, bundle, { ...s, records: [...s.records, { term: '2026-2', code: 'CTS0013', grade: 'A0', area: 'primary', retake: true }] });
    expect(after.total.earned).toBe(report.total.earned);
  });
  it('목표 평점 2.5: 가장 적은 학점으로 닿는 조합은 무용사 + F 과목(5학점) → 48.5 / 19 = 2.553', () => {
    const t = planForTarget(base, list, gain, 12, 2.5);
    expect(t).toMatchObject({ reachable: true, codes: ['P020027', 'R013009'] });
    expect(t.gpa).toBeCloseTo(48.5 / 19, 10);
  });
  it('목표 4.0은 못 닿고, 가장 많이 올린 값을 준다', () => {
    const t = planForTarget(base, list, gain, 12, 4.0);
    expect(t.reachable).toBe(false);
    expect(t.gpa).toBeCloseTo(68 / 19, 10);
  });
});

describe('학기 배치와 로드맵', () => {
  it('열리는 학기에, 학기당 3학점씩: 6학기(2학기)부터 재정학(1학기만)은 7학기, 산업조직이론(2학기)은 6학기', () => {
    const placed = placeRetakes(rule, [{ code: 'R013008', credits: 3 }, { code: 'R013013', credits: 3 }, { code: 'R013009', credits: 3 }], 6, 8, (t) => (t % 2 === 0 ? 2 : 1), (c) => cur.catalog.get(c)!.offered);
    // 조세경제학(R013009)은 2학기만: 6학기는 이미 3학점 → 8학기는 4학년이라 한도 없음
    expect(placed).toEqual([{ code: 'R013008', term: 6 }, { code: 'R013013', term: 7 }, { code: 'R013009', term: 8 }]);
  });
  it('로드맵에 재수강으로 넣은 C+ 과목은 "이미 들었어요"가 아니고, 한 학기 6학점이면 한도 경고', () => {
    const plan = roadmapFor(s, [{ term: 6, items: [
      { kind: 'course', code: 'CTS0013', area: 'primary', status: 'planned', retake: true },
      { kind: 'course', code: 'R013008', area: 'primary', status: 'planned', retake: true },
    ] }]);
    const check = checkRoadmap(s, plan, cur);
    expect(check.problems.filter((p) => p.kind === 'already-passed')).toEqual([]);
    expect(check.problems).toContainEqual({ kind: 'retake-over-term', term: 6, credits: 6, limit: 3 });
  });
  it('재수강 표시 없이 넣으면 그대로 "이미 들었어요"', () => {
    const plan = roadmapFor(s, [{ term: 6, items: [{ kind: 'course', code: 'CTS0013', area: 'primary', status: 'planned' }] }]);
    expect(checkRoadmap(s, plan, cur).problems).toContainEqual({ kind: 'already-passed', term: 6, code: 'CTS0013' });
  });
});
