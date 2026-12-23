// "만약에" 비교함(/compare) 화면 값. 계산은 lib/compare(판 = 지금 로드맵 + 바꾼 것 목록)가 하고, 여기서는 이름·문장·강조만 정한다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { defaultVariants, type PlanVariant, type Tweak, type TweakOutcome, type VariantResult } from '../../lib/compare';
import { NORMAL_TERMS } from '../../lib/engine/graduation';
import { calendarLabel, calendarOf, graduationCalendar, withCombination, type Roadmap } from '../../lib/roadmap';
import { feasibilityText, OUTLOOK_TONE, type Tone } from '../change/viewModel';
import { courseName } from '../names';

const w = ko.whatIf;

/** 차이가 크다고 보는 기준(내가 정한 값): 학점 3(한 과목), 비교과 50점, 졸업 학기·경고 수·표기는 다르면 */
export const BIG_DIFF = { credits: 3, points: 50 } as const;

export interface CompareCell {
  text: string;
  /** 첫 판(지금)과 차이가 커서 강조 */
  strong: boolean;
  tone?: Tone;
}
export interface CompareRow {
  key: string;
  label: string;
  cells: CompareCell[];
}
export interface LoadBar {
  term: string;
  credits: number;
  cap: number;
  /** 막대 높이 0~1(한도 대비) */
  ratio: number;
  over: boolean;
  extra: string | null;
  label: string;
}
export interface CompareColumn {
  id: string;
  name: string;
  tweaks: string[];
  skipped: string[];
  base: boolean;
  loads: LoadBar[];
  /** 상담 카드에 붙일 한 줄 요약 */
  brief: { name: string; graduation: string; remaining: string; outcome: string };
}
/** 판별 막대(D-014): 모든 판을 같은 축(0 ~ max)에. 값은 계획을 다 마쳤을 때의 총 학점(rows의 total과 같은 값) */
export interface CompareAxis {
  max: number;
  /** 졸업 학점(목표선) */
  target: number;
  /** base: 첫 판(지금, 차이의 기준)이면 진하게 */
  rows: { id: string; name: string; value: number; text: string; base: boolean }[];
}
export interface CompareViewModel {
  summary: string;
  columns: CompareColumn[];
  rows: CompareRow[];
  axis: CompareAxis;
}

const slotLabels = (student: Student, cur: Curriculum) => (cur.units.get(student.slots.primary)?.kind === 'department' ? ko.slotLabel.other : ko.slotLabel.track);
const unitName = (cur: Curriculum, id: string) => cur.units.get(id)?.name ?? id;

/** 바꾸려는 계획이 있으면 지금 / 그 바꾸기 / 바꾸기 + 계절학기 1과목, 없으면 지금 하나(이름은 화면 문구로) */
export function defaultVariantList(student: Student, cur: Curriculum, hasInProgress: boolean): PlanVariant[] {
  return defaultVariants(student, hasInProgress).map((v) => {
    if (v.id === 'now') return { ...v, name: w.nowName };
    const change = v.tweaks.find((t) => t.kind === 'change');
    const unit = change?.kind === 'change' ? unitName(cur, change.request.unit) : '';
    const role = change?.kind === 'change' && change.request.type === 'slot' ? change.request.role : 'secondary';
    return { ...v, name: v.id === 'planned' ? w.plannedName(slotLabels(student, cur)[role], unit) : w.plannedSeasonalName(unit) };
  });
}

/** 학기 순번 → "2027-1학기" */
export const termName = (student: Student, roadmap: Pick<Roadmap, 'program' | 'slots' | 'additions' | 'leaves'>, term: number): string =>
  ko.nav.termText(calendarLabel(calendarOf(withCombination(student, roadmap), term)));

/** 바꾼 것 한 줄 */
export function tweakText(t: Tweak, student: Student, roadmap: Roadmap, cur: Curriculum): string {
  const tn = (term: number) => termName(student, roadmap, term);
  switch (t.kind) {
    case 'change': {
      const r = t.request;
      if (r.type === 'slot') return w.tweak.change.slot(slotLabels(student, cur)[r.role], unitName(cur, r.unit));
      return r.addition === 'minor' ? w.tweak.change.minor(unitName(cur, r.unit)) : w.tweak.change.md(unitName(cur, r.unit));
    }
    case 'leave':
      return w.tweak.leave(t.start, t.terms);
    case 'seasonal':
      return w.tweak.seasonal(tn(t.term), t.credits, t.area === 'liberal');
    case 'exchange':
      return w.tweak.exchange(tn(t.term), t.credits, t.season);
    case 'kmooc':
      return w.tweak.kmooc(tn(t.term), t.credits);
    case 'study-abroad':
      return w.tweak.studyAbroad;
    case 'practicum':
      return w.tweak.practicum;
    case 'move-course':
      return w.tweak.moveCourse(courseName(cur, t.code), tn(t.to));
  }
}

const degreeText = (r: VariantResult) => ko.nav.degree(r.metrics.graduation.degree.year, r.metrics.graduation.degree.month);
const pair = (x: { earned: number; required: number }) => ko.progress(x.earned, x.required);

function diplomaText(r: VariantResult): string {
  const d = r.metrics.diploma;
  const parts = [w.diplomaDegrees(d.degrees.filter((x) => x.kind === 'degree').length)];
  if (d.industry) parts.push(w.diplomaIndustry);
  if (d.global) parts.push(w.diplomaGlobal);
  for (const a of d.additions) parts.push(a.type === 'md' ? w.diplomaMd(a.unitName) : w.diplomaMinor(a.unitName));
  return parts.join(' · ');
}

function outlookText(r: VariantResult): CompareCell {
  const o = r.metrics.outlook;
  if (!o) return { text: '-', strong: false };
  const normal = graduationCalendar(r.student, NORMAL_TERMS).degree;
  const base = feasibilityText(o, ko.nav.degree(normal.year, normal.month));
  const planned = r.metrics.loads.reduce((a, l) => a + l.seasonal, 0);
  return { text: o.verdict === 'seasonal' && planned > 0 ? `${base} · ${w.outlookSeasonalPlanned(planned)}` : base, strong: false, tone: OUTLOOK_TONE[o.verdict] };
}

/** 판들을 나란히 놓은 화면 값. results[0]을 기준(보통 지금)으로 차이를 본다 */
export function buildCompareViewModel(results: VariantResult[], student: Student, cur: Curriculum): CompareViewModel {
  const labels = slotLabels(student, cur);
  const base = results[0];
  const num = (key: string, label: string, value: (r: VariantResult) => number, text: (r: VariantResult) => string, threshold: number): CompareRow => ({
    key,
    label,
    cells: results.map((r) => ({ text: text(r), strong: !!base && r !== base && Math.abs(value(r) - value(base)) >= threshold })),
  });
  const textRow = (key: string, label: string, text: (r: VariantResult) => string, tone?: (r: VariantResult) => Tone): CompareRow => ({
    key,
    label,
    cells: results.map((r) => ({ text: text(r), strong: !!base && r !== base && text(r) !== text(base), ...(tone ? { tone: tone(r) } : {}) })),
  });

  // 전공(단위별): 자리(제1트랙·제2트랙·부전공·MD)마다 한 줄
  const roles = [...new Set(results.flatMap((r) => r.metrics.units.map((u) => u.role)))];
  const unitRows: CompareRow[] = roles.map((role) => {
    const label = role === 'md' ? w.mdLabel : ((labels as Record<string, string>)[role] ?? role);
    const of = (r: VariantResult) => r.metrics.units.find((u) => u.role === role);
    const text = (r: VariantResult) => {
      const u = of(r);
      return u ? `${u.unitName} ${ko.progress(u.earned, u.required)}` : '-';
    };
    return {
      key: `unit-${role}`,
      label,
      cells: results.map((r) => ({ text: text(r), strong: !!base && r !== base && (of(r)?.unitId !== of(base)?.unitId || Math.abs((of(r)?.earned ?? 0) - (of(base)?.earned ?? 0)) >= BIG_DIFF.credits) })),
    };
  });

  const rows: CompareRow[] = [
    {
      key: 'graduation',
      label: w.row.graduation,
      cells: results.map((r) => ({ text: degreeText(r), strong: !!base && r !== base && r.metrics.graduation.term !== base.metrics.graduation.term, tone: r.metrics.graduation.term > NORMAL_TERMS ? 'warn' : 'ok' })),
    },
    textRow('outcome', w.row.outcome, (r) => (r.metrics.combinationError ? r.metrics.combinationError : w.outcome[r.metrics.outcome]), (r) => (r.metrics.outcome === 'graduate' ? 'ok' : 'warn')),
    { key: 'outlook', label: w.row.outlook, cells: results.map((r) => outlookText(r)) },
    num('remaining', w.row.remaining, (r) => r.metrics.outlook?.remainingCredits ?? 0, (r) => (r.metrics.outlook ? w.remainingValue(r.metrics.outlook.remainingCredits) : '-'), BIG_DIFF.credits),
    ...(results.some((r) => r.metrics.moved) ? [textRow('moved', w.row.moved, (r) => (r.metrics.moved ? w.movedValue(r.metrics.moved.pendingCredits, r.metrics.moved.convertedCredits) : '-'))] : []),
    num('total', w.row.total, (r) => r.metrics.total.earned, (r) => pair(r.metrics.total), BIG_DIFF.credits),
    ...unitRows,
    num('liberal', w.row.liberal, (r) => r.metrics.liberal.earned, (r) => pair(r.metrics.liberal), BIG_DIFF.credits),
    num('free', w.row.free, (r) => r.metrics.free.earned, (r) => pair(r.metrics.free), BIG_DIFF.credits),
    num('points', w.row.points, (r) => r.metrics.points.earned, (r) => w.pointsValue(r.metrics.points.earned, r.metrics.points.target), BIG_DIFF.points),
    num('warnings', w.row.warnings, (r) => r.metrics.warnings, (r) => w.warningsValue(r.metrics.warnings), 1),
    textRow('diploma', w.row.diploma, diplomaText),
  ];
  for (const row of rows) if (row.key === 'outlook') row.cells = row.cells.map((c, i) => ({ ...c, strong: !!base && i > 0 && results[i].metrics.outlook?.verdict !== base.metrics.outlook?.verdict }));

  const columns: CompareColumn[] = results.map((r) => {
    const loads = r.metrics.loads.map((l) => {
      const term = termName(r.student, r.roadmap, l.term);
      const extra = [l.seasonal > 0 ? w.loadSeasonal(l.seasonal) : null, l.outside > 0 ? w.loadOutside(l.outside) : null].filter(Boolean).join(' ') || null;
      return { term, credits: l.credits, cap: l.cap, ratio: l.cap > 0 ? Math.min(1, l.credits / l.cap) : 0, over: l.credits > l.cap, extra, label: w.loadBar(term, l.credits, l.cap) };
    });
    return {
      id: r.variant.id,
      name: r.variant.name,
      tweaks: r.variant.tweaks.map((t) => tweakText(t, student, r.roadmap, cur)),
      skipped: r.outcomes.filter((o): o is Extract<TweakOutcome, { applied: false }> => !o.applied).map((o) => `${w.kinds[o.kind]}: ${w.skipped[o.reason]}`),
      base: !!r.variant.base,
      loads,
      brief: { name: r.variant.name, graduation: degreeText(r), remaining: r.metrics.outlook ? w.remainingValue(r.metrics.outlook.remainingCredits) : '-', outcome: w.outcome[r.metrics.outcome] },
    };
  });

  let summary = '';
  if (results.length > 0) {
    const earliest = Math.min(...results.map((r) => r.metrics.graduation.term));
    const best = results.find((r) => r.metrics.graduation.term === earliest)!;
    if (results.every((r) => r.metrics.graduation.term === earliest)) summary = w.summarySame(results.length, degreeText(best));
    else if (best === base) summary = w.summaryNowBest(degreeText(best));
    else summary = w.summaryBest(best.variant.name, degreeText(best), degreeText(base));
  }
  const target = Math.max(0, ...results.map((r) => r.metrics.total.required));
  const axis: CompareAxis = {
    max: Math.max(1, target, ...results.map((r) => r.metrics.total.earned)),
    target,
    rows: results.map((r, i) => ({ id: r.variant.id, name: r.variant.name, value: r.metrics.total.earned, text: pair(r.metrics.total), base: i === 0 })),
  };
  return { summary, columns, rows, axis };
}

/** 표에서 처음부터 보일 줄(D-016 P-5): 예상 졸업·남은 학점·총학점. 나머지 줄은 "자세히" 안(순서는 그대로) */
export const COMPARE_KEY_ROWS = ['graduation', 'remaining', 'total'] as const;

export function splitCompareRows<T extends { key: string }>(rows: readonly T[]): { key: T[]; more: T[] } {
  const isKey = (r: T) => (COMPARE_KEY_ROWS as readonly string[]).includes(r.key);
  return { key: rows.filter(isKey), more: rows.filter((r) => !isKey(r)) };
}
