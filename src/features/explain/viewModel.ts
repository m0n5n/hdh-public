// 숫자마다 "왜?"(M-4) 화면 값: 엔진이 함께 돌려준 설명용 기록(Report.trace, GraduationEstimate.trace)만 읽어
// 단계 문장과 규칙 원문 링크, 들어간 기록 목록을 만든다. 숫자를 새로 계산하지 않는다(tests/explain.test.ts가 숫자와 설명이 맞는지 본다).
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { CommonVersion } from '../../lib/curriculum/schema';
import type { Assessment, TraceEntry } from '../../lib/engine';

const e = ko.explain;

export type ExplainId = 'remaining' | 'graduation' | 'extracurricular' | 'term-cap' | 'liberal-areas' | `slot-${number}`;

export interface RuleLink {
  label: string;
  url: string;
}

export interface ExplainStep {
  text: string;
  /** 이 단계의 근거 규칙(학교 원문 주소) */
  rule?: RuleLink;
}

export interface ExplainRecord {
  key: string;
  label: string;
  sub: string;
  credits: number;
}

export interface ExplainView {
  id: ExplainId;
  title: string;
  /** 설명하는 숫자(화면의 숫자와 같아야 한다) */
  value: number | string;
  result: string;
  steps: ExplainStep[];
  /** 이 숫자에 들어간 기록(학점 숫자만). 합이 value와 같다 */
  records: ExplainRecord[];
  recordsTotal: number;
}

/** 규칙 원문 주소(규칙 데이터 _source와 같은 주소, src/data/curriculum/common.json·programs.json) */
export const RULES = {
  total: { label: '졸업 및 학위', url: 'https://www.hansung.ac.kr/hansung/6234/subview.do' },
  major: { label: '전공교육과정 이수학점', url: 'https://www.hansung.ac.kr/hansung/6218/subview.do' },
  liberal: { label: '교양교육과정 이수학점', url: 'https://www.hansung.ac.kr/hansung/6219/subview.do' },
  termCap: { label: '수강학점(학점이월제)', url: 'https://www.hansung.ac.kr/hansung/6226/subview.do' },
  points: { label: '비교과 포인트', url: 'https://www.hansung.ac.kr/hansung/6220/subview.do' },
  trackChange: { label: '전공트랙제도(트랙변경)', url: 'https://www.hansung.ac.kr/hansung/6213/subview.do' },
} as const satisfies Record<string, RuleLink>;

const nameOf = (cur: Curriculum, code: string | null): string => (code ? (cur.catalog.get(code)?.name ?? code) : e.kind.adjustment);

function recordOf(cur: Curriculum, x: TraceEntry, i: number): ExplainRecord {
  const parts: string[] = [];
  if (x.term) parts.push(e.term(x.term));
  if (x.kind === 'record' && x.code) parts.push(x.code);
  if (x.kind === 'custom') parts.push(e.kind.custom);
  if (x.as) parts.push(e.as(x.as));
  if (x.to.area === 'free' && x.to.reason === 'converted') parts.push(e.converted);
  return { key: `${i}:${x.code ?? 'adj'}:${x.term ?? ''}`, label: x.kind === 'custom' ? (x.code ?? '') : nameOf(cur, x.code), sub: parts.join(' · '), credits: x.credits };
}

const sum = (rs: ExplainRecord[]) => rs.reduce((a, r) => a + r.credits, 0);

export function explainRemaining(a: Assessment, cur: Curriculum): ExplainView {
  const r = a.report;
  const t = r.trace.remaining;
  const steps: ExplainStep[] = [{ text: e.remaining.total(t.totalRequired, t.totalEarned, t.totalGap), rule: RULES.total }];
  for (const m of t.major) {
    if (m.remaining <= 0) continue;
    steps.push({ text: m.index === 'minor' ? e.remaining.minor(m.remaining) : e.remaining.major(r.slots[m.index].label, m.remaining), rule: RULES.major });
  }
  if (t.liberalGap > 0) steps.push({ text: e.remaining.liberal(t.liberalGap, t.liberalDetailGap), rule: RULES.liberal });
  if (t.freeGap > 0) steps.push({ text: e.remaining.free(t.freeGap), rule: RULES.major });
  steps.push({ text: e.remaining.areas(t.areasGap) });
  steps.push({ text: e.remaining.pick(t.decidedBy, t.credits) });
  if (r.trace.skipped.length > 0) steps.push({ text: e.remaining.skipped(r.trace.skipped.length) });
  const records = r.trace.entries.map((x, i) => recordOf(cur, x, i));
  return { id: 'remaining', title: e.remaining.title, value: t.credits, result: e.remaining.result(t.credits), steps, records, recordsTotal: sum(records) };
}

export function explainGraduation(a: Assessment): ExplainView {
  const g = a.graduation.trace;
  const steps: ExplainStep[] = [
    { text: e.graduation.credits(g.remainingCredits, g.termCreditCap, g.byCredits), rule: RULES.termCap },
    { text: e.graduation.points(g.extracurricularRemaining, g.perTermCap, g.byPoints, g.finalTermFrom, g.finalTermCap), rule: RULES.points },
    { text: e.graduation.need(g.termsNeeded) },
    { text: e.graduation.finish(g.completedTerms, g.termsNeeded, a.graduation.label) },
  ];
  if (g.heldToNormal > 0) steps.splice(3, 1, { text: e.graduation.held(g.normalTerms, a.graduation.label), rule: RULES.total });
  steps.push({ text: e.graduation.roadmapNote });
  return { id: 'graduation', title: e.graduation.title, value: a.graduation.label, result: e.graduation.result(a.graduation.label), steps, records: [], recordsTotal: 0 };
}

export function explainSlot(a: Assessment, cur: Curriculum, index: number): ExplainView {
  const r = a.report;
  const slot = r.slots[index];
  const t = r.trace.slots[index];
  const unitRule = cur.units.get(slot.unitId)?._source?.[0];
  const steps: ExplainStep[] = t.byCategory.map((c) => ({ text: e.slot.category(ko.category[c.category], c.earned, c.required, c.gap), rule: unitRule ? { label: slot.unitName, url: unitRule } : RULES.major }));
  if (t.overflowToElective > 0) steps.push({ text: e.slot.overflow(t.overflowToElective) });
  steps.push({ text: e.slot.remaining(t.remaining), rule: RULES.major });
  const records = r.trace.entries.flatMap((x, i) => (x.to.area === 'slot' && x.to.index === index ? [{ ...recordOf(cur, x, i), sub: [ko.category[x.to.category], recordOf(cur, x, i).sub].filter(Boolean).join(' · ') }] : []));
  return { id: `slot-${index}`, title: e.slot.title(slot.label), value: slot.earned, result: e.slot.result(slot.earned, slot.required), steps, records, recordsTotal: sum(records) };
}

export function explainExtracurricular(a: Assessment): ExplainView {
  const x = a.report.extracurricular;
  const steps: ExplainStep[] = [
    { text: e.extracurricular.target(x.target, x.earned, x.remaining), rule: RULES.points },
    { text: e.extracurricular.cap(x.perTermCap), rule: RULES.points },
    { text: e.extracurricular.carry(x.carryOverCap, x.carriedIn), rule: RULES.points },
    { text: e.extracurricular.terms(x.minTermsNeeded) },
  ];
  return { id: 'extracurricular', title: e.extracurricular.title, value: x.earned, result: e.extracurricular.result(x.earned, x.target), steps, records: [], recordsTotal: 0 };
}

export function explainTermCap(a: Assessment, common: Pick<CommonVersion, 'termCreditCap' | 'registration'>): ExplainView {
  const cap = a.graduation.trace.termCreditCap;
  const steps: ExplainStep[] = [{ text: e.termCap.base(common.termCreditCap), rule: RULES.termCap }];
  const reg = common.registration;
  if (reg) {
    steps.push({ text: e.termCap.carry(reg.carryOver.max, reg.carryOver.totalMax), rule: RULES.termCap });
    steps.push({ text: e.termCap.honors(reg.honors.minGpa, reg.honors.extra), rule: RULES.termCap });
  }
  steps.push({ text: e.termCap.use });
  return { id: 'term-cap', title: e.termCap.title, value: cap, result: e.termCap.result(cap), steps, records: [], recordsTotal: 0 };
}

/** 선택필수교양 영역. 학번 규칙에 영역 배분이 없으면 null */
export function explainLiberalAreas(a: Assessment): ExplainView | null {
  const d = a.report.liberalDetail?.distribution;
  if (!d) return null;
  const steps: ExplainStep[] = [
    { text: e.liberalAreas.rule(d.minAreas, d.minCredits), rule: RULES.liberal },
    ...d.areas.map((x) => ({ text: e.liberalAreas.area(x.name, x.earned) })),
  ];
  if (d.minCredits) steps.push({ text: e.liberalAreas.credits(d.earnedCredits, d.needCredits) });
  return { id: 'liberal-areas', title: e.liberalAreas.title, value: d.doneAreas, result: e.liberalAreas.result(d.doneAreas, d.needAreas), steps, records: [], recordsTotal: 0 };
}
