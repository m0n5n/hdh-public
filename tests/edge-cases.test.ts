// 특이한 학생 경우(2026-11-30 품질 점검 ③): 학년별 자동 배치(lib/roadmap/auto-plan.ts)와 졸업 판정(lib/engine/evaluate.ts·graduation.ts)이
// 남은 학기 1개, 휴학 후 복학, 편입, 7학기 트랙 변경, 학점을 이미 다 채운 학생, 수강 기록이 빈 학생, 재수강에서 어긋나지 않는지 본다.
// 기준 학생은 김상상(가상, 2024학번 경제 트랙 두 개, 5학기 다님, 마지막 기록 2026-1). 숫자 기대값은 손으로 센 값이고, 나머지는 어느 경우에도 지켜야 할 규칙이다.
// 규정 해석이 필요한 것(편입 인정 학점, 7학기 신청이 8학기 적용인지)은 코드로 정하지 않고 it.todo와 GitHub [규정확인] 이슈로 남겼다.
import { describe, expect, it } from 'vitest';
import { selectBundle } from '../src/lib/curriculum/load';
import type { Student } from '../src/lib/curriculum/schema';
import { estimateGraduation, evaluate, termGpas } from '../src/lib/engine';
import { autoBases, autoPlanFor, checkChange } from '../src/lib/change';
import { calendarOf, checkRoadmap, criticalPath, planOnce, regularTerms, type AutoPlan } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, withStudent } from './fixtures';

const report = (s: Student) => evaluate(cur, selectBundle(cur, s), s);
const cal = (s: Student, term: number) => {
  const c = calendarOf(s, term);
  return `${c.year}-${c.semester}`;
};

/** 어느 자동 배치든 지켜야 할 규칙: 학기 한도, 그 학기에 열리는 과목만, 같은 과목 두 번 없음, 이미 통과한 과목 없음 */
function expectValidPlan(plan: AutoPlan, s: Student) {
  const passed = new Set(s.records.filter((r) => r.grade !== 'F' && r.grade !== 'NP').map((r) => r.code));
  const codes: string[] = [];
  for (const t of plan.terms) {
    expect(t.credits, `${t.term}학기 학점이 한도를 넘으면 안 된다`).toBeLessThanOrEqual(t.cap);
    for (const i of t.items) {
      if (!i.code) continue;
      codes.push(i.code);
      expect(cur.catalog.get(i.code)!.offered, `${i.code}는 ${t.calendar.year}-${t.calendar.semester}에 열려야 한다`).toContain(t.calendar.semester);
      expect(passed.has(i.code), `${i.code}는 이미 통과한 과목`).toBe(false);
    }
  }
  expect(new Set(codes).size).toBe(codes.length);
}

describe('남은 학기가 1개인 학생(7학기 마침)', () => {
  // 김상상 기록 그대로 7학기를 마쳤다고 둔다. 마지막 기록이 2026-1이고 순번이 기록보다 많으므로 다음 학기(8번째)는 2026-2
  const s = withStudent(kim, { completedTerms: 7 });

  it('남은 정규 학기는 8학기 하나(2026-2), 목표 졸업은 2027년 2월', () => {
    const r = regularTerms(s, roadmapFor(s));
    expect([r.terms, r.count, r.target]).toEqual([[8], 1, 8]);
    expect(cal(s, 8)).toBe('2026-2');
    expect(r.graduation.degree).toEqual({ year: 2027, month: 2 });
  });

  it('자동 배치는 8학기 한 학기만 쓰고 한도(18)를 지킨다. 남은 학점이 18보다 많으면 목표 학기엔 안 되고 한 학기 늦춘 안이 9학기까지 쓴다', () => {
    const main = planOnce(s, cur);
    expect(main.terms.map((t) => t.term)).toEqual([8]);
    expectValidPlan(main, s);
    expect(main.start.remainingCredits).toBeGreaterThan(18);
    expect(main.verdict.ok).toBe(false);
    const later = planOnce(s, cur, { targetTerm: 9 });
    expect(later.terms.map((t) => t.term)).toEqual([8, 9]);
    expectValidPlan(later, s);
  });

  it('학점만 보는 졸업 시기 어림도 8학기보다 늦다(남은 학점 ÷ 18을 올림)', () => {
    const r = report(s);
    const g = estimateGraduation(r, s.completedTerms, 18);
    expect(g.graduationTerm).toBe(7 + Math.max(Math.ceil(r.remaining.credits / 18), r.extracurricular.minTermsNeeded));
    expect(g.delayedTerms).toBeGreaterThan(0);
  });
});

describe('휴학 후 복학하는 학생', () => {
  // 5학기(2026-1까지) 마치고 2026-2·2027-1을 쉬고 2027-2에 복학
  const s = withStudent(kim, { upcomingTerm: '2027-2' });

  it('6·7·8번째 학기는 2027-2·2028-1·2028-2. 졸업은 2029년 2월로 밀리지만 남은 정규 학기는 3개 그대로', () => {
    expect([cal(s, 6), cal(s, 7), cal(s, 8)]).toEqual(['2027-2', '2028-1', '2028-2']);
    const r = regularTerms(s, roadmapFor(s));
    expect(r.count).toBe(3);
    expect(r.graduation.degree).toEqual({ year: 2029, month: 2 });
  });

  it('자동 배치는 복학 학기(2학기)부터 달력 학기에 열리는 과목만 넣는다(쉬지 않았을 때와 1·2학기가 같다)', () => {
    const plan = planOnce(s, cur);
    expect(plan.terms[0].calendar).toEqual({ year: 2027, semester: 2 });
    expectValidPlan(plan, s);
  });

  it('한 학기만 쉬면 1·2학기가 뒤바뀌고, 그래도 열리는 학기 규칙을 지킨다', () => {
    const one = withStudent(kim, { upcomingTerm: '2027-1' });
    expect(cal(one, 6)).toBe('2027-1');
    const plan = planOnce(one, cur);
    expect(plan.terms[0].calendar).toEqual({ year: 2027, semester: 1 });
    expectValidPlan(plan, one);
  });
});

describe('편입생(3학년으로 들어와 본교 기록이 없음)', () => {
  // 학생 값에는 편입 칸이 없다. 앞 학교 학점을 기록으로 넣지 않으면 본교 기록 없이 4학기를 마친 학생이 된다
  const s = withStudent(kim, { completedTerms: 4, records: [], upcomingTerm: '2027-1' });

  it('달력 학기는 복학·편입 학기(upcomingTerm)부터 이어진다: 5번째 학기 2027-1, 8번째 학기 2028-2', () => {
    expect([cal(s, 5), cal(s, 8)]).toEqual(['2027-1', '2028-2']);
  });

  it('upcomingTerm도 기록도 없으면 입학 연도부터 센다(2024-1 입학, 5번째 학기 2026-1)', () => {
    const bare = withStudent(kim, { completedTerms: 4, records: [] });
    expect(cal(bare, 5)).toBe('2026-1');
  });

  it('자동 배치가 멈추지 않고 규칙을 지킨다(4학기 × 18학점으로는 130학점을 채울 수 없어 목표 학기엔 안 됨)', () => {
    const plan = planOnce(s, cur);
    expect(plan.combinationError).toBeNull();
    expect(plan.terms.map((t) => t.term)).toEqual([5, 6, 7, 8]);
    expectValidPlan(plan, s);
    expect(plan.verdict.ok).toBe(false);
  });

  it.todo('편입 인정 학점과 학사편입생 교양 면제(학교 기준 확인 전, GitHub [규정확인] 이슈)');
});

describe('7학기에 트랙을 바꾸려는 학생', () => {
  const toBigdata = { type: 'slot', role: 'secondary', unit: 'track-bigdata' } as const;

  it('7번째 학기에 다니는 중(6학기 마침)이면 재학 학기 조건(3~7학기)을 채운다', () => {
    const c = checkChange(withStudent(kim, { completedTerms: 6 }), toBigdata, cur);
    const term = c.conditions.find((x) => x.kind === 'enrolled-term');
    expect(term).toMatchObject({ status: 'met', current: 7, from: 3, to: 7 });
    expect(c.verdict).not.toBe('not-now');
    expect(c.graduation).not.toBeNull();
  });

  it('8번째 학기(7학기 마침)면 지금은 안 됨', () => {
    const c = checkChange(withStudent(kim, { completedTerms: 7 }), toBigdata, cur);
    expect(c.conditions.find((x) => x.kind === 'enrolled-term')).toMatchObject({ status: 'unmet', current: 8 });
    expect(c.verdict).toBe('not-now');
  });

  it('7학기에 바꾸면 기존 제2트랙 전공 학점은 일반선택으로 넘어간다(학점 합은 그대로)', () => {
    const s = withStudent(kim, { completedTerms: 6 });
    const c = checkChange(s, toBigdata, cur);
    expect(c.credits!.convertedCredits).toBeGreaterThan(0);
    expect(c.after!.report.total.earned).toBe(c.before!.report.total.earned);
  });

  it.todo('7학기에 신청하면 8학기부터 적용되는지(학교 기준 확인 전, docs/verified-facts.md "확인할 것", GitHub [규정확인] 이슈)');
});

/** 남은 요건을 기록으로 모두 채운 학생(판정 엔진이 남은 것이 없다고 할 때까지 과목을 더한다) */
function completed(base: Student, completedTerms: number): Student {
  let s = withStudent(base, { completedTerms, extracurricularPoints: 800 });
  const term = '2026-1';
  const used = new Set(s.records.map((r) => r.code));
  const add = (code: string, area: Student['records'][number]['area']) => {
    used.add(code);
    s = withStudent(s, { extraRecords: [{ term, code, grade: 'A0', area }] });
  };
  const bundle = selectBundle(cur, s);
  for (let round = 0; round < 80; round++) {
    const r = report(s);
    if (r.remaining.credits === 0 && (r.liberalDetail?.done ?? true)) return s;
    const slot = r.slots.findIndex((x) => x.remaining > 0);
    if (slot >= 0) {
      const v = bundle.slots[slot];
      const next = r.slots[slot].missingRequired[0] ?? v.version.courses.find((c) => !used.has(c.code) && cur.catalog.has(c.code))?.code;
      if (next) {
        add(next, v.role);
        continue;
      }
    }
    const group = r.liberalDetail?.required.find((g) => !g.done);
    const groupCode = group?.options.find((c) => !used.has(c) && cur.catalog.has(c));
    if (groupCode) {
      add(groupCode, 'liberal');
      continue;
    }
    const area = r.liberalDetail?.distribution?.areas.find((a) => !a.done)?.name ?? (r.liberalDetail?.distribution?.needCredits ? r.liberalDetail.distribution.areas[0].name : null);
    const areaCode = area ? [...cur.catalog.values()].find((c) => !used.has(c.code) && c.liberalArea === area && (!c.liberalAreas?.length || c.liberalAreas.some((x) => x.from <= term && term <= x.to)))?.code : undefined;
    if (areaCode) {
      add(areaCode, 'liberal');
      continue;
    }
    const liberalLeft = r.liberal.required - r.liberal.earned;
    const pick = [...cur.catalog.values()].find((c) => !used.has(c.code) && !c.retired && c.liberalArts === liberalLeft > 0 && !bundle.slots.some((x) => x.version.courses.some((u) => u.code === c.code)));
    if (!pick) break;
    add(pick.code, liberalLeft > 0 ? 'liberal' : 'free');
  }
  throw new Error('요건을 다 채운 학생을 만들지 못했다');
}

describe('학점을 이미 다 채운 학생', () => {
  it('6학기를 마치고 다 채웠으면: 남은 학점 0, 넣을 과목 없음, 정규 8학기(2028년 2월)에 졸업(조기졸업 조건은 따로)', () => {
    const s = completed(kim, 6);
    const r = report(s);
    expect([r.remaining.credits, r.remaining.majorCredits, r.extracurricular.remaining]).toEqual([0, 0, 0]);
    const g = estimateGraduation(r, s.completedTerms, 18);
    expect([g.termsNeeded, g.graduationTerm, g.couldFinishEarly]).toEqual([0, 8, true]);
    const plan = planOnce(s, cur);
    expect(plan.terms.flatMap((t) => t.items)).toEqual([]);
    expect(plan.roadmapTerms).toEqual([]);
    expect(plan.verdict.ok).toBe(true);
    expect(plan.verdict.graduation.term).toBe(8);
    expect(checkRoadmap(s, roadmapFor(s), cur).complete).toBe(true);
  });

  it('8학기를 마치고 다 채웠으면 8학기에 졸업한 것으로 본다(학점 어림)', () => {
    const s = completed(kim, 8);
    const g = estimateGraduation(report(s), s.completedTerms, 18);
    expect([g.termsNeeded, g.graduationTerm, g.delayedTerms]).toEqual([0, 8, 0]);
    expect(checkRoadmap(s, roadmapFor(s), cur).graduationTerm).toBe(8);
  });

  it('8학기를 마치고 다 채웠으면 자동 배치는 넣을 과목이 없고 판정은 통과', () => {
    const plan = planOnce(completed(kim, 8), cur);
    expect(plan.terms.flatMap((t) => t.items)).toEqual([]);
    expect(plan.verdict.ok).toBe(true);
  });

  // 알려진 버그(docs/code-review.md 4번, GitHub [버그] 이슈): 목표 학기 기본값(다음 학기 = 9)을 그대로 보여 9학기 초과학기 졸업이라고 한다(홈의 criticalPath도 9학기).
  // 한 번 고쳤다가 Codex 교차검증에서 회귀 두 건(9학기 비교과로 요건을 채우는 학생·직접 고른 목표 학기)이 나와 되돌렸다.
  // 예상 실패는 졸업 학기 비교에만 건다(계산이 멈추거나 과목이 들어가는 회귀는 바로 위 시험이 잡는다). 고쳐지면 it.fails를 it으로 바꾼다
  it('8학기를 마치고 다 채웠으면 자동 배치도 8학기 졸업이라고 한다(9학기 초과학기라고 하지 않음)', () => {
    const graduation = planOnce(completed(kim, 8), cur).verdict.graduation;
    expect([graduation.term, graduation.overtime]).toEqual([8, false]);
  });
});

// #79를 한 번 고쳤다가 되돌리게 한 회귀 두 건(docs/code-review.md 2절 수정안 A)을 고정한다
describe('#79 회귀: 9학기가 맞는 두 경우', () => {
  const activity = { kind: 'activity' as const, name: '9학기 비교과', points: 100, status: 'planned' as const };

  it('① 8학기 마침·비교과 700점·9학기에 100점 활동: 9학기까지 다녀야 한다(비교과만 있는 학기도 다니는 학기)', () => {
    const s = withStudent(completed(kim, 8), { extracurricularPoints: 700 });
    const roadmap = roadmapFor(s, [{ term: 9, items: [activity] }]);
    // 자동 배치(기본 조건): 넣을 과목은 없고, 교과·비교과 모두 채우며, 졸업은 9학기
    const plan = autoPlanFor(s, roadmap, autoBases(s, roadmap, cur, null)[0], cur).main;
    expect(plan.terms.flatMap((t) => t.items)).toEqual([]);
    expect([plan.verdict.ok, plan.verdict.points, plan.verdict.graduation.term]).toEqual([true, 0, 9]);
    // 홈(졸업 내비)도 9학기
    expect(criticalPath(s, roadmap, cur).graduation.term).toBe(9);
  });

  it('① 같은 학생이 9학기 활동을 빼면: 학점은 8학기에 다 채우고 비교과 100점이 모자란다(#77 교과·비교과 나누기)', () => {
    const s = withStudent(completed(kim, 8), { extracurricularPoints: 700 });
    const roadmap = roadmapFor(s);
    const plan = autoPlanFor(s, roadmap, autoBases(s, roadmap, cur, null)[0], cur).main;
    expect([plan.verdict.ok, plan.verdict.points, plan.verdict.graduation.term]).toEqual([true, 100, 8]);
    const nav = criticalPath(s, roadmap, cur);
    expect([nav.graduation.term, nav.check.shortfall?.points, nav.check.complete]).toEqual([8, 100, false]);
  });

  it('② 6학기 마침·요건 충족·목표 9학기를 직접 고름: 9학기 그대로', () => {
    const s = completed(kim, 6);
    expect(planOnce(s, cur, { targetTerm: 9 }).verdict.graduation.term).toBe(9);
    // 고르지 않으면 정규 8학기
    expect(planOnce(s, cur).verdict.graduation.term).toBe(8);
  });

  it('8학기를 마치고 다 채운 학생은 홈(졸업 내비)도 8학기, 초과학기 아님', () => {
    const s = completed(kim, 8);
    const g = criticalPath(s, roadmapFor(s), cur).graduation;
    expect([g.term, g.overtime]).toEqual([8, false]);
  });

  it('8학기를 마쳤지만 학점이 남은 학생은 9학기', () => {
    const s = withStudent(kim, { completedTerms: 8 });
    expect(planOnce(s, cur).verdict.graduation.term).toBeGreaterThanOrEqual(9);
    expect(criticalPath(s, roadmapFor(s), cur).graduation.term).toBeGreaterThanOrEqual(9);
  });
});

describe('수강 기록이 빈 학생(입학 전 신입생)', () => {
  const s = withStudent(kim, { admissionYear: 2026, completedTerms: 0, records: [], extracurricularPoints: 0, upcomingTerm: undefined });

  it('판정: 이수 0학점, 남은 학점 130 이상, 평점 없음(오류 없이)', () => {
    const r = report(s);
    expect(r.total.earned).toBe(0);
    expect(r.remaining.credits).toBeGreaterThanOrEqual(130);
    expect(r.gpa).toMatchObject({ value: null, ok: null });
    expect(termGpas(cur, selectBundle(cur, s), s)).toEqual([]);
  });

  it('학기는 입학 연도부터: 1번째 2026-1, 8번째 2029-2 → 2030년 2월 졸업 목표', () => {
    expect([cal(s, 1), cal(s, 8)]).toEqual(['2026-1', '2029-2']);
    expect(regularTerms(s, null).graduation.degree).toEqual({ year: 2030, month: 2 });
  });

  it('후기 입학(entrySemester 2)이면 1번째 학기가 2026-2', () => {
    expect(cal(withStudent(s, { entrySemester: 2 }), 1)).toBe('2026-2');
  });

  it('자동 배치는 1~8학기를 모두 쓰고 규칙을 지킨다', () => {
    const plan = planOnce(s, cur);
    expect(plan.terms.map((t) => t.term)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expectValidPlan(plan, s);
  });
});

describe('재수강', () => {
  // 손으로 센 값: 경제원론I(CTS0013, 3학점)을 2024-1 F → 2024-2 A+로 재수강, 미시경제학(R013012, 3학점) B0.
  // 재수강 성적은 마지막 성적만 인정하고 A0(4.0)까지(common.json retake.maxGrade) → 평점 (4.0×3 + 3.0×3) / 6 = 3.5, 이수 6학점
  const base = withStudent(kim, {
    records: [
      { term: '2024-1', code: 'CTS0013', grade: 'F', area: 'primary' },
      { term: '2024-2', code: 'CTS0013', grade: 'A+', area: 'primary' },
      { term: '2024-2', code: 'R013012', grade: 'B0', area: 'primary' },
    ],
  });

  it('F 뒤 A+: 학점은 한 번만(6학점), 평점은 A0 상한으로 3.5, 재수강으로 표시', () => {
    const r = report(base);
    expect(r.total.earned).toBe(6);
    expect(r.gpa.value).toBe(3.5);
    expect(r.issues).toContainEqual({ kind: 'retaken', code: 'CTS0013' });
  });

  it('학기별 평점은 그 학기 성적 그대로: 2024-1은 F(0.0), 2024-2는 (4.0 + 3.0) / 2 = 3.5', () => {
    const t = termGpas(cur, selectBundle(cur, base), base);
    expect(t.map((x) => [x.term, x.credits, x.exact])).toEqual([
      ['2024-1', 3, 0],
      ['2024-2', 6, 3.5],
    ]);
  });

  it('B0 뒤 F: 마지막 성적(F)만 인정해 학점이 없어지고(3학점), 그 과목을 다시 계획할 수 있다(이미 통과로 보지 않음)', () => {
    const s = withStudent(kim, {
      records: [
        { term: '2024-1', code: 'CTS0013', grade: 'B0', area: 'primary' },
        { term: '2024-2', code: 'CTS0013', grade: 'F', area: 'primary' },
        { term: '2024-2', code: 'R013012', grade: 'B0', area: 'primary' },
      ],
    });
    const r = report(s);
    expect(r.total.earned).toBe(3);
    expect(r.gpa.value).toBe(1.5);
    const check = checkRoadmap(s, roadmapFor(s, [{ term: 6, items: [{ kind: 'course', code: 'CTS0013', area: 'primary', status: 'planned' }] }]), cur);
    expect(check.problems.filter((p) => p.kind === 'already-passed')).toEqual([]);
  });

  it('성적표의 재수강 표시(R)만 있고 앞 성적이 없어도 A0 상한: A+ 하나면 평점 4.0', () => {
    const s = withStudent(kim, { records: [{ term: '2024-2', code: 'CTS0013', grade: 'A+', area: 'primary', retake: true }] });
    expect(report(s).gpa.value).toBe(4);
  });

  it('자동 배치는 재수강으로 통과한 과목을 다시 넣지 않는다', () => {
    const s = withStudent(kim, { extraRecords: [{ term: '2026-1', code: 'R013012', grade: 'B+', area: 'primary', retake: true }] });
    const plan = planOnce(s, cur);
    expect(plan.terms.flatMap((t) => t.items.map((i) => i.code))).not.toContain('R013012');
    expectValidPlan(plan, s);
  });
});
