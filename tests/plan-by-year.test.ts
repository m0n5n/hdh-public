// 자동 배치가 학년을 본다(AM-1). 이수 학년은 2026년 시간표의 이수 학년(src/data/timetable/years.json)이고 권장으로만 쓴다.
// 우선순위: 졸업 시기 → 개설 학기 · 학기 한도 · 선수과목 → 한 학기 전공기초·전공필수 4과목 이하 → 두 학년 이상 이르지 않게 → 학기 학점을 고르게(4학년은 두 과목 가볍게, 고르지 않은 칸은 나눠서, D-079).
import { describe, expect, it } from 'vitest';
import dummyJson from '../src/data/dummy/students.json';
import t1 from '../src/data/timetable/2026-1.json';
import t2 from '../src/data/timetable/2026-2.json';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { reviewOf, buildReviewView } from '../src/features/roadmap/review';
import { goalCourseCodes } from '../src/lib/career/goalCourses';
import { referenceRoadmap } from '../src/lib/change';
import { courseYearOf, gradeOfTerm, yearsEarly } from '../src/lib/curriculum/course-year';
import { StudentSchema, type Student } from '../src/lib/curriculum/schema';
import { balanceUnits, pickPlan, REQUIRED_PER_TERM, SENIOR_FLOOR, SENIOR_LIGHTER, type AutoPlan, type Roadmap, type Unit } from '../src/lib/roadmap';
import { cur, lee, roadmapFor } from './fixtures';

const unit = (term: number, patch: Partial<Unit> = {}): Unit => ({ term, credits: 3, required: false, year: null, allowed: [1, 2, 3, 4, 5, 6, 7, 8], requires: [], ...patch });
const caps = (...terms: number[]) => terms.map((term) => ({ term, cap: 18 }));
const count = (at: number[], pick: (i: number) => boolean = () => true) => at.reduce<Record<number, number>>((a, t, i) => (pick(i) ? { ...a, [t]: (a[t] ?? 0) + 1 } : a), {});

interface Case {
  name: string;
  student: Student;
  roadmap: Roadmap;
  plan: AutoPlan | null;
}
const planOf = (student: Student, roadmap: Roadmap, prefer: string[] = []): Case => {
  const ref = referenceRoadmap(student, roadmap, cur, undefined, prefer);
  return { name: student.name ?? '', student, roadmap: ref.roadmap, plan: ref.result ? pickPlan(ref.result).plan : null };
};
const trial = STUDENT_ORDER.map((id) => {
  const s = STUDENTS[id];
  const r = buildInitialRoadmap(id, s);
  return { ...planOf(s, r, goalCourseCodes(s, r, cur)), name: id };
});
const dummies = dummyJson.students.map((d, i) => {
  const s = StudentSchema.parse(d.student);
  return { ...planOf(s, roadmapFor(s)), name: `더미 ${i + 1}` };
});

describe('이수 학년 자료', () => {
  it('두 학기 시간표의 이수 학년 가운데 가장 낮은 값이고, 전학년뿐이거나 시간표에 없는 과목은 null', () => {
    const seen = new Map<string, number>();
    for (const c of [...t1.courses, ...t2.courses]) if (c.year !== null) seen.set(c.code, Math.min(seen.get(c.code) ?? 4, c.year));
    // 시간표 파일은 과목마다 첫 줄의 학년만 남기므로, 원자료의 모든 줄을 본 이 값은 그보다 낮거나 같다
    for (const [code, year] of seen) expect(courseYearOf(code), code).toBeLessThanOrEqual(year);
    expect(courseYearOf('없는과목')).toBeNull();
    expect(yearsEarly('없는과목', 1)).toBe(0);
  });

  it('학기 순번의 학년: 추가 학기는 4학년으로 본다', () => {
    expect([1, 2, 3, 4, 7, 8, 9, 12].map(gradeOfTerm)).toEqual([1, 1, 2, 2, 4, 4, 4, 4]);
  });
});

describe('학기 고르기(balanceUnits)', () => {
  it('전공필수 6과목이 한 학기에 있으면 4과목 이하로 나눈다', () => {
    const units = [...Array.from({ length: 6 }, () => unit(3, { required: true })), ...Array.from({ length: 6 }, () => unit(4))];
    const at = balanceUnits(units, caps(3, 4));
    expect(Math.max(...Object.values(count(at, (i) => units[i].required)))).toBeLessThanOrEqual(REQUIRED_PER_TERM);
    expect(count(at)).toEqual({ 3: 6, 4: 6 });
  });

  it('4학년 과목을 2학년에 두지 않는다. 열리는 학기가 거기뿐이면 그대로 둔다(권장)', () => {
    const terms = caps(3, 4, 5, 6, 7, 8);
    expect(gradeOfTerm(balanceUnits([unit(3, { year: 4 }), unit(8)], terms)[0])).toBeGreaterThanOrEqual(3);
    expect(balanceUnits([unit(3, { year: 4, allowed: [3] }), unit(8)], terms)[0]).toBe(3);
  });

  it('학점을 고르게 나누되 학기 한도를 넘기지 않는다', () => {
    const at = balanceUnits([...Array.from({ length: 6 }, () => unit(5)), ...Array.from({ length: 2 }, () => unit(6))], caps(5, 6));
    expect(count(at)).toEqual({ 5: 4, 6: 4 });
  });

  it('4학년은 앞 학년보다 가볍다(D-079): 3학년 두 학기와 4학년 두 학기에 20과목이면 6 · 6 · 4 · 4', () => {
    const at = balanceUnits(Array.from({ length: 20 }, (_, i) => unit([5, 6, 7, 8][i % 4])), caps(5, 6, 7, 8));
    expect(count(at)).toEqual({ 5: 6, 6: 6, 7: 4, 8: 4 });
    expect(SENIOR_LIGHTER).toBe(6);
    // 4학년에만 열리는 과목은 그대로 4학년에
    expect(count(balanceUnits(Array.from({ length: 6 }, () => unit(7, { allowed: [7] })), caps(5, 7)))).toEqual({ 7: 6 });
  });

  it('가볍게 해도 4학년은 12학점 아래로 내리지 않는다(성적우수장학금). 남은 학점이 모자라면 그대로 둔다', () => {
    expect(SENIOR_FLOOR).toBe(12);
    // 9과목: 6 · 3으로 나누지 않고 5 · 4
    expect(count(balanceUnits(Array.from({ length: 9 }, () => unit(6)), caps(6, 7)))).toEqual({ 6: 5, 7: 4 });
    expect(count(balanceUnits(Array.from({ length: 3 }, () => unit(7)), caps(7)))).toEqual({ 7: 3 });
  });

  it('한 학기는 되도록 여섯 과목까지: 1학점 칸은 과목이 적은 학기로 간다', () => {
    // 6학기 일곱 과목(18학점), 7학기 네 과목(12학점): 4학년이 가벼워 학점만 보면 그대로다
    const units = [...Array.from({ length: 5 }, () => unit(6)), unit(6, { credits: 2 }), unit(6, { credits: 1, slot: true }), ...Array.from({ length: 4 }, () => unit(7))];
    const at = balanceUnits(units, caps(6, 7));
    expect(count(at)).toEqual({ 6: 6, 7: 5 });
  });

  it('고르지 않은 칸이 한 학기에 몰리지 않는다(D-079)', () => {
    const units = [...Array.from({ length: 8 }, () => unit(3)), ...Array.from({ length: 4 }, () => unit(4, { slot: true }))];
    const at = balanceUnits(units, caps(3, 4));
    expect(count(at)).toEqual({ 3: 6, 4: 6 });
    expect(count(at, (i) => !!units[i].slot)).toEqual({ 3: 2, 4: 2 });
  });

  it('선수과목은 늘 앞 학기에 있다', () => {
    const units = [unit(3, { required: true }), unit(4, { requires: [0] }), unit(5, { requires: [1] }), unit(3), unit(3), unit(3), unit(3)];
    const at = balanceUnits(units, caps(3, 4, 5));
    expect(at[0]).toBeLessThan(at[1]);
    expect(at[1]).toBeLessThan(at[2]);
  });

  it('필수 몰림이 이수 학년보다, 이수 학년이 학점 고르기보다 먼저다', () => {
    // 4학년 필수 5과목: 3학기와 7학기뿐이면 한 과목은 이르더라도 3학기로 보내 4과목 이하를 지킨다
    const five = Array.from({ length: 5 }, () => unit(7, { required: true, year: 4 }));
    expect(count(balanceUnits(five, caps(3, 7)))).toEqual({ 3: 1, 7: 4 });
    // 필수가 아니면 학점이 쏠려도 2학년으로 당기지 않는다
    expect(count(balanceUnits(Array.from({ length: 5 }, () => unit(7, { year: 4 })), caps(3, 7)))).toEqual({ 7: 5 });
  });
});

describe('체험 학생 8명 + 더미 60명', () => {
  it('졸업 시기가 늦어진 학생이 없다: 목표 학기 안에 채우고, 처음 배치가 쓰던 학기만 쓴다', () => {
    expect(trial).toHaveLength(8);
    expect(dummies).toHaveLength(60);
    // 전 값(main baa4467)과의 비교는 docs/measure/plan-by-year.md. 여기서는 손으로 확인한 네 명을 고정한다
    const of = (id: string) => trial.find((c) => c.name === id)!.plan!;
    const degree = (id: string) => [of(id).verdict.graduation.degree, of(id).verdict.remainingCredits];
    expect(degree('lee')).toEqual([{ year: 2030, month: 2 }, 0]);
    expect(degree('song')).toEqual([{ year: 2028, month: 8 }, 0]);
    expect(degree('lim')).toEqual([{ year: 2028, month: 2 }, 0]);
    expect(degree('oh')).toEqual([{ year: 2028, month: 8 }, 0]);
  });

  it('학기 한도 · 개설 학기를 지킨다', () => {
    for (const c of [...trial, ...dummies]) {
      for (const t of c.plan?.terms ?? []) {
        expect(t.credits, c.name).toBeLessThanOrEqual(t.cap);
        expect(t.credits, c.name).toBe(t.items.reduce((a, i) => a + i.credits, 0));
        for (const i of t.items) if (i.code) expect(cur.catalog.get(i.code)!.offered, `${c.name} ${i.code}`).toContain(t.calendar.semester);
      }
    }
  });

  it('두 학년 이상 이른 과목과 필수가 4과목을 넘는 학기는 없거나, 풀 수 없는 까닭이 함께 있다', () => {
    for (const c of [...trial, ...dummies]) {
      for (const t of c.plan?.terms ?? []) {
        const required = t.items.filter((i) => i.category === '전공기초' || i.category === '전공필수').length;
        const heavy = c.plan!.relaxed.find((r) => r.kind === 'heavy' && r.term === t.term);
        expect(!!heavy, `${c.name} ${t.term}학기 필수 ${required}`).toBe(required > REQUIRED_PER_TERM);
        for (const i of t.items) if (i.code && yearsEarly(i.code, t.term) >= 2) expect(c.plan!.relaxed.some((r) => r.kind === 'early' && r.code === i.code), `${c.name} ${i.code}`).toBe(true);
      }
    }
  });

  it('자동 배치 직후 진단이 "몰려 있어요" · "이른 과목"이라고 하지 않는다(풀 수 없는 경우만 예외, 까닭과 함께)', () => {
    const exceptions: string[] = [];
    for (const c of [...trial, ...dummies]) {
      const items = reviewOf({ student: c.student, roadmap: c.roadmap, cur }).items;
      const load = items.find((i) => i.id === 'load');
      const early = items.find((i) => i.id === 'early');
      if (load?.id === 'load' && load.requiredHeavy) {
        const why = c.plan?.relaxed.find((r) => r.kind === 'heavy' && r.term === load.requiredHeavy!.term);
        expect(why, `${c.name}: 까닭 없이 ${load.requiredHeavy.term}학기에 필수 ${load.requiredHeavy.count}과목`).toBeTruthy();
        exceptions.push(`${c.name}: ${why!.why}`);
      }
      if (early?.id === 'early') expect(early.courses, c.name).toEqual([]);
    }
    // 지금 데이터에는 예외가 없다. 더미 45는 남은 학기가 하나뿐인데 전공기초·전공필수가 5과목 남아 나눌 학기가 없다(진단은 전공필수만 세어 걸리지 않는다)
    expect(exceptions).toEqual([]);
    expect(dummies[44].plan!.relaxed).toMatchObject([{ kind: 'heavy', count: 5, why: 'few-terms' }]);
  });

  it('4학년은 앞 학년보다 무겁지 않고, 고를 칸이 한 학기에 몰리지 않는다(D-079)', () => {
    const slots = (r: Roadmap, term: number) => r.terms.find((t) => t.term === term)?.items.filter((i) => i.kind === 'credits').length ?? 0;
    const credits = (r: Roadmap, term: number) =>
      (r.terms.find((t) => t.term === term)?.items ?? []).reduce((n, i) => n + (i.kind === 'course' ? (cur.catalog.get(i.code)?.credits ?? 0) : i.kind === 'credits' ? i.credits : 0), 0);
    let lighter = 0;
    let all = 0;
    for (const { name, student, roadmap, plan } of [...trial, ...dummies]) {
      const from = student.completedTerms + 1;
      // 3학년 두 학기와 4학년 두 학기가 모두 남은 학생만 견준다
      if (!plan || from > 5 || student.completedTerms >= 8) continue;
      const junior = credits(roadmap, 5) + credits(roadmap, 6);
      const senior = credits(roadmap, 7) + credits(roadmap, 8);
      all++;
      if (senior < junior) lighter++;
      expect(senior, `${name} 3학년 ${junior} · 4학년 ${senior}`).toBeLessThanOrEqual(junior + 3);
      for (const t of [7, 8]) expect(credits(roadmap, t), `${name} ${t}학기`).toBeGreaterThanOrEqual(SENIOR_FLOOR);
      const each = [5, 6, 7, 8].map((t) => slots(roadmap, t));
      expect(Math.max(...each), `${name} 고를 칸 ${each}`).toBeLessThanOrEqual(6);
    }
    expect(all).toBeGreaterThan(10);
    expect(lighter / all).toBeGreaterThan(0.8);
  });

  it('추가 학기(9학기~)에는 고르게 하려고 학점을 더 옮기지 않는다(등록금이 학점에 따라 달라진다)', () => {
    for (const c of [...trial, ...dummies]) {
      const terms = c.plan?.terms.filter((t) => t.items.length > 0) ?? [];
      const extra = terms.filter((t) => t.term > 8);
      const regular = terms.filter((t) => t.term <= 8);
      if (extra.length === 0 || regular.length === 0) continue;
      expect(Math.min(...regular.map((t) => t.credits)), c.name).toBeGreaterThanOrEqual(extra[0].credits);
    }
  });

  it('같은 입력이면 같은 결과', () => {
    const again = planOf(lee, roadmapFor(lee));
    expect(planOf(lee, roadmapFor(lee))).toEqual(again);
  });
});

describe('이새로이: 자동 배치와 진단', () => {
  const c = trial.find((x) => x.name === 'lee')!;
  it('4학년 과목이 2학년에 있지 않고, 마지막 학기가 비지 않는다', () => {
    for (const code of c.plan!.terms.filter((t) => t.term <= 4).flatMap((t) => t.items.flatMap((i) => i.code ?? []))) expect(courseYearOf(code) ?? 0, code).toBeLessThan(4);
    expect(c.plan!.terms.at(-1)!.credits).toBeGreaterThanOrEqual(12);
  });

  it('진단이 고르지 않은 칸을 센다: 12개(33학점)', () => {
    const open = buildReviewView(reviewOf({ student: c.student, roadmap: c.roadmap, cur }), cur).cards.find((x) => x.id === 'open')!;
    expect([open.status, open.text]).toEqual(['look', '아직 과목을 고르지 않은 칸 12개(33학점)']);
  });

  it('학생이 고른 로드맵(chosen)은 저절로 바뀌지 않는다', () => {
    const chosen = { ...c.roadmap, chosen: true };
    expect(referenceRoadmap(c.student, chosen, cur).roadmap).toBe(chosen);
  });
});
