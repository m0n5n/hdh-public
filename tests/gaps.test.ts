// "졸업까지 할 일"(AL-3, lib/roadmap/gaps.ts): 못 채운 요건이 빠짐없이 나오고, 다 채운 요건은 나오지 않고, 권하는 과목을 넣어도 로드맵 점검에 새 오류가 없는지.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur } from '../src/features/demo/data';
import { basisAssessment } from '../src/features/status/basis';
import { buildGapRows, gapEffectText } from '../src/features/status/gapViewModel';
import { referenceRoadmap } from '../src/lib/change';
import { demoStudents, type DemoStudentId } from '../src/lib/school';
import { ADVISORY_PROBLEMS, checkRoadmap, criticalPath, gapEffect, requirementGaps, withGapPick, type Roadmap, type RequirementGap } from '../src/lib/roadmap';
import type { Student } from '../src/lib/curriculum/schema';

const NOW = { year: 2026, semester: 2 } as const;
const STUDENTS = demoStudents();
const IDS = Object.keys(STUDENTS) as DemoStudentId[];
const planOf = (id: DemoStudentId, s: Student) => referenceRoadmap(s, buildInitialRoadmap(id, s), cur).roadmap;
function gapsOf(s: Student, r: Roadmap, mode: 'current' | 'plan' | null = null) {
  const b = basisAssessment(s, r, cur, mode, NOW);
  return { report: b.assessment.report, gaps: requirementGaps({ student: s, roadmap: r, cur, report: b.assessment.report, attending: !!b.basis.current }) };
}
const picksOf = (g: RequirementGap) => (g.action.kind === 'put' ? [g.action.pick] : g.action.kind === 'pick' ? g.action.picks : []);
/** 앞으로의 계획 과목을 모두 뺀 로드맵(활동·이번 학기 수강 중은 그대로) */
const emptyPlan = (r: Roadmap): Roadmap => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'credits' || (i.kind === 'course' && i.status === 'planned'))) })) });
const without = (r: Roadmap, code: string): Roadmap => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'course' && i.code === code)) })) });

describe('못 채운 요건이 빠짐없이, 다 채운 요건은 없이(체험 학생 8명)', () => {
  it.each(IDS)('%s', (id) => {
    const s = STUDENTS[id];
    const { report, gaps } = gapsOf(s, planOf(id, s));
    const ids = gaps.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const slot of report.slots) {
      const mine = gaps.filter((g) => g.id.startsWith(`major:${slot.unitId}:`));
      // 이 전공에서 더 들어야 할 학점(엔진)과 줄의 학점 합이 같다
      expect(mine.reduce((a, g) => a + g.amount, 0), slot.unitName).toBe(slot.remaining);
      for (const g of mine) expect(slot.byCategory[g.category!].earned, g.id).toBeLessThan(slot.byCategory[g.category!].required);
    }
    const d = report.liberalDetail!;
    expect(gaps.filter((g) => g.kind === 'liberal-group').map((g) => g.unitName)).toEqual(d.required.filter((x) => !x.done).map((x) => x.label));
    expect(ids.includes('liberal:areas')).toBe((d.distribution?.needAreas ?? 0) > 0 || (d.distribution?.needCredits ?? 0) > 0);
    const liberal = gaps.filter((g) => g.id.startsWith('liberal:')).reduce((a, g) => a + g.amount, 0);
    expect(liberal).toBeGreaterThanOrEqual(Math.max(0, report.liberal.required - report.liberal.earned));
    if (report.liberal.earned >= report.liberal.required) expect(ids).not.toContain('liberal:credits');
    expect(gaps.find((g) => g.id === 'free')?.amount ?? 0).toBe(Math.max(0, report.free.required - report.free.earned));
    expect(gaps.find((g) => g.id === 'points')?.amount ?? 0).toBe(report.extracurricular.remaining);
    expect(ids.includes('gpa')).toBe(report.gpa.ok === false);
    expect(ids).toContain('exam');
    // 학점 줄을 모두 더하면 엔진의 남은 학점 이상
    expect(gaps.filter((g) => ['major', 'liberal-group', 'liberal-area', 'liberal', 'free', 'total'].includes(g.kind)).reduce((a, g) => a + g.amount, 0)).toBeGreaterThanOrEqual(report.remaining.credits);
  });

  it('로드맵대로 다 마친 기준에서는 학점 할 일이 남지 않는다', () => {
    for (const id of IDS) {
      const { gaps } = gapsOf(STUDENTS[id], planOf(id, STUDENTS[id]), 'plan');
      expect(gaps.filter((g) => g.kind !== 'exam').map((g) => g.id), id).toEqual([]);
    }
  });
});

describe('해결 버튼', () => {
  it('권하는 과목은 모두, 넣어도 로드맵 점검에 새 오류가 생기지 않는다(지금 계획 · 계획을 비운 로드맵)', () => {
    let tried = 0;
    for (const id of IDS) {
      const s = STUDENTS[id];
      for (const r of [planOf(id, s), emptyPlan(planOf(id, s))]) {
        const before = checkRoadmap(s, r, cur);
        const known = new Set(before.problems.map((p) => JSON.stringify(p)));
        for (const g of gapsOf(s, r).gaps)
          for (const pick of picksOf(g)) {
            const next = withGapPick(r, pick, cur);
            const after = checkRoadmap(s, next, cur);
            expect(after.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind) && !known.has(JSON.stringify(p))), `${id} ${g.id} ${pick.code}`).toEqual([]);
            expect(after.graduationTerm).toBeLessThanOrEqual(before.graduationTerm);
            expect(next.terms.find((t) => t.term === pick.term)!.items.filter((i) => i.kind === 'course' && i.code === pick.code)).toHaveLength(1);
            tried++;
          }
      }
    }
    expect(tried).toBeGreaterThan(30);
  }, 60_000);

  it('송바름: 로드맵에서 국제금융론을 빼면 "2027-1에 넣기"가 나오고, 넣으면 계획 뒤 모자란 학점이 준다', () => {
    const s = STUDENTS.song;
    const full = planOf('song', s);
    // R01F003 국제금융론: 1학기에만 열리는 금융·데이터분석트랙 전공필수
    const cut = without(full, 'R01F003');
    const { gaps } = gapsOf(s, cut);
    const gap = gaps.find((g) => g.category === '전공필수' && g.courses.includes('R01F003'))!;
    expect(gap.action).toMatchObject({ kind: 'put', pick: { code: 'R01F003', term: 7, retake: false } });
    expect(gap.reason).toEqual({ kind: 'one-semester', code: 'R01F003', semester: 1 });
    expect(gap.urgency).toBe('delay');
    const row = buildGapRows(gaps, s, cut, cur, 0).find((r) => r.id === gap.id)!;
    expect(row).toMatchObject({ title: '제1트랙 전공필수 3학점', line: '국제금융론은 1학기에만 열려요', button: '2027-1에 넣기' });
    const next = withGapPick(cut, picksOf(gap)[0], cur);
    expect(gapEffectText(gapEffect(s, cut, next, cur), s, next)).toContain('계획 뒤 모자란 학점 3 → 0');
    // 달라지지 않으면 말하지 않는다
    expect(gapEffectText(gapEffect(s, full, full, cur), s, full)).toBeNull();
  });

  it('과목을 고르면 같은 영역의 빈 학점 칸과 바꾼다(학기 학점이 늘지 않는다)', () => {
    const s = STUDENTS.park;
    const r = planOf('park', s);
    const pick = picksOf(gapsOf(s, r).gaps.find((g) => g.id === 'free')!)[0];
    const credits = (x: Roadmap) => checkRoadmap(s, x, cur).terms.find((t) => t.term === pick.term)!.credits;
    expect(credits(withGapPick(r, pick, cur))).toBe(credits(r));
  });

  it('순서: 놓치면 밀리는 것 → 이번에 신청할 것 → 나머지, 졸업 내비를 넘겨도 같은 결과', () => {
    const U = { delay: 0, apply: 1, rest: 2 };
    for (const id of IDS) {
      const s = STUDENTS[id];
      const r = planOf(id, s);
      const { report, gaps } = gapsOf(s, r);
      const u = gaps.map((g) => U[g.urgency]);
      expect(u, id).toEqual([...u].sort((a, b) => a - b));
      expect(requirementGaps({ student: s, roadmap: r, cur, report, attending: !!basisAssessment(s, r, cur, null, NOW).basis.current, nav: criticalPath(s, r, cur) })).toEqual(gaps);
    }
  });
});
