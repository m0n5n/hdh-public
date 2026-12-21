// 재수강 계산기(AK-3). 학교 기준: 수강신청 안내 https://www.hansung.ac.kr/hansung/6225/subview.do (2026.01.23),
// 학업이수가이드(2026-1) p.13. 한도 숫자는 common.json retake, 그 밖의 조건은 data/rules/retake.json.
// 평점은 판정 모듈(evaluate)과 같은 규칙으로 센다: 마지막 성적만 남기고(F 포함), 재수강 성적은 A0까지.
// 날짜·난수·네트워크를 쓰지 않는다. 지금 학기 같은 값은 인자로 받는다.
import retakeJson from '@/data/rules/retake.json';
import { sameCourses, type Bundle, type Curriculum } from '../curriculum/load';
import type { CommonVersion, CourseRecord, Grade, Student } from '../curriculum/schema';
import { evaluate, GRADE_POINT, type Report } from '../engine/evaluate';

export type RetakeRule = NonNullable<CommonVersion['retake']>;

export interface RetakeFacts {
  url: string;
  updated: string;
  /** 이 학번부터 F도 재수강할 수 있다 */
  fFromYear: number;
  points: string[];
}
export const RETAKE_FACTS: RetakeFacts = { url: retakeJson.url, updated: retakeJson.updated, fFromYear: retakeJson.fFromYear, points: retakeJson.points };

/** 성적 순서(좋은 것부터). P·NP는 재수강 대상이 아니다 */
const ORDER: readonly Grade[] = ['A+', 'A0', 'B+', 'B0', 'C+', 'C0', 'D+', 'D0', 'F'];
/** 재수강해서 받을 성적으로 고를 수 있는 것(기본 A0) */
export const EXPECTED_GRADES = ['A0', 'B+', 'B0'] as const;
export type ExpectedGrade = (typeof EXPECTED_GRADES)[number];

/** 재수강할 수 없는 까닭 */
export type RetakeBlock =
  /** C+보다 좋은 성적 */
  | 'grade'
  /** 11학번보다 앞선 학번의 F */
  | 'f-before'
  /** 폐지된 과목(이름이 바뀐 같은 과목도 없음) */
  | 'retired'
  /** 학점교류 · K-MOOC 같은 다른 출처의 과목 */
  | 'other-source'
  /** P · NP 과목 */
  | 'pass-fail';

export interface RetakeCandidate {
  /** 성적표에 있는 과목 코드 */
  code: string;
  /** 신청할 과목 코드(이름이 바뀐 같은 과목이면 새 코드) */
  target: string;
  /** 재수강하면 세는 학점(학점이 바뀐 과목은 바뀐 학점) */
  credits: number;
  grade: Grade;
  term: string;
  eligible: boolean;
  block: RetakeBlock | null;
  /** F 재수강이면 재학 중 12학점 한도에 세지 않는다 */
  isF: boolean;
}

const rank = (g: Grade): number => ORDER.indexOf(g);
/** 이 성적이 재수강할 수 있는 성적인지(학번에 따라 F) */
export function gradeEligible(rule: Pick<RetakeRule, 'eligibleUpTo'>, grade: Grade, admissionYear: number, facts: Pick<RetakeFacts, 'fFromYear'> = RETAKE_FACTS): RetakeBlock | null {
  if (grade === 'P' || grade === 'NP') return 'pass-fail';
  if (grade === 'F') return admissionYear >= facts.fFromYear ? null : 'f-before';
  return rank(grade) >= rank(rule.eligibleUpTo) ? null : 'grade';
}

const courseKey = (cur: Curriculum, code: string): string => [...sameCourses(cur, code)].sort()[0];

/** 지금 신청할 수 있는 같은 과목 코드(폐지됐으면 이름이 바뀐 같은 과목, 없으면 null) */
function liveCode(cur: Curriculum, code: string): string | null {
  const course = cur.catalog.get(code);
  if (course && !course.retired) return code;
  const live = [...sameCourses(cur, code)].filter((c) => c !== code && cur.catalog.get(c) && !cur.catalog.get(c)!.retired).sort();
  return live[0] ?? null;
}

/** 과목마다 마지막 기록(재수강했으면 재수강 성적) */
function latestByCourse(cur: Curriculum, records: readonly CourseRecord[]): CourseRecord[] {
  const byKey = new Map<string, CourseRecord>();
  for (const r of [...records].sort((a, b) => a.term.localeCompare(b.term))) byKey.set(courseKey(cur, r.code), r);
  return [...byKey.values()];
}

/**
 * 재수강 후보: 과목마다 마지막 성적을 보고 재수강할 수 있는지 정한다.
 * 평점 순서가 아니라 성적이 낮은 것 → 학점이 큰 것 → 코드 순으로 늘어놓는다.
 */
export function retakeCandidates(cur: Curriculum, rule: Pick<RetakeRule, 'eligibleUpTo'>, student: Pick<Student, 'records' | 'admissionYear'>, facts: Pick<RetakeFacts, 'fFromYear'> = RETAKE_FACTS): RetakeCandidate[] {
  const out: RetakeCandidate[] = [];
  for (const r of latestByCourse(cur, student.records)) {
    const course = cur.catalog.get(r.code);
    if (!course) continue;
    let block = gradeEligible(rule, r.grade, student.admissionYear, facts);
    if (block === 'grade' || block === 'pass-fail') continue; // 재수강할 일이 없는 과목은 목록에 넣지 않는다
    const target = liveCode(cur, r.code);
    if (!block && r.source && r.source !== 'regular') block = 'other-source';
    if (!block && !target) block = 'retired';
    const credits = cur.catalog.get(target ?? r.code)?.credits ?? course.credits;
    out.push({ code: r.code, target: target ?? r.code, credits, grade: r.grade, term: r.term, eligible: block === null, block, isF: r.grade === 'F' });
  }
  return out.sort((a, b) => rank(b.grade) - rank(a.grade) || b.credits - a.credits || a.code.localeCompare(b.code));
}

/**
 * 이미 쓴 재수강 학점(재학 중 12학점 한도에 세는 것).
 * 같은 과목 기록이 둘 이상이면 뒤 기록이 재수강이다. 앞 성적이 F면 세지 않는다.
 * 성적표의 R 표시만 있고 앞 기록이 없으면 앞 성적을 몰라 센다(남은 학점을 적게 보는 쪽).
 * 계절학기 재수강은 성적 기록에 계절학기 표시가 없어 따로 빼지 못한다(정규 학기로 센다).
 */
export function usedRetakeCredits(cur: Curriculum, records: readonly CourseRecord[]): number {
  const prev = new Map<string, CourseRecord>();
  let used = 0;
  for (const r of [...records].sort((a, b) => a.term.localeCompare(b.term))) {
    const key = courseKey(cur, r.code);
    const before = prev.get(key);
    const credits = cur.catalog.get(r.code)?.credits ?? 0;
    if (before) {
      if (before.grade !== 'F') used += credits;
    } else if (r.retake) used += credits;
    prev.set(key, r);
  }
  return used;
}

/** 남은 재수강 학점(12 − 쓴 학점, 0 아래로는 내려가지 않음) */
export const remainingRetakeCredits = (rule: Pick<RetakeRule, 'totalCredits'>, used: number): number => Math.max(0, rule.totalCredits - used);

/** 평점 상태: 합(평점 × 학점)과 평점에 넣은 학점 */
export interface GpaBase {
  sum: number;
  credits: number;
}
export const gpaBaseOf = (report: Pick<Report, 'gpaExact' | 'gpaCredits'>): GpaBase => ({ sum: (report.gpaExact ?? 0) * report.gpaCredits, credits: report.gpaCredits });
export const gpaOf = (b: GpaBase): number | null => (b.credits > 0 ? b.sum / b.credits : null);

/** 재수강 성적의 평점(최고 성적 상한) */
const cappedPoint = (rule: Pick<RetakeRule, 'maxGrade'>, g: Grade): number => Math.min(GRADE_POINT[g] ?? 0, GRADE_POINT[rule.maxGrade] ?? 0);

/** 지금 성적표에 남은 그 과목 평점(앞서 재수강한 성적이면 상한을 적용한 값) */
function currentPoint(cur: Curriculum, rule: Pick<RetakeRule, 'maxGrade'>, records: readonly CourseRecord[], c: RetakeCandidate): number {
  const key = courseKey(cur, c.code);
  const same = records.filter((r) => courseKey(cur, r.code) === key);
  const last = same.sort((a, b) => a.term.localeCompare(b.term))[same.length - 1];
  const raw = GRADE_POINT[c.grade] ?? 0;
  return same.length > 1 || last?.retake ? cappedPoint(rule, c.grade) : raw;
}

/**
 * 과목 하나를 재수강했을 때 평점 합이 얼마나 늘어나는지(평점 × 학점).
 * 재수강 성적은 마지막 성적만 남으므로 분모(평점에 넣은 학점)는 그대로다.
 * 학점이 바뀐 과목은 분모가 바뀐다(credits − 앞 학점).
 */
export interface RetakeGain {
  code: string;
  /** 평점 합에 더해지는 값 */
  sum: number;
  /** 분모에 더해지는 학점(학점이 바뀐 과목만 0이 아님) */
  credits: number;
}
export function retakeGain(cur: Curriculum, rule: Pick<RetakeRule, 'maxGrade'>, records: readonly CourseRecord[], c: RetakeCandidate, expected: Grade): RetakeGain {
  const oldCredits = cur.catalog.get(c.code)?.credits ?? c.credits;
  const sum = cappedPoint(rule, expected) * c.credits - currentPoint(cur, rule, records, c) * oldCredits;
  return { code: c.code, sum, credits: c.credits - oldCredits };
}

/** 여러 과목을 재수강한 뒤 평점 */
export function gpaAfter(base: GpaBase, gains: readonly RetakeGain[]): number | null {
  return gpaOf({ sum: base.sum + gains.reduce((a, g) => a + g.sum, 0), credits: base.credits + gains.reduce((a, g) => a + g.credits, 0) });
}

/**
 * 판정 모듈로 확인하는 재수강 뒤 평점: 고른 과목마다 term 학기에 expected 성적의 재수강 기록을 더해 evaluate를 다시 돌린다.
 * 화면의 "3.21 → 3.47"은 이 값과 같아야 한다(tests/retake.test.ts).
 */
export function gpaAfterByEngine(cur: Curriculum, bundle: Bundle, student: Student, picks: readonly { candidate: RetakeCandidate; expected: Grade }[], term: string): number | null {
  const extra: CourseRecord[] = picks.map(({ candidate, expected }) => {
    const before = student.records.find((r) => r.code === candidate.code && r.term === candidate.term);
    return { term, code: candidate.target, grade: expected, retake: true, ...(before?.area ? { area: before.area } : {}) };
  });
  return evaluate(cur, bundle, { ...student, records: [...student.records, ...extra] }).gpaExact;
}

/** 가장 많이 올리는 조합 */
export interface BestPlan {
  /** 고른 과목(F 재수강은 한도와 상관없이 모두 넣는다) */
  codes: string[];
  /** 12학점 한도에서 쓰는 학점 */
  limitCredits: number;
  gpa: number | null;
}

/**
 * 남은 재수강 학점 안에서 평점을 가장 많이 올리는 조합(0-1 배낭 문제, 학점 단위 동적 계획법).
 * F 재수강은 12학점에 세지 않으므로 늘 넣는다. 같은 값이면 학점을 덜 쓰는 쪽, 그다음 과목 코드 순이 앞선 쪽을 고른다(같은 입력이면 같은 답).
 */
export function bestRetakePlan(base: GpaBase, candidates: readonly RetakeCandidate[], gainOf: (c: RetakeCandidate) => RetakeGain, capacity: number): BestPlan {
  const eligible = candidates.filter((c) => c.eligible);
  const free = eligible.filter((c) => c.isF);
  const items = eligible.filter((c) => !c.isF).sort((a, b) => a.code.localeCompare(b.code));
  // 값은 평점 합의 증가. 학점이 바뀐 과목은 분모가 달라 정확한 비교가 아니지만, 학교 과목 대부분은 학점이 같다.
  // 마지막 평점은 고른 조합으로 다시 센다(gpaAfter).
  type Cell = { value: number; used: number; codes: string[] };
  let best: Cell[] = Array.from({ length: capacity + 1 }, () => ({ value: 0, used: 0, codes: [] }));
  const better = (a: Cell, b: Cell): boolean => {
    if (Math.abs(a.value - b.value) > 1e-9) return a.value > b.value;
    if (a.used !== b.used) return a.used < b.used;
    return a.codes.join(',') < b.codes.join(',');
  };
  for (const it of items) {
    const v = gainOf(it).sum;
    if (v <= 0) continue;
    const next = best.map((c) => ({ ...c, codes: [...c.codes] }));
    for (let cap = it.credits; cap <= capacity; cap++) {
      const from = best[cap - it.credits];
      const cand: Cell = { value: from.value + v, used: from.used + it.credits, codes: [...from.codes, it.code] };
      if (better(cand, next[cap])) next[cap] = cand;
    }
    best = next;
  }
  const top = best.reduce((a, c) => (better(c, a) ? c : a), best[0]);
  const codes = [...free.map((c) => c.code), ...top.codes];
  const gains = codes.map((code) => gainOf(eligible.find((c) => c.code === code)!));
  return { codes, limitCredits: top.used, gpa: gpaAfter(base, gains) };
}

/** 목표 평점에 닿으려면: 가장 적은 학점으로 닿는 조합(못 닿으면 reachable false와 최대로 올린 값) */
export interface TargetPlan {
  reachable: boolean;
  codes: string[];
  limitCredits: number;
  gpa: number | null;
}
export function planForTarget(base: GpaBase, candidates: readonly RetakeCandidate[], gainOf: (c: RetakeCandidate) => RetakeGain, capacity: number, target: number): TargetPlan {
  const now = gpaOf(base);
  if (now !== null && now >= target - 1e-9) return { reachable: true, codes: [], limitCredits: 0, gpa: now };
  const eligible = candidates.filter((c) => c.eligible && gainOf(c).sum > 0).sort((a, b) => a.code.localeCompare(b.code));
  // 과목 수가 적어(보통 10개 안팎) 모든 조합을 본다. 20개를 넘으면 이득이 큰 20개만 본다.
  const pool = eligible.length > 20 ? [...eligible].sort((a, b) => gainOf(b).sum - gainOf(a).sum || a.code.localeCompare(b.code)).slice(0, 20).sort((a, b) => a.code.localeCompare(b.code)) : eligible;
  let found: TargetPlan | null = null;
  for (let mask = 1; mask < 1 << pool.length; mask++) {
    const pick = pool.filter((_, i) => mask & (1 << i));
    const limitCredits = pick.filter((c) => !c.isF).reduce((a, c) => a + c.credits, 0);
    if (limitCredits > capacity) continue;
    const gpa = gpaAfter(base, pick.map(gainOf));
    if (gpa === null || gpa < target - 1e-9) continue;
    const credits = pick.reduce((a, c) => a + c.credits, 0);
    const cand = { reachable: true, codes: pick.map((c) => c.code), limitCredits, gpa };
    const foundCredits = found ? found.codes.reduce((a, code) => a + pool.find((c) => c.code === code)!.credits, 0) : Infinity;
    if (!found || credits < foundCredits || (credits === foundCredits && (gpa > found.gpa! + 1e-9 || (Math.abs(gpa - found.gpa!) <= 1e-9 && cand.codes.join(',') < found.codes.join(','))))) found = cand;
  }
  if (found) return found;
  const best = bestRetakePlan(base, candidates, gainOf, capacity);
  return { reachable: false, ...best };
}

/** 로드맵 학기마다 재수강 학점이 한도를 넘는지 볼 때 쓰는 값 */
export interface TermRetake {
  term: number;
  credits: number;
  /** 12학점 한도에 세는 학점(F 재수강 빼고) */
  limitCredits: number;
  /** 계절학기면 학기당 한도와 12학점 한도 모두 세지 않는다 */
  seasonal?: boolean;
}
/** 학기 순번이 몇 학년인지로 학기당 한도를 적용할지 정한다 */
export const termLimitApplies = (rule: Pick<RetakeRule, 'noTermLimitFromYear'>, term: number): boolean => Math.ceil(term / 2) < rule.noTermLimitFromYear;

export type RetakeLimitProblem = { kind: 'retake-over-term'; term: number; credits: number; limit: number } | { kind: 'retake-over-total'; term: number; credits: number; limit: number };

/** 학기당 한도(4학년 빼고)와 재학 중 한도를 넘는 학기 */
export function retakeLimitProblems(rule: Pick<RetakeRule, 'perTermCredits' | 'totalCredits' | 'noTermLimitFromYear'>, used: number, terms: readonly TermRetake[]): RetakeLimitProblem[] {
  const out: RetakeLimitProblem[] = [];
  let total = used;
  let over = false;
  for (const t of [...terms].sort((a, b) => a.term - b.term)) {
    if (t.seasonal) continue;
    if (t.credits > rule.perTermCredits && termLimitApplies(rule, t.term)) out.push({ kind: 'retake-over-term', term: t.term, credits: t.credits, limit: rule.perTermCredits });
    total += t.limitCredits;
    if (!over && total > rule.totalCredits) {
      out.push({ kind: 'retake-over-total', term: t.term, credits: total, limit: rule.totalCredits });
      over = true;
    }
  }
  return out;
}

/**
 * 고른 과목을 넣을 학기: from 학기부터 그 과목이 열리는 학기에, 학기당 한도(4학년 빼고) 안에서 앞에서부터 넣는다.
 * semesterOf는 학기 순번 → 1 · 2학기, offered는 과목이 열리는 학기. last 학기까지 자리가 없으면 null.
 */
export function placeRetakes(
  rule: Pick<RetakeRule, 'perTermCredits' | 'noTermLimitFromYear'>,
  picks: readonly { code: string; credits: number }[],
  from: number,
  last: number,
  semesterOf: (term: number) => 1 | 2,
  offered: (code: string) => readonly (1 | 2)[],
): { code: string; term: number | null }[] {
  const load = new Map<number, number>();
  return picks.map((p) => {
    for (let t = from; t <= last; t++) {
      if (!offered(p.code).includes(semesterOf(t))) continue;
      const now = load.get(t) ?? 0;
      if (termLimitApplies(rule, t) && now + p.credits > rule.perTermCredits) continue;
      load.set(t, now + p.credits);
      return { code: p.code, term: t };
    }
    return { code: p.code, term: null };
  });
}
