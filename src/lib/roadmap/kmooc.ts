// K-MOOC 강좌 한 칸의 예상 학점과 진행 단계(AF-5). 원문은 학교 K-MOOC 학점인정 안내(6241, 2026.11.17 수정).
// - 예상 학점: 인정 학점을 적었으면 그 값, 이수 시간(동영상 분·학습인정 시간)을 적었으면 표(1 = 375분·15시간, 2 = 750분·30시간, 3 = 1,125분·45시간),
//   둘 다 없으면 1학점으로 어림하고 "시간을 넣으면 정확해져요"를 보인다(estimated). 시간이 표의 1학점에 못 미치면 0학점(below).
// - 단계: 신청(applied) → 수강 중(taking) → 이수증(certified) → 심의 중(reviewing) → 인정(recognized).
//   세는 기준: 인정은 모든 기준, 이수증 · 심의 중은 "이번 학기 포함" · "로드맵대로", 신청 · 수강 중은 "로드맵대로"만.
// - 제출 기한(결정 83): 원문은 "6월 말 · 12월 말(별도 공지)"이지만 2026-2학기분은 12월 18일에 끝났다. 확인한 마감일은 credit-sources.json deadlines에 두고,
//   모르는 학기는 그 달 1일을 "공지를 확인할 날"로 알린다(말일을 마감으로 적지 않는다).
// 오늘 날짜는 인자로 받는다. 문장은 화면(content/ko.ts)이 만든다.
import { creditSources, sourceRule, type CreditSources } from '../curriculum/credit-sources';
import type { CustomRecord, Student } from '../curriculum/schema';
import { kmoocCreditsFor, kmoocEligibility, kmoocLimits } from '../engine/credit-sources';
import type { PlanItem, Roadmap } from './schema';
import { calendarOf } from './terms';

export const KMOOC_STEPS = ['applied', 'taking', 'certified', 'reviewing', 'recognized', 'missed'] as const;
export type KmoocStep = (typeof KMOOC_STEPS)[number];
/** 졸업요건 기준(features/status/basis.ts BasisMode와 같은 이름) */
export type KmoocBasis = 'now' | 'current' | 'plan';

type CustomItem = Extract<PlanItem, { kind: 'custom' }>;

export const isKmooc = (i: PlanItem): i is CustomItem => i.kind === 'custom' && i.source === 'kmooc';

/** 단계를 적지 않은 칸: 마침(done)은 이수증, 수강 중(enrolled)은 수강 중, 그 밖은 신청 */
export function kmoocStepOf(item: CustomItem): KmoocStep {
  if (item.kmoocStep) return item.kmoocStep;
  return item.status === 'done' ? 'certified' : item.status === 'enrolled' ? 'taking' : 'applied';
}

export type KmoocEstimateBasis = 'entered' | 'time' | 'below' | 'default';

export interface KmoocEstimate {
  /** 예상(인정이면 인정) 학점 */
  credits: number;
  /** entered 인정 학점을 적음, time 이수 시간으로 정함, below 시간이 1학점 기준에 못 미침, default 시간을 몰라 1학점으로 어림 */
  basis: KmoocEstimateBasis;
  /** below일 때 1학점까지 모자란 동영상 분 · 학습 시간(적은 쪽만) */
  short?: { videoMinutes?: number; studyHours?: number };
}

/** 시간을 모를 때 어림하는 학점 */
export const KMOOC_DEFAULT_CREDITS = 1;

export function kmoocEstimate(item: Pick<CustomItem, 'credits' | 'videoMinutes' | 'studyHours'>, rules: CreditSources = creditSources()): KmoocEstimate {
  if (item.credits > 0) return { credits: item.credits, basis: 'entered' };
  const time = { videoMinutes: item.videoMinutes, studyHours: item.studyHours };
  if (time.videoMinutes === undefined && time.studyHours === undefined) return { credits: KMOOC_DEFAULT_CREDITS, basis: 'default' };
  const n = kmoocCreditsFor(time, rules);
  if (n > 0) return { credits: n, basis: 'time' };
  const first = (sourceRule('kmooc', rules).hours ?? [])[0];
  return {
    credits: 0,
    basis: 'below',
    short: first
      ? {
          ...(time.videoMinutes !== undefined ? { videoMinutes: Math.max(0, first.videoMinutes - time.videoMinutes) } : {}),
          ...(time.studyHours !== undefined ? { studyHours: Math.max(0, first.studyHours - time.studyHours) } : {}),
        }
      : undefined,
  };
}

/** 이 단계의 칸을 이 기준에서 세는지 */
export function kmoocCountsIn(step: KmoocStep, basis: KmoocBasis): boolean {
  if (step === 'missed') return false;
  if (basis === 'plan') return true;
  if (basis === 'current') return step === 'certified' || step === 'reviewing' || step === 'recognized';
  return step === 'recognized';
}

/** 인정 전(예상) 학점인지: 인정 단계가 아니면 "예상 n학점(심의 전)" */
export const kmoocPending = (step: KmoocStep): boolean => step !== 'recognized';
/** 아직 인정되지 않은(예상 학점인) 정규 학기 K-MOOC가 있는지. 학기 학점을 "21학점 + K-MOOC 1(예상)"로 적을 때 쓴다 */
export const hasPendingKmooc = (items: readonly PlanItem[]): boolean => items.some((i) => isKmooc(i) && i.status !== 'dropped' && kmoocPending(kmoocStepOf(i)));

export interface KmoocDeadline {
  /** 인정받을 학기(달력) */
  year: number;
  semester: 1 | 2;
  /** confirmed면 서류 마감일, 아니면 공지를 확인하기 시작할 날(6월 1일 · 12월 1일) */
  due: string;
  /** 학교에 확인한 마감일인지 */
  confirmed: boolean;
}

/** 달력 학기의 제출 마감. 확인한 날짜가 없으면 그 달 1일(공지를 확인할 날) */
export function kmoocDeadline(year: number, semester: 1 | 2, rules: CreditSources = creditSources()): KmoocDeadline {
  const known = sourceRule('kmooc', rules).deadlines?.find((d) => d.year === year && d.semester === semester);
  return known ? { year, semester, due: known.due, confirmed: true } : { year, semester, due: semester === 1 ? `${year}-06-01` : `${year}-12-01`, confirmed: false };
}

/**
 * 오늘(YYYY-MM-DD)이 속한 제출 기간: 1~6월은 1학기분, 7~12월은 2학기분.
 * 이수증을 받았거나 받을 칸이 있을 때 홈에 할 일로 띄운다(12월은 2학기분 제출 달).
 */
export function kmoocDeadlineOn(today: string): KmoocDeadline & { dueMonth: boolean } {
  const [y, m] = today.split('-').map(Number);
  const semester: 1 | 2 = m <= 6 ? 1 : 2;
  return { ...kmoocDeadline(y, semester), dueMonth: m === 6 || m === 12 };
}

export interface KmoocTodo {
  id: string;
  name: string;
  step: KmoocStep;
  credits: number;
  deadline: KmoocDeadline & { dueMonth: boolean };
  /** 남은 날(마감일 포함) */
  daysLeft: number;
}

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/**
 * 할 일: 이번 학기(term)의 K-MOOC 칸 가운데 수강 중 · 이수증인 것 → "이수증을 받아 교학팀에 내요(마감)". 심의 중 · 인정 · 신청은 할 일이 없다.
 * today는 인자(YYYY-MM-DD).
 */
export function kmoocTodos(items: readonly PlanItem[], today: string, rules: CreditSources = creditSources()): KmoocTodo[] {
  const deadline = kmoocDeadlineOn(today);
  return items.filter(isKmooc).flatMap((i) => {
    if (i.status === 'dropped') return [];
    const step = kmoocStepOf(i);
    if (step !== 'taking' && step !== 'certified') return [];
    const left = daysBetween(today, deadline.due) + 1;
    // 확인한 마감이 지났으면 더 할 수 있는 일이 없다
    if (deadline.confirmed && left <= 0) return [];
    return [{ id: i.id, name: i.name, step, credits: kmoocEstimate(i, rules).credits, deadline, daysLeft: left }];
  });
}

/**
 * "직전 학기까지" 기준에 넣을 인정 K-MOOC: 로드맵에서 인정 단계인 칸(마친 학기에 넣은 것도, 결정 81)을 성적 기록(P)처럼 만든다.
 * 인정 학점은 적은 값(credits)이 있으면 그 값, 없으면 예상 학점. 한도는 점검(check.ts)과 같이 과목당 · 재학 중을 넘지 않게 자른다.
 */
export function recognizedKmoocRecords(student: Student, roadmap: Pick<Roadmap, 'terms'>, rules: CreditSources = creditSources()): CustomRecord[] {
  const limits = kmoocLimits({ earlyEmployed: student.earlyEmployed, anyInHouse: roadmap.terms.some((t) => t.items.some((i) => isKmooc(i) && i.inHouse)) }, rules);
  let soFar = student.customRecords.filter((c) => c.source === 'kmooc' && c.grade !== 'F' && c.grade !== 'NP').reduce((a, c) => a + c.credits, 0);
  const out: CustomRecord[] = [];
  for (const t of [...roadmap.terms].sort((a, b) => a.term - b.term)) {
    let term = 0;
    for (const i of t.items) {
      if (!isKmooc(i) || i.status === 'dropped' || i.season || kmoocStepOf(i) !== 'recognized' || !kmoocEligibility(t.term).ok) continue;
      const n = Math.max(0, Math.min(kmoocEstimate(i, rules).credits, limits.perCourse, limits.perTerm - term, limits.total - soFar));
      if (n === 0) continue;
      term += n;
      soFar += n;
      const cal = calendarOf(student, t.term);
      out.push({ id: i.id, term: `${cal.year}-${cal.semester}`, name: i.name, credits: n, grade: 'P', source: 'kmooc', recognition: 'liberal', majorApproved: false, slot: 'primary', ...(i.inHouse ? { inHouse: true } : {}) });
    }
  }
  return out;
}

/** 학생 기록에 인정 K-MOOC를 더한 값(없으면 그대로) */
export function withRecognizedKmooc(student: Student, roadmap: Pick<Roadmap, 'terms'> | null, rules: CreditSources = creditSources()): Student {
  if (!roadmap) return student;
  const extra = recognizedKmoocRecords(student, roadmap, rules);
  return extra.length === 0 ? student : { ...student, customRecords: [...student.customRecords, ...extra] };
}
