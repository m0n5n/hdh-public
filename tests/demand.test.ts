// 다음 학기 과목별 계획 인원(AL-4, lib/demand). 기대값은 예시 교육과정(tests/sample)에서 손으로 센 값이다.
import { describe, expect, it } from 'vitest';
import saved from '../src/data/dummy/demand.json';
import { cur as realCur } from '../src/features/demo/data';
import { buildDemandView } from '../src/features/admin/demandView';
import type { Student } from '../src/lib/curriculum/schema';
import { courseDemand, guardGroups, safeCount, type CourseDemand, type DemandPlan, type DemandResult } from '../src/lib/demand';
import { buildDemandSample, type DemandFile } from '../src/lib/demand/sample';
import { RoadmapSchema } from '../src/lib/roadmap';
import { cur, kim as kimBase } from './sample';

const NEXT = { year: 2027, semester: 1 } as const;
// 김상상: 2024 입학, 5학기 이수(2026-1까지), 기업ㆍ경제분석 + 경제금융투자. 7번째 학기가 2027-1
const kim: Student = { ...kimBase, upcomingTerm: '2026-2' };
type Extra = { slots?: Student['slots']; leaves?: { afterTerm: number; terms: number; kind: 'general' }[]; term?: number };
function plan(codes: string[], extra: Extra = {}): DemandPlan {
  const student = { ...kim, slots: extra.slots ?? kim.slots };
  const items = codes.map((code) => ({ kind: 'course', code, area: 'primary', status: 'planned' }));
  return { student, roadmap: RoadmapSchema.parse({ id: 'r', title: '계획', program: kim.program, slots: student.slots, additions: [], leaves: extra.leaves, terms: [{ term: extra.term ?? 7, items }] }) };
}
const times = (n: number, p: () => DemandPlan) => Array.from({ length: n }, p);
const row = (r: DemandResult, code: string) => r.courses.find((c) => c.code === code);

describe('손으로 센 묶음', () => {
  it('묶음 1: 이미 들은 과목은 빼고, 같은 과목을 두 번 넣어도 한 명으로 센다', () => {
    // 6명 모두 기업재무(EF320, 경제금융투자 전공필수), 5명은 거시경제분석(EC320, 전공선택). 한국경제론(EC250)은 2026-1에 이미 들었다
    const plans = [...times(4, () => plan(['EF320', 'EC320', 'EC250'])), plan(['EF320', 'EF320', 'EC320']), plan(['EF320'])];
    const r = courseDemand(plans, NEXT, cur, (c) => (c === 'EF320' ? 4 : null));
    expect(r.courses.map((c) => c.code)).toEqual(['EF320', 'EC320']);
    // 1학기에만 열려 2027-1을 놓치면 8학기 안에 다시 못 듣는다 → 6명 모두 밀린다. 6명 / 4분반 = 1.5명
    expect(row(r, 'EF320')).toEqual({ code: 'EF320', planned: 6, required: { value: 6, hidden: false }, delayed: { value: 6, hidden: false }, sections: 4, perSection: 1.5 });
    expect(row(r, 'EC320')).toMatchObject({ planned: 5, required: { value: 0 }, sections: null, perSection: null });
    expect(r).toMatchObject({ plans: 6, students: { value: 6 }, hiddenCourses: 0 });
  });

  it('묶음 2: 휴학으로 그 학기를 다니지 않는 학생과 다른 학기에 넣은 학생은 세지 않는다', () => {
    const onLeave = times(5, () => plan(['EF320'], { leaves: [{ afterTerm: 6, terms: 1, kind: 'general' }] })); // 7번째 학기 = 2027-2
    const nowTerm = plan(['EF320'], { term: 6 }); // 2026-2
    const r = courseDemand([...onLeave, nowTerm, ...times(5, () => plan(['EF320']))], NEXT, cur, () => 1);
    expect(row(r, 'EF320')?.planned).toBe(5);
    expect(r).toMatchObject({ plans: 11, students: { value: 5 } });
    // 휴학한 5명은 2027-2에서 센다
    expect(row(courseDemand(onLeave, { year: 2027, semester: 2 }, cur, () => 1), 'EF320')?.planned).toBe(5);
  });

  it('묶음 3: 5명 미만인 과목은 이름도 수도 나오지 않고, 5명 미만인 칸은 값이 없다', () => {
    // 기업재무: 전공필수인 학생 4 + 전공이 아닌 학생 2 = 6명. 파생상품론(EF330)은 4명뿐
    const other = { slots: { primary: 'track-biz-econ', secondary: 'track-bigdata' } };
    const r = courseDemand([...times(4, () => plan(['EF320', 'EF330'])), ...times(2, () => plan(['EF320'], other))], NEXT, cur, () => 2);
    expect(r.courses.map((c) => [c.code, c.planned])).toEqual([['EF320', 6]]);
    expect(row(r, 'EF320')?.required).toEqual({ value: null, hidden: true });
    expect(r.hiddenCourses).toBe(1);
    expect(JSON.stringify(r)).not.toContain('EF330');
  });
});

it('5명 미만 가리기: 0은 그대로, 1~4는 가림, 5부터 값', () => {
  expect([0, 1, 4, 5].map((n) => safeCount(n).value)).toEqual([0, null, null, 5]);
});

describe('학부별 표: 전체에서 빼서 5명 미만을 알아낼 수 없다', () => {
  const c = (planned: number, required = 0): CourseDemand => ({ code: 'X', planned, required: safeCount(required), delayed: safeCount(0), sections: 1, perSection: planned });
  const r = (courses: CourseDemand[], hiddenCourses = 0): DemandResult => ({ plans: 0, students: safeCount(0), courses, hiddenCourses });
  it('18명 = 17명 + 1명이면 17명 줄도 가린다. 18명 = 10 + 8은 그대로', () => {
    expect(guardGroups(r([c(18)]), [r([c(17)]), r([], 1)]).map((g) => [g.courses.length, g.hiddenCourses])).toEqual([[0, 1], [0, 1]]);
    expect(guardGroups(r([c(18)]), [r([c(10)]), r([c(8)])]).map((g) => g.courses.length)).toEqual([1, 1]);
  });
  it('전공필수 8명 = 6명 + 2명이면 6도 가린다', () => {
    const [a, b] = guardGroups(r([c(16, 8)]), [r([c(8, 6)]), r([c(8, 2)])]);
    expect(a.courses[0].required).toEqual({ value: null, hidden: true, derived: true });
    expect(b.courses[0].required).toEqual({ value: null, hidden: true });
  });
  it('저장본의 모든 과목 · 칸', () => {
    const [whole, ...parts] = (saved as unknown as DemandFile).groups.map((g) => g.result);
    for (const t of whole.courses) {
      const rows = parts.flatMap((p) => p.courses.filter((x) => x.code === t.code));
      const rests = [t.planned - rows.reduce((a, x) => a + x.planned, 0)];
      for (const k of ['required', 'delayed'] as const) if (!t[k].hidden) rests.push(t[k].value! - rows.reduce((a, x) => a + (x[k].value ?? 0), 0));
      for (const n of rests) expect(n === 0 || n >= 5, `${t.code} ${rests}`).toBe(true);
    }
  });
});

describe('운영 대시보드에 저장한 값', () => {
  it('저장본은 지금 규칙 데이터로 다시 만든 값과 같다(다르면 npm run dummy:demand -- --write)', () => {
    expect(JSON.parse(JSON.stringify(buildDemandSample(realCur)))).toEqual(saved);
  });
  it('표는 많은 순 10줄까지, 숫자 1~4명은 어디에도 없고, "가상 학생 60명 기준"을 적는다', () => {
    const file = saved as unknown as DemandFile;
    for (const f of buildDemandView(file, '', realCur).filters) {
      const v = buildDemandView(file, f.id, realCur);
      expect(v.rows.length).toBeLessThanOrEqual(10);
      expect(v.basis).toContain('가상 학생 60명 기준');
      expect(v.csv).toContain('가상 학생 60명 기준');
      for (const x of v.rows) for (const n of [x.planned, x.required, x.delayed]) expect(n).not.toMatch(/^[1-4]명$/);
      expect(v.title + v.basis + v.csv).not.toContain('예측');
    }
  });
});
