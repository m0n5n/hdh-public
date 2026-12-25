// 학과 전공만 하는 학생(단일전공 = 심화전공). 학교 전공트랙제도: 학과 학생은 "단일전공도 선택 가능"(https://www.hansung.ac.kr/hansung/6213/subview.do),
// 두 교육과정이면 융합전공 I(39 + 39), 하나면 심화전공(78)(https://www.hansung.ac.kr/hansung/6218/subview.do).
import { describe, expect, it } from 'vitest';
import { affiliationOptions, bundleProblem, NO_SECOND, pickAffiliationMajors, pickPrimary, pickProgram, pickSecond, unitsOfAffiliation, type MajorPick } from '../src/features/entry/viewModel';
import { buildPairView, canBeSingle, careerCandidates, freshPairStudent, type PlaceOf } from '../src/features/explore/pairs';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { assess } from '../src/lib/engine';
import { firstMajorUnits, pairUnits } from '../src/lib/pairs';

const cur = loadCurriculum();
const careers = loadTrackCareers();
const directory = loadDirectory();
const placeOf: PlaceOf = (id) => directory.byUnit.get(id);
const collegeOf = (id: string) => placeOf(id)?.college ?? null;
const SECURITY = 'dept-convergence-security';
const START: MajorPick = { program: 'convergence-1', slots: { primary: 'track-econ', secondary: 'track-bigdata', minor: '' } };

describe('내 성적표로 시작하기: 소속을 고르면', () => {
  it('학과 학생에게 고르지 않은 제2전공이 남지 않는다(융합보안학과인데 영미언어정보트랙 39학점이 남던 것)', () => {
    let checked = 0;
    for (const a of affiliationOptions(directory, cur)) {
      const units = unitsOfAffiliation(directory, cur, a.id);
      const got = pickAffiliationMajors(cur, START, units);
      expect(got.slots.primary, a.label).toBe(units[0].id);
      if (cur.units.get(units[0].id)!.kind !== 'department') continue;
      expect([got.program, got.slots.secondary], a.label).toEqual(['deep', '']);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(6);
  });
  it('융합보안학과는 78학점 하나로 센다', () => {
    const got = pickAffiliationMajors(cur, START, unitsOfAffiliation(directory, cur, '융합보안학과'));
    const s = { ...freshPairStudent(SECURITY, null, 2024, placeOf), program: got.program };
    expect(bundleProblem(cur, s)).toBeNull();
    expect(assess(s, cur).report.slots.map((x) => [x.unitName, x.required])).toEqual([['융합보안학과', 78]]);
  });
  it('트랙제 학생은 전과 같다: 융합전공 I, 소속의 두 번째 트랙', () => {
    const units = unitsOfAffiliation(directory, cur, '컴퓨터공학부');
    expect(pickAffiliationMajors(cur, START, units)).toEqual({ program: 'convergence-1', slots: { primary: units[0].id, secondary: units[1].id, minor: '' } });
    // 학과를 골랐다가 트랙제 소속으로 바꾸면 심화전공이 남지 않는다
    const dept = pickAffiliationMajors(cur, START, unitsOfAffiliation(directory, cur, '융합보안학과'));
    expect(pickAffiliationMajors(cur, dept, units).program).toBe('convergence-1');
  });
  it('"없음"과 제2전공을 오가면 이수 과정이 따라간다', () => {
    const dept = pickAffiliationMajors(cur, START, unitsOfAffiliation(directory, cur, '융합보안학과'));
    const two = pickSecond(dept, 'track-bigdata');
    expect([two.program, two.slots.secondary]).toEqual(['convergence-1', 'track-bigdata']);
    const one = pickSecond(two, NO_SECOND);
    expect([one.program, one.slots.secondary]).toEqual(['deep', '']);
    // 이수 과정을 직접 심화전공으로 바꿔도 제2전공이 뒤에 남지 않는다
    expect(pickProgram(two, 'deep').slots.secondary).toBe('');
    expect(pickProgram(two, 'convergence-2')).toEqual({ program: 'convergence-2', slots: two.slots });
  });
  it('제1 자리만 바꿀 때도 학과 ↔ 트랙이 바뀌면 이수 과정을 맞춘다', () => {
    expect(pickPrimary(cur, START, SECURITY)).toMatchObject({ program: 'deep', slots: { primary: SECURITY, secondary: '' } });
    const dept = pickPrimary(cur, START, SECURITY);
    expect(pickPrimary(cur, dept, 'track-bigdata').program).toBe('convergence-1');
    // 제1로 고른 전공이 제2에 남아 같은 전공이 두 번 놓이지 않는다
    expect(pickPrimary(cur, START, 'track-bigdata').slots.secondary).toBe('');
  });
});

describe('트랙 조합: 제2전공 없음', () => {
  const units = pairUnits(cur, careers, collegeOf);
  const all = [...units, ...firstMajorUnits(cur, careers, collegeOf)];
  const depts = all.filter((u) => canBeSingle(cur, u.id));
  const view = (id: string) => buildPairView({ cur, careers, a: all.find((u) => u.id === id)!, b: null, admissionYear: 2026, career: null, placeOf, mine: null });

  it('학과 · 전공 10개만 고를 수 있고, 트랙은 두 개를 골라야 한다', () => {
    expect(depts).toHaveLength(10);
    expect(canBeSingle(cur, 'track-bigdata')).toBe(false);
  });
  it('10개 모두 자기 전공 과목만으로 4년 과목이 나오고, 8학기 안에 졸업한다', () => {
    for (const d of depts) {
      const v = view(d.id);
      const courses = v.years.flatMap((y) => y.items);
      expect(courses.length, d.name).toBeGreaterThan(0);
      expect(new Set(courses.map((c) => c.track)), d.name).toEqual(new Set([d.name]));
      expect(v.plan.inEight, d.name).toBe(true);
      expect(v.groups.map((g) => g.slot), d.name).toEqual(['primary']);
      expect(v.electives.map((e) => e.track), d.name).toEqual([d.name]);
      expect(v.shared, d.name).toEqual([]);
      expect(v.facts.map((f) => f.id), d.name).toEqual(['busiest', 'finish']);
      expect(v.b).toBeNull();
    }
  });
  it('융합보안학과: 심화전공 78학점이라고 말하고, 전공필수 7과목(21학점)을 모두 놓는다', () => {
    const v = view(SECURITY);
    expect(v.label).toBe('학과 전공만 하는 계획이에요');
    expect(v.facts.find((f) => f.id === 'finish')!.text).toBe('심화전공이라 학과 전공 78학점을 들어요');
    expect(v.years.flatMap((y) => y.items).filter((c) => c.when.includes('전공필수'))).toHaveLength(7);
    expect(careerCandidates(careers, SECURITY, null).length).toBeGreaterThan(0);
  });
  it('자기 학과에는 "졸업요건 확인" 말을 붙이지 않고, 제2전공으로 고른 학과에만 붙인다', () => {
    expect(view(SECURITY).checks.join()).not.toContain('졸업요건');
    const find = (id: string) => all.find((u) => u.id === id)!;
    const pair = (a: string, b: string) => buildPairView({ cur, careers, a: find(a), b: find(b), admissionYear: 2026, career: null, placeOf, mine: null }).checks.join();
    expect(pair(SECURITY, 'track-bigdata')).not.toContain('졸업요건');
    expect(pair('track-bigdata', SECURITY)).toContain('융합보안학과는 학과라 졸업요건을 학과에 확인하세요');
  });
});
