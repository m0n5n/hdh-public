// 질문 3개로 끝나는 계획 만들기(/plan/quick, T-1) 화면 값. 새 계산은 없다: 답 3개를 자동 배치(P-1, features/roadmap/autoPlan buildAutoPlan) 조건으로 바꾸고,
// 결론 한 줄·학기별 과목은 자동 배치 화면 값 그대로 쓴다(로드맵 머리의 자동 배치와 같은 답).
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { changeTargets, type ChangeRequest } from '../../lib/change';
import { graduationCalendar, NO_EXTRAS, regularTerms, type Roadmap } from '../../lib/roadmap';
import { degreeText } from '../navigate/viewModel';
import { buildAutoPlan, type AutoConditions, type AutoPlanScreen } from '../roadmap/autoPlan';

const q = ko.quickPlan;

export const CREDIT_CHOICES = [15, 18, 21] as const;
export type CreditChoice = (typeof CREDIT_CHOICES)[number];

/** ② 언제 졸업: 가장 빠르게(정규 마지막 학기) / 한 학기 여유 / 직접 고른 학기 */
export type WhenChoice = { kind: 'fastest' } | { kind: 'slack' } | { kind: 'term'; term: number };

export interface QuickAnswers {
  /** ① 바꿀 단위 id. null이면 지금 그대로 */
  change: string | null;
  when: WhenChoice;
  credits: CreditChoice;
  /** ③ 계절학기 써도 돼요 */
  seasonal: boolean;
}

export const QUICK_STEPS = 3;

/** 처음 고른 답: 바꿀 계획(plannedChange)이 있으면 그곳, 가장 빠르게, 18학점, 계절학기 없이(기준 계획과 같은 기본 조건) */
export function prefillAnswers(student: Pick<Student, 'plannedChange'>): QuickAnswers {
  return { change: student.plannedChange?.to ?? null, when: { kind: 'fastest' }, credits: 18, seasonal: false };
}

/** 지금 정보로 미리 고른 답인지(바꿀 계획이 있는 학생) — 화면 위 안내 한 줄 */
export const isPrefilled = (student: Pick<Student, 'plannedChange'>): boolean => !!student.plannedChange;

export interface ChangeOption {
  id: string;
  name: string;
  /** 학생이 바꾸려는 계획(plannedChange) */
  planned: boolean;
}

/** ① 바꿀 곳 목록: 바꿀 계획이 맨 앞, 그다음 지금 고르지 않은 트랙·학과(마이크로디그리 뺌, lib/change changeTargets) */
export function changeOptions(student: Student, cur: Curriculum): ChangeOption[] {
  const planned = student.plannedChange?.to;
  const list = changeTargets(student, cur, 'slot').map((u) => ({ id: u.id, name: u.name, planned: u.id === planned }));
  return [...list.filter((o) => o.planned), ...list.filter((o) => !o.planned)];
}

/** ② 직접 고르기 목록: 정규 마지막 학기부터 두 학기 뒤까지(자동 배치 조건 바꾸기와 같은 범위) */
export function whenOptions(student: Student, roadmap: Pick<Roadmap, 'terms'>): { term: number; label: string }[] {
  const r = regularTerms(student, roadmap);
  const last = Math.min(12, r.target + 2);
  return Array.from({ length: last - r.target + 1 }, (_, i) => r.target + i).map((term) => ({ term, label: degreeText(graduationCalendar(student, term)) }));
}

/** 답 → 자동 배치 기준과 조건. 바꿀 곳은 바꿀 계획의 자리, 없으면 제2트랙(제2전공) 자리, 그것도 없으면 제1 자리 */
export function quickInput(answers: QuickAnswers, student: Student, roadmap: Pick<Roadmap, 'terms'>): { basis: 'now' | 'change'; request: ChangeRequest | null; conditions: AutoConditions } {
  const target = regularTerms(student, roadmap).target;
  const role = student.plannedChange && student.plannedChange.to === answers.change ? student.plannedChange.slot : student.slots.secondary ? 'secondary' : 'primary';
  const request: ChangeRequest | null = answers.change ? { type: 'slot', role, unit: answers.change } : null;
  const term = answers.when.kind === 'fastest' ? null : answers.when.kind === 'slack' ? target + 1 : answers.when.term;
  return {
    basis: request ? 'change' : 'now',
    request,
    conditions: { termCredits: answers.credits, extras: { ...NO_EXTRAS, seasonal: answers.seasonal }, targetTerm: term === null || term === target ? null : Math.min(12, term) },
  };
}

export interface QuickResult {
  screen: AutoPlanScreen;
  /** 결론 한 줄(로드맵 자동 배치와 같은 문장, summary/viewModel planHeadline) */
  headline: string;
  tone: 'ok' | 'warn';
  /** 늦춘 안이면 목표 학기에 마치는 방법 한 줄 */
  toTarget: string | null;
  /** 고른 답 한 줄("융합보안학과로 바꾸기 · 가장 빠르게 · 18학점") */
  answers: string;
}

export function buildQuickResult(input: { student: Student; roadmap: Roadmap; cur: Curriculum; isDept: boolean; answers: QuickAnswers }): QuickResult {
  const { student, roadmap, cur, answers } = input;
  const { basis, request, conditions } = quickInput(answers, student, roadmap);
  const screen = buildAutoPlan({ student, roadmap, cur, isDept: input.isDept, basis, request, conditions });
  const unit = answers.change ? (cur.units.get(answers.change)?.name ?? answers.change) : null;
  const opts = whenOptions(student, roadmap);
  const when = answers.when.kind === 'fastest' ? q.when.fastest : answers.when.kind === 'slack' ? q.when.slack : (opts.find((o) => o.term === (answers.when as { term: number }).term)?.label ?? q.when.pick);
  const parts = [unit ? ko.autoPlan.basisChange(unit) : q.change.keep, when, q.credits.option(answers.credits), ...(answers.seasonal ? [q.credits.seasonal] : [])];
  return { screen, headline: screen.headline, tone: screen.tone, toTarget: screen.toTarget, answers: q.answers(parts) };
}
