// X-1(2026-12-01): 화면마다 다른 졸업 시기(#76), 비교과만 모자랄 때의 결론(#77), Wrapped 학기 경계(#80).
// 체험 학생의 처음 대표 로드맵은 앱과 같은 함수(features/demo/data.ts buildInitialRoadmap)로 만든다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { buildNavViewModel } from '../src/features/navigate/viewModel';
import { expectedGraduation } from '../src/features/numbers';
import { buildQuickResult, prefillAnswers } from '../src/features/quickPlan/viewModel';
import { buildAutoPlan } from '../src/features/roadmap/autoPlan';
import { planSummaryBase, planSummaryOf } from '../src/features/summary/compute';
import { planHeadline, whenAnswer } from '../src/features/summary/viewModel';
import { autoBases, autoPlanFor, checkChange, referenceRoadmap } from '../src/lib/change';
import { buildCard } from '../src/lib/consult/card';
import type { Student } from '../src/lib/curriculum/schema';
import { assess } from '../src/lib/engine';
import { demoStudents, DEMO_STUDENT_IDS, type DemoStudentId } from '../src/lib/school';
import { checkRoadmap, graduationCalendar, inProgressOf, regularTerms, studentThrough, withCombination, type Roadmap } from '../src/lib/roadmap';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { termWrapped } from '../src/lib/roadmap/wrapped';
import { cur, kim, roadmapFor, withStudent } from './fixtures';

const STUDENTS = demoStudents();
const labels = ko.autoPlan.customName;
const degreeOf = (s: Student, term: number) => {
  const g = graduationCalendar(s, term);
  return ko.nav.degree(g.degree.year, g.degree.month);
};

/** 앱이 처음 만드는 대표 로드맵 → 기준 계획(홈·로드맵·이수 현황·졸업 내비가 함께 쓰는 값) */
function screensOf(id: DemoStudentId) {
  const s = STUDENTS[id];
  const stored = buildInitialRoadmap(id, s);
  const ref = referenceRoadmap(s, stored, cur, labels);
  const roadmap: Roadmap = ref.roadmap;
  const base = planSummaryBase({ student: s, representative: roadmap, reference: ref, isDept: false, cur });
  const home = planSummaryOf({ student: s, representative: roadmap, reference: ref, isDept: false, cur }, base);
  const auto = buildAutoPlan({ student: s, roadmap, cur, basis: 'now' });
  const quick = buildQuickResult({ student: s, roadmap, cur, isDept: false, answers: { ...prefillAnswers(s), change: null } });
  // 트랙 바꾸면?의 "지금 그대로"(before): 어느 단위로 바꾸는 요청이든 같다
  const other = [...cur.units.keys()].find((u) => u.startsWith('track-') && !Object.values(s.slots).includes(u))!;
  const change = checkChange(s, { type: 'slot', role: s.slots.secondary ? 'secondary' : 'primary', unit: other }, cur, { inProgress: inProgressOf(s, roadmap) });
  const check = checkRoadmap(s, roadmap, cur);
  return { s, roadmap, ref, base, home, auto, quick, change, check };
}

describe('#76 졸업 시기는 화면마다 같다(홈 = 로드맵 자동 배치 = 질문 3개 계획 = 트랙 바꾸면? 지금 = 졸업 내비 = 상담 카드)', () => {
  // 고친 뒤 기대값(docs/scenarios.md "X-1 졸업 시기 전·후"). #han·#choi는 2028년 8월 → 2028년 2월, 나머지는 그대로
  const expected: Record<DemoStudentId, string> = {
    kim: '2028년 2월',
    park: '2029년 2월',
    lee: '2030년 2월',
    han: '2028년 2월',
    choi: '2028년 2월',
    song: '2028년 8월',
    oh: '2028년 8월',
    lim: '2028년 2월',
  };

  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s', (id) => {
    const x = screensOf(id);
    const home = expectedGraduation(x.base.nav, x.base.regular).degree;
    expect(home, '홈').toBe(expected[id]);
    expect(x.home.when.degree, '홈 3문장').toBe(home);
    expect(degreeOf(x.s, x.auto.plan.verdict.graduation.term), '로드맵 자동 배치').toBe(home);
    expect(degreeOf(x.s, x.quick.screen.plan.verdict.graduation.term), '질문 3개 계획(바꾸지 않음·가장 빠르게·18학점)').toBe(home);
    expect(degreeOf(x.s, x.change.graduation!.before), '트랙 바꾸면?(지금 그대로)').toBe(home);
    expect(buildNavViewModel(x.base.nav, x.s, x.roadmap, cur).degreeText, '졸업 내비').toContain(home);
    expect(degreeOf(x.s, x.check.graduationTerm), '로드맵 점검').toBe(home);
    const card = buildCard({ student: x.s, assessment: assess(withCombination(x.s, x.roadmap), cur), roadmap: x.roadmap, roadmapCheck: x.check, cur } as never);
    expect(degreeOf(x.s, card.roadmap!.graduationTerm), '상담 카드').toBe(home);
  });

  it('#choi: 기준 계획이 8학기 졸업이고 자동 배치가 넣지 못한 과목이 없다', () => {
    const x = screensOf('choi');
    expect(x.ref.source).toBe('auto');
    expect(x.ref.shown).toBe('main');
    expect(x.ref.result!.main.verdict).toMatchObject({ ok: true, points: 0 });
    expect(x.ref.result!.main.verdict.graduation.term).toBe(8);
    expect(x.ref.result!.main.unmet).toEqual([]);
    expect(x.ref.result!.alternatives).toBeNull();
  });

  it('#han: 전공선택 4과목을 같은 트랙의 다른 전공선택으로 바꿔 넣어 8학기에 130학점을 채운다', () => {
    const x = screensOf('han');
    const main = x.ref.result!.main;
    expect(main.unmet.filter((u) => u.kind === 'course')).toEqual([]);
    expect([main.verdict.ok, main.verdict.graduation.term, main.verdict.remainingCredits]).toEqual([true, 8, 0]);
    expect(x.check.projected!.report.total.earned).toBeGreaterThanOrEqual(130);
    // 학기 한도(18)를 넘지 않는다
    for (const t of main.terms) expect(t.credits, `${t.term}학기`).toBeLessThanOrEqual(t.cap);
    // 비교과: 이번 학기에 계획한 활동(155점 인정)까지 세면 800점을 채운다. 고치기 전에는 이번 학기 활동이 빠져 110점 부족으로 보였다
    expect(main.verdict.points).toBe(0);
    expect(x.check.shortfall!.points).toBe(0);
    expect(x.auto.headline).toBe('4학년 두 학기에 이렇게 들으면 2028년 2월 졸업');
  });

  it('#han이 앞으로의 비교과 계획을 지우면: 교과 기준 졸업 학기와 모자란 비교과가 함께 나온다(#77)', () => {
    const s = STUDENTS.han;
    const stored = buildInitialRoadmap('han', s);
    const bare: Roadmap = { ...stored, terms: stored.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'activity') })) };
    const ref = referenceRoadmap(s, bare, cur, labels);
    const main = ref.result!.main;
    // 손으로 센 값: 지금 430점 + 지난 학기에서 넘어온 이월 40점(이번 학기에 인정) = 470점, 졸업 기준 800점 → 330점 부족. 학점은 8학기(2028년 2월)에 다 채운다
    expect([main.verdict.ok, main.verdict.graduation.term, main.verdict.points]).toEqual([true, 8, 330]);
    expect(ref.shown).toBe('main');
    const auto = buildAutoPlan({ student: s, roadmap: ref.roadmap, cur, basis: 'now' });
    expect(auto.headline).toBe('학점은 2028년 2월에 다 채워요 · 비교과 330점이 더 필요해요');
    expect(auto.tone).toBe('warn');
    expect(auto.pointsGo).toEqual({ text: '비교과 계획 세우기', to: 'activities' });
    // 결론 한 줄이 말한 비교과 숫자를 "못 넣은 것" 목록에서 다시 말하지 않는다(D-016)
    expect(auto.unmet).toEqual([]);
    // 홈 3문장도 같은 문장, "졸업할 수 있어요"라고 하지 않는다
    const base = planSummaryBase({ student: s, representative: ref.roadmap, reference: ref, isDept: false, cur });
    const home = planSummaryOf({ student: s, representative: ref.roadmap, reference: ref, isDept: false, cur }, base);
    expect(home.when).toMatchObject({ text: '학점은 2028년 2월에 다 채워요 · 비교과 330점이 더 필요해요', tone: 'warn', points: 330, lateTerms: 0 });
  });
});

describe('#77 결론 문장', () => {
  const g = (term: number, year: number, month: number) => ({ term, calendar: { year: year - (month === 2 ? 1 : 0), semester: (month === 2 ? 2 : 1) as 1 | 2 }, degree: { year, month }, overtime: term > 8 });

  it('교과 통과 + 비교과 부족: 어느 안을 보이든 교과 기준 연월과 모자란 점수', () => {
    const plan = { verdict: { ok: true, remainingCredits: 0, graduation: g(8, 2028, 2), points: 110 } };
    for (const shown of ['main', 'later', 'extras'] as const) expect(planHeadline(plan, shown, '남은 3학기에')).toBe('학점은 2028년 2월에 다 채워요 · 비교과 110점이 더 필요해요');
  });

  it('교과도 안 되면 지금처럼 "목표 학기엔 어려워요"', () => {
    expect(planHeadline({ verdict: { ok: false, remainingCredits: 6, graduation: g(9, 2028, 8), points: 110 } }, 'main', '남은 3학기에')).toBe('목표 학기엔 어려워요');
  });

  it('늦는 계획 + 비교과 부족이면 홈은 늦은 연월 뒤에 덧붙인다', () => {
    const regular = { graduation: g(8, 2028, 2), count: 3 };
    const w = whenAnswer({ nav: { graduation: g(9, 2028, 8) }, regular, reference: { source: 'mine', result: null }, navLead: '', way: null, cur, points: 50 });
    expect(w.text).toBe('지금 계획이면 2028년 8월 졸업이에요 · 비교과 50점이 더 필요해요');
    expect(w.points).toBe(50);
  });

  it('기본·계절학기·한 학기 늦춘 안은 교과 판정으로만 고른다: 비교과만 모자라면 대안을 만들지 않는다', () => {
    const s = withStudent(kim, { extracurricularPoints: 0 });
    const roadmap = roadmapFor(s);
    const r = autoPlanFor(s, roadmap, autoBases(s, roadmap, cur, null)[0], cur);
    expect(r.main.verdict.ok).toBe(true);
    expect(r.main.verdict.points).toBeGreaterThan(0);
    expect(r.alternatives).toBeNull();
    expect(r.main.verdict.graduation.term).toBe(regularTerms(s, roadmap).target);
  });
});

describe('#80 Wrapped: 학기 전/후 진행률에 뒤 학기의 직접 입력 학점이 들어가지 않는다', () => {
  // 김상상(5학기 마침)에게 2025-2(4번째 학기)에 K-MOOC 3학점 직접 입력 과목을 더한다
  const custom = { id: 'custom-test-kmooc', term: '2025-2', name: 'K-MOOC 강좌', credits: 3, grade: 'P' as const, source: 'kmooc' as const, recognition: 'liberal' as const, majorApproved: false, slot: 'primary' as const };
  const s = withStudent(kim, { customRecords: [custom] });
  const total = (x: Student) => assess(x, cur).report.total.earned;

  it('studentThrough: 3번째 학기까지는 없고, 4번째 학기부터 들어간다', () => {
    expect(studentThrough(s, 3).customRecords).toEqual([]);
    expect(studentThrough(s, 4).customRecords).toEqual([custom]);
    expect(total(studentThrough(s, 3))).toBe(total(studentThrough(kim, 3)));
    expect(total(studentThrough(s, 4))).toBe(total(studentThrough(kim, 4)) + 3);
  });

  it('학기 경계: 3번째 학기의 전/후는 직접 입력 과목이 없을 때와 같고, 4번째 학기의 "후"부터 3학점이 더해진다', () => {
    const styles = loadCourseStyles();
    const plain = (term: number) => termWrapped(kim, null, cur, term, styles)!;
    const mine = (term: number) => termWrapped(s, null, cur, term, styles)!;
    expect([mine(3).before.earned, mine(3).after.earned]).toEqual([plain(3).before.earned, plain(3).after.earned]);
    expect([mine(4).before.earned, mine(4).after.earned]).toEqual([plain(4).before.earned, plain(4).after.earned + 3]);
    expect(mine(5).before.earned).toBe(plain(5).before.earned + 3);
  });
});
