// 질문 3개로 끝나는 계획 만들기(/plan/quick, T-1): 답 → 자동 배치 조건, 결과는 자동 배치 화면 값 그대로(새 계산 없음).
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildAutoPlan } from '../src/features/roadmap/autoPlan';
import { buildQuickResult, changeOptions, isPrefilled, prefillAnswers, quickInput, whenOptions, type QuickAnswers } from '../src/features/quickPlan/viewModel';
import { adoptAutoPlan, referenceRoadmap } from '../src/lib/change';
import { criticalPath, draftPlan, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, song } from './fixtures';

const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const draft: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);
/** 체험 모드 대표 로드맵(기준 계획) */
const roadmap = referenceRoadmap(song, draft, cur, ko.autoPlan.customName).roadmap;

describe('빠른 계획: 미리 고른 답', () => {
  it('바꿀 계획이 있는 학생(송바름)은 그곳 · 가장 빠르게 · 18학점 · 계절학기 없이', () => {
    expect(prefillAnswers(song)).toEqual({ change: 'dept-convergence-security', when: { kind: 'fastest' }, credits: 18, seasonal: false });
    expect(isPrefilled(song)).toBe(true);
  });
  it('바꿀 계획이 없으면 지금 그대로', () => {
    expect(prefillAnswers(kim).change).toBeNull();
    expect(isPrefilled(kim)).toBe(false);
  });
  it('바꿀 곳 목록: 바꿀 계획이 맨 앞, 지금 고른 단위·마이크로디그리는 없다', () => {
    const list = changeOptions(song, cur);
    expect(list[0]).toMatchObject({ id: 'dept-convergence-security', planned: true });
    expect(list.some((o) => Object.values(song.slots).includes(o.id))).toBe(false);
    expect(list.every((o) => cur.units.get(o.id)!.kind !== 'md')).toBe(true);
  });
  it('언제 졸업: 정규 마지막 학기(2028년 2월)부터 두 학기 뒤까지', () => {
    expect(whenOptions(song, roadmap).map((o) => o.label)).toEqual(['2028년 2월', '2028년 8월', '2029년 2월']);
  });
});

describe('빠른 계획: 답 → 자동 배치 조건', () => {
  const base: QuickAnswers = { change: null, when: { kind: 'fastest' }, credits: 18, seasonal: false };
  it('지금 그대로 · 가장 빠르게 · 18학점 = 기준 계획과 같은 기본 조건', () => {
    expect(quickInput(base, song, roadmap)).toEqual({ basis: 'now', request: null, conditions: { termCredits: 18, extras: { seasonal: false, exchange: false, kmooc: false }, targetTerm: null } });
  });
  it('바꿀 곳은 바꿀 계획의 자리(제2트랙), 한 학기 여유는 정규 마지막 학기 + 1, 계절학기 체크는 계절학기만 켠다', () => {
    const v = quickInput({ change: 'dept-convergence-security', when: { kind: 'slack' }, credits: 21, seasonal: true }, song, roadmap);
    expect(v.basis).toBe('change');
    expect(v.request).toEqual({ type: 'slot', role: 'secondary', unit: 'dept-convergence-security' });
    expect(v.conditions).toEqual({ termCredits: 21, extras: { seasonal: true, exchange: false, kmooc: false }, targetTerm: 9 });
  });
  it('직접 고른 학기가 정규 마지막 학기면 기본(null)', () => {
    expect(quickInput({ ...base, when: { kind: 'term', term: 8 } }, song, roadmap).conditions.targetTerm).toBeNull();
    expect(quickInput({ ...base, when: { kind: 'term', term: 10 } }, song, roadmap).conditions.targetTerm).toBe(10);
  });
});

describe('빠른 계획 결과 = 로드맵 자동 배치와 같은 답', () => {
  it('송바름 미리 고른 답(융합보안학과·18학점·계절학기 없이): "이 조건이면 2028년 8월 졸업" + 계절학기 6학점이면 2028년 2월', () => {
    const r = buildQuickResult({ student: song, roadmap, cur, isDept: false, answers: prefillAnswers(song) });
    expect(r.headline).toBe('이 조건이면 2028년 8월 졸업');
    expect(r.toTarget).toBe('2028년 2월에 졸업하려면 계절학기 6학점을 더 들어요');
    expect(r.answers).toBe('융합보안학과로 바꾸면 · 가장 빠르게 · 18학점');
    const same = buildAutoPlan({ student: song, roadmap, cur, basis: 'change' });
    expect(r.screen.terms).toEqual(same.terms);
  });

  it('계절학기 써도 돼요 → 2028년 2월, 이대로 내 로드맵으로 옮기면 졸업 내비도 2028년 2월', () => {
    const r = buildQuickResult({ student: song, roadmap, cur, isDept: false, answers: { ...prefillAnswers(song), seasonal: true } });
    expect(r.headline).toBe('4학년 두 학기에 이렇게 들으면 2028년 2월 졸업');
    expect(r.tone).toBe('ok');
    expect(r.answers).toBe('융합보안학과로 바꾸면 · 가장 빠르게 · 18학점 · 계절학기 써도 돼요');
    const adopted = { ...adoptAutoPlan(song, roadmap, r.screen.basis, r.screen.plan, cur), chosen: true };
    expect(criticalPath(song, adopted, cur).graduation.degree).toEqual({ year: 2028, month: 2 });
  });

  it('지금 그대로면 기준 계획과 같은 계획(다른 점 0)', () => {
    const r = buildQuickResult({ student: song, roadmap, cur, isDept: false, answers: { change: null, when: { kind: 'fastest' }, credits: 18, seasonal: false } });
    expect(r.screen.diff.count).toBe(0);
    expect(r.headline).toBe('이 조건이면 2028년 8월 졸업');
  });
});
