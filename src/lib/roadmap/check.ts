// 로드맵 점검: 계획이 규칙에 맞는지, 계획을 다 마치면 졸업요건이 채워지는지 확인한다.
import { BundleError, matchInVersion, selectBundle, type Bundle, type Curriculum } from '../curriculum/load';
import type { Area, CourseRecord, RecentOffering, Student } from '../curriculum/schema';
import { applyChange, type Assessment } from '../engine/assess';
import { evaluate, hasPassed, passedCodes, type CreditAdjustment } from '../engine/evaluate';
import { creditSources, mySemesterProgram, sourceOfCode, sourceRule, type CreditSources, type OtherSourceId } from '../curriculum/credit-sources';
import { exchangeEligibility, imagineEligibility, imagineLimits, kmoocEligibility, kmoocLimits, type EligibilityReason } from '../engine/credit-sources';
import { NORMAL_TERMS, estimateGraduation, termLabel } from '../engine/graduation';
import { consecutiveTerms, recognizePoints, termCap } from '../extracurricular/carry';
import { kmoocEstimate } from './kmooc';
import { SEASONAL_ELIGIBLE_TERMS, seasonalEligible } from './seasonal-rules';
import { layoutOverseas, overseasData, type OverseasData } from './overseas-data';
import type { PlanTerm, Roadmap } from './schema';
import { courseNameKey, isOffered, recentOfferingOf, recommendedPrerequisiteSource, semesterOf, unmetPrerequisites } from './terms';
import { retakeCandidates, retakeLimitProblems, usedRetakeCredits, type TermRetake } from '../retake';

export type PlanProblem =
  /** 학기당 수강 한도를 넘김 */
  | { kind: 'over-credit-cap'; term: number; credits: number; cap: number }
  /** 그 학기에는 열리지 않는 과목 */
  | { kind: 'not-offered'; term: number; code: string; semester: 1 | 2 }
  /** 먼저 들어야 하는 과목(requires)이 앞 학기에 없음 */
  | { kind: 'prerequisite'; term: number; code: string; requires: string }
  /** 이미 통과한 과목을 다시 계획함 */
  | { kind: 'already-passed'; term: number; code: string }
  /** 같은 과목을 두 번 계획함 */
  | { kind: 'duplicate'; term: number; code: string }
  /** 교과목 사전에 없는 과목 */
  | { kind: 'unknown-course'; term: number; code: string }
  /** 계획한 전공의 과목이 아니라서 일반선택으로 계산됨 */
  | { kind: 'not-in-unit'; term: number; code: string; area: Area }
  /** 지난 학기 계획에 있었지만 듣지 못한 과목 */
  | { kind: 'missed'; term: number; code: string }
  /**
   * 비교과포인트가 학기 인정 한도를 넘겨 일부가 사라짐. 넘는 포인트는 이월 한도까지 다음 학기로 넘어가고(carried) 나머지는 사라진다(lost).
   * noNextTerm이 true면 계획의 마지막 학기라 넘겨받을 학기가 없다. 다음 학기로 다 넘어가는 경우는 문제가 아니다(TermSummary.carriedOut).
   */
  | { kind: 'over-point-cap'; term: number; points: number; cap: number; carried: number; lost: number; noNextTerm: boolean }
  /**
   * 전공기초·전공필수를 과목 없이 학점 칸으로만 둠. 필수는 정해진 과목이라 칸으로는 채울 수 없다.
   * noCourseLeft가 true면 그 전공에 아직 듣지도 계획하지도 않은 그 이수구분 과목이 없다(이수구분 변경을 확인할 때).
   */
  | { kind: 'required-placeholder'; term: number; area: Area; category: '전공기초' | '전공필수'; credits: number; noCourseLeft: boolean }
  /**
   * 과목표의 그 이수구분 과목을 다 계획해도 필요한 학점이 모자라 학점 칸으로 둠(두 트랙의 필수가 겹치거나 과목표가 비어 있음).
   * 학생이 고칠 수 있는 것이 아니라 학과에 확인할 것이라 막지 않고 알린다(AN-1).
   */
  | { kind: 'required-confirm'; term: number; area: Area; category: '전공기초' | '전공필수'; credits: number; /** 남은 과목이 있지만 이름이 같은 과목을 다른 자리에 넣어 둔 경우 그 과목 */ sameName: string | null }
  /** 해외에서 보내는 학기에 본교 과목을 계획함. 그 과목은 졸업 계산에 넣지 않는다(lib/roadmap/overseas.ts가 옮길 학기를 찾는다) */
  | { kind: 'abroad-course'; term: number; code: string }
  /** 해외에서 보내는 학기에 과목을 정하지 않은 본교 학점 칸을 둠. 계산에 넣지 않는다 */
  | { kind: 'abroad-credits'; term: number; credits: number }
  /** 해외에서 보내는 학기의 비교과. 파견 학기 포인트는 0으로 가정한다(규정 확인 필요) */
  | { kind: 'abroad-activity'; term: number; points: number }
  /** 해외 프로그램 데이터에 없는 프로그램 */
  | { kind: 'overseas-unknown'; term: number; programId: string }
  /** 권장 선수과목(수업계획서에 적힌 선수과목 등, source)이 앞 학기에 없음. 학교 공식 규칙이 아니라 막지 않고 안내만 한다 */
  | { kind: 'recommended-prerequisite'; term: number; code: string; requires: string; source: string }
  /** 최근 학교 시간표에 열리지 않은 과목(catalog.json의 recentOffering). 개설 학기는 학교 과목표 값이라 막지 않고 주의만 준다 */
  | { kind: 'not-recently-offered'; term: number; code: string; offering: RecentOffering }
  /** 수강신청 최소 학점(16학번 이후 6학점)보다 적게 계획함. 막지 않고 알린다(common.json registration.minCredits) */
  | { kind: 'under-credit-min'; term: number; credits: number; min: number }
  /**
   * 학점 출처(K-MOOC·외부사이버·학점교류·상상더학기·내가그린학기)의 한도를 넘김. 막지 않고 알린다.
   * scope: term 학기당, season 계절학기, summer 상상더학기(여름), course 과목당, total 재학 중, graduating 졸업예정학기, term-min 한 학기 최소(내가그린학기)
   */
  | { kind: 'source-over-limit'; term: number; source: OtherSourceId; scope: 'term' | 'season' | 'summer' | 'course' | 'total' | 'graduating' | 'term-min'; credits: number; limit: number; name?: string }
  /** 그 제도의 자격이 안 됨(ok가 false인 까닭) */
  | { kind: 'source-ineligible'; term: number; source: OtherSourceId; reasons: EligibilityReason[]; name?: string }
  /** 고를 수는 있지만 조건이 붙음(학점교류 8학기 이상 상담, 평점 기록 없음) */
  | { kind: 'source-condition'; term: number; source: OtherSourceId; reasons: EligibilityReason[] }
  /** 계절학기 한 번의 최대 학점(타대학 학점교류 포함 6학점)을 넘김 */
  | { kind: 'over-seasonal-cap'; term: number; credits: number; cap: number }
  /** 본교 계절학기는 limit(8)학기 이내만(AF-5). 그 뒤 방학 칸의 학점은 세지 않는다 */
  | { kind: 'seasonal-ineligible'; term: number; credits: number; limit: number; name: string }
  /** 재수강(AK-3): 한 학기 재수강 학점이 한도(3학점)를 넘음(4학년은 학기 제한 없음) */
  | { kind: 'retake-over-term'; term: number; credits: number; limit: number }
  /** 재수강(AK-3): 재학 중 재수강 학점(이미 쓴 것 + 계획, F 재수강 빼고)이 한도(12학점)를 넘는 학기 */
  | { kind: 'retake-over-total'; term: number; credits: number; limit: number };

/** 막지 않고 알리기만 하는 점검 결과(계획을 마쳐도 졸업 판정은 그대로) */
export const ADVISORY_PROBLEMS: ReadonlySet<PlanProblem['kind']> = new Set<PlanProblem['kind']>([
  'over-point-cap',
  'missed',
  'already-passed',
  'abroad-activity',
  'recommended-prerequisite',
  'not-recently-offered',
  'under-credit-min',
  'source-over-limit',
  'source-condition',
  'required-confirm',
]);

export interface TermSummary {
  term: number;
  label: string;
  semester: 1 | 2;
  /** 이미 지난 학기인지 */
  past: boolean;
  /** 해외 프로그램으로 해외에서 보내는 학기 */
  abroad: boolean;
  /** credits 가운데 해외 프로그램으로 인정받는 학점 */
  overseasCredits: number;
  /** 수강신청 학점(학기 한도 안). 상상더학기·학점교류(학기 중)·내가그린학기 인정 학점 포함 */
  credits: number;
  creditCap: number;
  /** 학기 한도 밖에서 인정받는 학점(K-MOOC) */
  outsideCapCredits: number;
  /** 이 학기 뒤 계절학기(1학기 뒤 여름, 2학기 뒤 겨울)에 듣는 학점(학점교류 계절)과 그 한도 */
  seasonalCredits: number;
  seasonalCap: number;
  /** credits 가운데 상상더학기(여름)에 듣는 학점 */
  imagineCredits: number;
  /** 출처별 학점(정규 말고). 학기 칸의 작은 칩에 쓴다 */
  sources: Partial<Record<OtherSourceId, number>>;
  /** 이 학기를 내가그린학기로 설계했으면 과정 id */
  mySemester: string | null;
  /** 이 학기에 계획한 비교과포인트 */
  points: number;
  pointCap: number;
  /** 앞 학기에서 넘어온 포인트(학생의 이월 포인트 또는 앞 학기에 한도를 넘긴 포인트) */
  carriedIn: number;
  /** 이 학기에 인정되는 포인트(넘어온 포인트 포함). 지난 학기는 0(이미 학생 기록에 들어 있음) */
  recognized: number;
  /** 다음 학기로 넘어가는 포인트 */
  carriedOut: number;
  problems: PlanProblem[];
}

export interface Shortfall {
  /** 계획을 다 마쳐도 더 들어야 하는 학점 */
  credits: number;
  units: { unitName: string; credits: number; missingRequired: string[] }[];
  liberal: number;
  /** 아직 채우지 못한 필수교양 묶음 이름 */
  liberalGroups: string[];
  /** 더 채워야 할 선택필수교양 영역 수 */
  liberalAreas: number;
  /** 더 채워야 할 선택필수교양 영역 학점(24학번 이후 15학점 기준) */
  liberalAreaCredits: number;
  free: number;
  points: number;
}

export interface RoadmapCheck {
  /** 전공 조합 자체를 만들 수 없을 때의 까닭. 이때 나머지 값은 비어 있다 */
  combinationError: string | null;
  terms: TermSummary[];
  problems: PlanProblem[];
  /** 계획을 모두 마쳤을 때의 판정 */
  projected: Assessment | null;
  shortfall: Shortfall | null;
  /** 계획대로면 졸업하는 학기. 요건이 남으면 남은 학점을 더 듣는 학기까지 넣어 어림한다 */
  graduationTerm: number;
  graduationLabel: string;
  delayedTerms: number;
  /** 문제가 없고 계획을 마치면 졸업요건이 모두 채워지는지 */
  complete: boolean;
  /**
   * 수강신청 학점 규칙(common.json registration). cap은 학기당 기본 한도(termCreditCap), extendedCap은 성적 우수(직전 학기 평점 4.0 이상 등)나
   * 학점이월로 늘릴 수 있는 최대. 규칙이 없으면 null
   */
  creditRules: { min: number; cap: number; extendedCap: number } | null;
}

/** 계획한 과목을 판정에 넣을 때 쓰는 가짜 학기 값. 실제 기록보다 늘 뒤에 오도록 큰 연도를 쓴다. */
const plannedTermKey = (term: number): string => `${9000 + term}-1`;

/** 수강신청 학점 규칙: 최소, 기본 한도, 늘릴 수 있는 최대(성적 우수로 3학점 더, 학점이월을 더한 최대 21학점) */
function creditRulesOf(bundle: Bundle): RoadmapCheck['creditRules'] {
  const r = bundle.common.registration;
  if (!r) return null;
  const cap = bundle.common.termCreditCap;
  return { min: r.minCredits, cap, extendedCap: Math.max(cap + r.honors.extra, r.carryOver.totalMax) };
}

/**
 * 학기 순번 term의 수강 한도. 다음 학기(completedTerms + 1)는 직전 학기 신청 학점(previousTermRegisteredCredits)이 있으면
 * 학점이월(남은 학점을 carryOver.max까지, 이월을 더해 carryOver.totalMax까지)을 더한다(수강학점(학점이월제) 6226).
 * 그 밖의 학기는 기본 한도(termCreditCap)다. 성적 우수 추가 학점은 직전 학기 평점을 알아야 해 여기서 더하지 않는다.
 */
export function termCreditCapOf(bundle: Pick<Bundle, 'common'>, student: Pick<Student, 'completedTerms' | 'previousTermRegisteredCredits'>, term: number): number {
  if (term !== student.completedTerms + 1) return bundle.common.termCreditCap;
  return termCreditLimit(bundle, { registered: student.previousTermRegisteredCredits }).cap;
}

/** 직전 학기 수강 정보(학기 한도 계산에 쓴다). 모르는 값은 비워 둔다 */
export interface PreviousTerm {
  /** 직전 학기 수강신청 학점 */
  registered?: number;
  /** 직전 학기 평점 */
  gpa?: number | null;
  /** 직전 학기에 F가 있었는지 */
  hasF?: boolean;
}

export interface TermCreditLimit {
  /** 이 학기 수강 한도 */
  cap: number;
  /** 한도의 근거: 기본 · 학점이월 · 성적우수 · 학사경고 */
  basis: 'base' | 'carry' | 'honors' | 'probation';
  /** 학점이월로 더한 학점 */
  carry: number;
  /** 직전 학기 성적을 몰라 아직 정할 수 없는 성적우수 한도(평점 조건을 채우면 이 값). 없으면 null */
  ifHonors: number | null;
}

/**
 * 한 학기의 수강 한도(수강학점·학점이월제 hansung/6226, 2026.01.23, 16학번 이후). 계산은 이 함수 하나로 한다(AE-1).
 * - 기본 termCreditCap(18). 학사경고(직전 평점 probation.gpaBelow 미만)면 probation.maxCredits, 이월 제외
 * - 학점이월: 이월 = 기본 − 직전 학기 신청 학점, 최대 carryOver.max(3), 이월 포함 carryOver.totalMax(21)까지
 * - 성적우수: 직전 학기 honors.minCredits(15) 이상 신청 · 평점 honors.minGpa(4.0) 이상 · F 없음이면 honors.extra(3) 더
 * - 학점이월과 성적우수는 함께 쓸 수 없다(carryOver.exclusiveWithHonors): 둘 다 되면 큰 쪽
 * 직전 학기 평점을 모르면(앞으로의 학기) 이월만 반영하고, 성적우수 한도는 ifHonors로 "평점 4.0 이상이면"을 따로 돌려준다.
 */
export function termCreditLimit(bundle: Pick<Bundle, 'common'>, prev: PreviousTerm): TermCreditLimit {
  const base = bundle.common.termCreditCap;
  const r = bundle.common.registration;
  if (!r) return { cap: base, basis: 'base', carry: 0, ifHonors: null };
  const gpaKnown = prev.gpa !== undefined && prev.gpa !== null;
  if (gpaKnown && prev.gpa! < r.probation.gpaBelow) return { cap: Math.min(base, r.probation.maxCredits), basis: 'probation', carry: 0, ifHonors: null };
  const carry = prev.registered === undefined ? 0 : Math.min(r.carryOver.max, Math.max(0, base - prev.registered));
  const withCarry = Math.min(r.carryOver.totalMax, base + carry);
  const honorsByCredits = prev.registered !== undefined && prev.registered >= r.honors.minCredits;
  const honorsCap = Math.min(r.carryOver.totalMax, base + r.honors.extra);
  const noFOk = !r.honors.noF || prev.hasF !== true;
  const honorsOk = honorsByCredits && gpaKnown && prev.gpa! >= r.honors.minGpa && noFOk;
  const combine = (a: number, b: number) => (r.carryOver.exclusiveWithHonors ? Math.max(a, b) : Math.min(r.carryOver.totalMax, a + (b - base)));
  if (honorsOk) {
    const cap = combine(withCarry, honorsCap);
    return { cap, basis: cap === withCarry && carry > 0 ? 'carry' : 'honors', carry: cap === withCarry ? carry : 0, ifHonors: null };
  }
  const ifHonors = !gpaKnown && honorsByCredits && noFOk && honorsCap > withCarry ? combine(withCarry, honorsCap) : null;
  return { cap: withCarry, basis: carry > 0 ? 'carry' : 'base', carry, ifHonors };
}

/** 이 로드맵의 전공 조합을 적용한 학생 */
export function withCombination(student: Student, roadmap: Pick<Roadmap, 'program' | 'slots' | 'additions'> & Partial<Pick<Roadmap, 'leaves' | 'reclassified'>>): Student {
  const changed = applyChange(student, { program: roadmap.program, slots: roadmap.slots, additions: roadmap.additions });
  // 이수구분 변경을 받아들인다고 본 지난 과목(자동 배치 "바꾸면" 기준을 옮긴 로드맵): 일반선택 기록만 그 자리로 옮긴다
  const moved = new Map((roadmap.reclassified ?? []).map((x) => [`${x.term}|${x.code}`, x.area]));
  const s = moved.size === 0 ? changed : { ...changed, records: changed.records.map((r) => (r.area === 'free' && moved.has(`${r.term}|${r.code}`) ? { ...r, area: moved.get(`${r.term}|${r.code}`)! } : r)) };
  // 휴학 판 로드맵: 쉰 학기만큼 그 뒤 학기의 달력이 밀린다(휴학 타임머신, lib/roadmap/leave.ts)
  if (!roadmap.leaves || roadmap.leaves.length === 0) return s;
  return { ...s, plannedLeaves: [...(student.plannedLeaves ?? []), ...roadmap.leaves.map(({ afterTerm, terms }) => ({ afterTerm, terms }))] };
}

export function checkRoadmap(student: Student, roadmap: Roadmap, cur: Curriculum, overseas: OverseasData = overseasData(), rules: CreditSources = creditSources()): RoadmapCheck {
  const s = withCombination(student, roadmap);
  let bundle: Bundle;
  try {
    bundle = selectBundle(cur, s);
  } catch (e) {
    if (!(e instanceof BundleError)) throw e;
    return { combinationError: e.message, terms: [], problems: [], projected: null, shortfall: null, graduationTerm: NORMAL_TERMS, graduationLabel: termLabel(NORMAL_TERMS), delayedTerms: 0, complete: false, creditRules: null };
  }
  const { termCreditCap: creditCap, extracurricular } = bundle.common;
  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];
  const passed = passedCodes(cur, s);
  const versionOf = (area: Area) => bundle.slots.find((x) => x.role === area)?.version ?? (area === 'minor' ? bundle.additions.find((a) => a.type === 'minor')?.version : undefined);

  // 학점 출처 점검에 쓰는 값: 지금 평점(학점교류 자격), 지금까지 받은 K-MOOC 학점, 내가그린학기 프로그램별 누적
  const gpaNow = evaluate(cur, bundle, s).gpa.value;
  const anyInHouse = s.customRecords.some((c) => c.source === 'kmooc' && c.inHouse) || roadmap.terms.some((t) => t.items.some((i) => i.kind === 'custom' && i.source === 'kmooc' && i.inHouse));
  const kLimits = kmoocLimits({ earlyEmployed: s.earlyEmployed, anyInHouse }, rules);
  // kmoocSoFar: 한도 안에서 센 학점, kmoocAsked: 넣은 칸의 예상 학점 합(한도 알림용)
  let kmoocSoFar = s.customRecords.filter((c) => c.source === 'kmooc' && c.grade !== 'F' && c.grade !== 'NP').reduce((a, c) => a + c.credits, 0);
  let kmoocAsked = kmoocSoFar;
  const mySoFar = new Map<string, number>();
  const leaveAfter = new Set((s.plannedLeaves ?? []).map((l) => l.afterTerm));
  const seasonalCap = bundle.common.registration?.seasonalMaxCredits ?? rules.termCap.seasonal;
  const exchangeLimits = sourceRule('exchange', rules).limits;
  const cyberLimit = sourceRule('cyber', rules).limits.perTerm ?? 6;
  const imagine = imagineLimits(rules);

  // 재수강(AK-3): 재수강할 수 있는 과목(이름이 바뀐 같은 과목은 새 코드로도 찾는다)과 학기별 재수강 학점
  const retakeRule = bundle.common.retake;
  const retakeOk = new Map(retakeRule ? retakeCandidates(cur, retakeRule, s).filter((c) => c.eligible).flatMap((c) => [[c.code, c], [c.target, c]] as const) : []);
  const retakeTerms: TermRetake[] = [];

  // 이름이 같은 과목은 한 번만 계획하므로(auto-plan) 코드가 다른 같은 이름은 남은 과목으로 보지 않는다
  const nameKeyOf = (code: string) => courseNameKey(cur.catalog.get(code)?.name ?? code);
  // 과목표에 남은 과목이 있는지 셀 때는 앞으로의 계획만 본다(지난 학기에 놓친 계획은 아직 안 들은 과목이다)
  const plannedAhead = new Set(roadmap.terms.flatMap((t) => (t.term <= s.completedTerms ? [] : t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : [])))));
  const plannedAheadNames = new Set([...plannedAhead].map(nameKeyOf));
  const plannedRecords: CourseRecord[] = [];
  const adjustments: CreditAdjustment[] = [];
  const seen = new Set<string>();
  const plannedEarlier = new Set<string>();
  let lastStudyTerm = s.completedTerms;

  // 해외 프로그램: 해외에서 보내는 학기와 학기별 인정 학점(lib/roadmap/overseas-data.ts)
  const placements = layoutOverseas(roadmap, s.completedTerms, overseas);
  const abroadTerms = new Set(placements.flatMap((p) => p.terms.filter((x) => x.abroad).map((x) => x.term)));
  const overseasTerms = new Set(placements.flatMap((p) => p.terms.map((x) => x.term)));
  // 두 학기 프로그램의 둘째 학기처럼 로드맵에 칸이 없는 학기도 점검한다.
  const planTerms: PlanTerm[] = [...roadmap.terms, ...[...overseasTerms].filter((x) => !roadmap.terms.some((t) => t.term === x)).map((term) => ({ term, items: [] }))];

  const terms: TermSummary[] = planTerms
    .sort((a, b) => a.term - b.term)
    .map((pt) => {
      const past = pt.term <= s.completedTerms;
      const abroad = abroadTerms.has(pt.term);
      const semester = semesterOf(s, pt.term);
      const creditLimit = termCreditCapOf(bundle, s, pt.term);
      const problems: PlanProblem[] = [];
      const plannedNow: string[] = [];
      let credits = 0;
      let points = 0;
      let overseasCredits = 0;
      let outsideCapCredits = 0;
      let seasonalCredits = 0;
      let imagineCredits = 0;
      let cyberCredits = 0;
      let exchangeTerm = 0;
      let exchangeSeason = 0;
      let kmoocTerm = 0;
      let kmoocTermAsked = 0;
      let myCredits = 0;
      let retakeCredits = 0;
      let retakeLimitCredits = 0;
      const sources: Partial<Record<OtherSourceId, number>> = {};
      const addSource = (src: string | undefined, n: number) => {
        if (!src || src === 'regular' || n <= 0) return;
        sources[src as OtherSourceId] = (sources[src as OtherSourceId] ?? 0) + n;
      };

      for (const p of placements) {
        for (const x of p.terms) {
          if (x.term !== pt.term) continue;
          if (!p.program || !p.variant) {
            problems.push({ kind: 'overseas-unknown', term: pt.term, programId: p.item.programId });
            continue;
          }
          overseasCredits += x.total;
          if (pt.mySemester?.track === 'global') {
            myCredits += x.total;
            addSource('my-semester', x.total);
          }
          for (const c of x.credits) adjustments.push({ area: c.area, category: c.area === 'liberal' || c.area === 'free' ? undefined : '전공선택', credits: c.credits });
        }
      }
      credits += overseasCredits;

      for (const item of pt.items) {
        if (item.kind === 'overseas') continue;
        if (item.kind === 'activity') {
          if (item.status === 'dropped') continue;
          if (abroad && !past) {
            if (item.points > 0) problems.push({ kind: 'abroad-activity', term: pt.term, points: item.points });
            continue;
          }
          points += item.points;
          continue;
        }
        if (item.kind === 'credits') {
          if (past) continue;
          if (abroad) {
            problems.push({ kind: 'abroad-credits', term: pt.term, credits: item.credits });
            continue;
          }
          credits += item.credits;
          const mine = !!item.practicum && pt.mySemester?.track === 'industry';
          if (mine) {
            myCredits += item.credits;
            addSource('my-semester', item.credits);
          }
          adjustments.push({ area: item.area, category: item.category, credits: item.credits, liberalArea: item.liberalArea, ...(mine ? { source: 'my-semester' as const } : {}) });
          if ((item.category === '전공기초' || item.category === '전공필수') && item.area !== 'liberal' && item.area !== 'free') {
            const category = item.category;
            const listed = (versionOf(item.area)?.courses ?? []).filter((c) => c.category === category);
            const open = listed.filter((c) => !hasPassed(cur, passed, c.code) && !plannedAhead.has(c.code));
            const left = open.filter((c) => !plannedAheadNames.has(nameKeyOf(c.code)));
            // 이미 들은 과목을 이 자리로 옮겨(이수구분 변경) 풀 수 있는지: 일반선택으로 들어가 있거나, 다른 전공 자리에 대신 넣을 과목이 남아 있을 때.
            // 그런 과목이 없는데 모자라면 과목표 자체가 모자란 것이다
            const spare = (a: Area, code: string) => {
              const other = versionOf(a)?.courses ?? [];
              const kind = other.find((c) => c.code === code)?.category;
              return other.some((c) => c.category === kind && !hasPassed(cur, passed, c.code) && !plannedAhead.has(c.code) && !plannedAheadNames.has(nameKeyOf(c.code)));
            };
            const elsewhere = listed.some((c) => s.records.some((r) => r.code === c.code && r.area !== item.area && hasPassed(cur, passed, r.code) && (r.area === undefined || r.area === 'free' || spare(r.area, r.code))));
            if (left.length === 0 && !elsewhere) problems.push({ kind: 'required-confirm', term: pt.term, area: item.area, category, credits: item.credits, sameName: open[0]?.code ?? null });
            else problems.push({ kind: 'required-placeholder', term: pt.term, area: item.area, category, credits: item.credits, noCourseLeft: left.length === 0 });
          }
          continue;
        }
        if (item.kind === 'custom') {
          // 대학원 과목(학석사연계)은 학부 학점·학기 한도에 넣지 않는다(원문에 없음, 대학원 교학팀 확인 필요)
          // 마친 학기의 K-MOOC는 성적표에 아직 없으므로(학기 말에 서류를 내고 심의를 받는다) 예상 학점으로 센다(결정 81). 다른 직접 입력은 기록에 있다
          const lateKmooc = past && item.source === 'kmooc' && !item.season;
          if ((past && !lateKmooc) || item.status === 'dropped' || item.kmoocStep === 'missed' || item.graduate) continue;
          if (abroad) {
            problems.push({ kind: 'abroad-credits', term: pt.term, credits: item.credits });
            continue;
          }
          // K-MOOC: 예상 학점(이수 시간 → 학점, 모르면 1학점, lib/roadmap/kmooc.ts). 한도(과목당 · 학기당 · 재학 중)를 넘는 만큼과 초과학기는 세지 않고 알린다(AF-5)
          let n = item.source === 'kmooc' ? kmoocEstimate(item, rules).credits : item.credits;
          // 본교 계절학기는 8학기 이내만(AF-5, 6224): 그 뒤 방학 칸은 세지 않고 알린다
          if (item.season && item.source === 'regular' && !seasonalEligible(pt.term)) {
            problems.push({ kind: 'seasonal-ineligible', term: pt.term, credits: n, limit: SEASONAL_ELIGIBLE_TERMS, name: item.name });
            n = 0;
          }
          if (item.source === 'kmooc' && !item.season) {
            const asked = n;
            kmoocTermAsked += asked;
            kmoocAsked += asked;
            if (asked > kLimits.perCourse) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'kmooc', scope: 'course', credits: asked, limit: kLimits.perCourse, name: item.name });
            const elig = kmoocEligibility(pt.term);
            if (!elig.ok) problems.push({ kind: 'source-ineligible', term: pt.term, source: 'kmooc', reasons: elig.reasons, name: item.name });
            const room = elig.ok ? Math.max(0, Math.min(kLimits.perCourse, kLimits.perTerm - kmoocTerm, kLimits.total - kmoocSoFar)) : 0;
            n = Math.min(asked, room);
          }
          const area: Area = item.recognition === 'liberal' ? 'liberal' : item.recognition === 'major-request' && item.majorApproved ? item.slot : 'free';
          if (n > 0) adjustments.push({ area, category: area === 'liberal' || area === 'free' ? undefined : '전공선택', credits: n, source: item.source });
          addSource(item.source, n);
          if (item.season) {
            seasonalCredits += n;
            if (item.source === 'exchange') exchangeSeason += n;
          } else if (item.source === 'kmooc') {
            outsideCapCredits += n;
            kmoocTerm += n;
            kmoocSoFar += n;
          } else {
            credits += n;
            if (item.source === 'exchange') exchangeTerm += n;
          }
          if (item.source === 'exchange') {
            // 계절학기는 그 학기를 마친 뒤 방학이다. 그 방학 뒤에 휴학하면 휴학생으로 본다
            const elig = exchangeEligibility({ term: pt.term, gpa: gpaNow, onLeave: !!item.season && leaveAfter.has(pt.term) }, rules);
            const soft: EligibilityReason[] = elig.reasons.filter((r) => r.kind === 'term-consult' || r.kind === 'gpa-unknown');
            if (!elig.ok) problems.push({ kind: 'source-ineligible', term: pt.term, source: 'exchange', reasons: elig.reasons.filter((r) => !soft.includes(r)), name: item.name });
            if (soft.length > 0) problems.push({ kind: 'source-condition', term: pt.term, source: 'exchange', reasons: soft });
          }
          if (item.mySemester) {
            myCredits += n;
            const hit = mySemesterProgram(item.mySemester.track, item.mySemester.program, rules);
            if (hit) {
              const key = `${hit.track.id}:${hit.program.id}`;
              const before = mySoFar.get(key) ?? 0;
              mySoFar.set(key, before + n);
              if (hit.program.total !== undefined && before + n > hit.program.total) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'my-semester', scope: 'total', credits: before + n, limit: hit.program.total, name: hit.program.name });
              const need = hit.program.minCompletedTerms;
              if (need !== undefined && pt.term - 1 < need) problems.push({ kind: 'source-ineligible', term: pt.term, source: 'my-semester', reasons: [{ kind: 'min-terms', need, done: pt.term - 1 }], name: hit.program.name });
            }
          }
          continue;
        }
        if (item.kind !== 'course' || item.status === 'dropped') continue;

        const { code } = item;
        const course = cur.catalog.get(code);
        if (!course) {
          problems.push({ kind: 'unknown-course', term: pt.term, code });
          continue;
        }
        const done = hasPassed(cur, passed, code);
        if (abroad && !past && !done) {
          problems.push({ kind: 'abroad-course', term: pt.term, code });
          continue;
        }
        // 막 마친 학기 뒤의 계절학기는 아직 듣는 중이거나 들을 과목이다(결정 85): 계획처럼 센다
        const coming = past && !!item.season && !done && item.status !== 'done' && pt.term === s.completedTerms;
        if (past && !coming) {
          // 지난 학기에 듣지 못한 과목은 뒤 학기에 다시 계획할 수 있으므로 중복으로 세지 않는다.
          if (!done) problems.push({ kind: 'missed', term: pt.term, code });
          else seen.add(code);
          continue;
        }
        if (seen.has(code)) {
          problems.push({ kind: 'duplicate', term: pt.term, code });
          continue;
        }
        seen.add(code);
        const retake = item.retake ? retakeOk.get(code) : undefined;
        if (done && !retake) {
          problems.push({ kind: 'already-passed', term: pt.term, code });
          continue;
        }
        // 계절학기 과목: 학기 한도가 아니라 계절학기 한도로 센다. 8학기 뒤에는 들을 수 없다
        if (item.season && !seasonalEligible(pt.term)) {
          problems.push({ kind: 'seasonal-ineligible', term: pt.term, credits: course.credits, limit: SEASONAL_ELIGIBLE_TERMS, name: course.name });
          continue;
        }
        if (item.season) seasonalCredits += course.credits;
        else credits += course.credits;
        if (retake) {
          retakeCredits += course.credits;
          if (!retake.isF) retakeLimitCredits += course.credits;
        }
        const codeSource = sourceOfCode(code, rules);
        if (item.source === 'imagine-summer') imagineCredits += course.credits;
        if (codeSource === 'cyber') cyberCredits += course.credits;
        addSource(item.source === 'imagine-summer' ? 'imagine-summer' : codeSource, course.credits);
        plannedNow.push(code);
        // 통과한 과목의 재수강은 이수 학점을 다시 세지 않는다(마지막 성적만 남고 학점은 한 번). 평점은 재수강 계산기에서 본다
        if (!(retake && done)) plannedRecords.push({ term: plannedTermKey(pt.term), code, grade: 'P', area: item.area, ...(item.source && item.source !== 'regular' ? { source: item.source } : {}) });
        if (!item.season && !isOffered(cur, code, semester)) problems.push({ kind: 'not-offered', term: pt.term, code, semester });
        for (const requires of unmetPrerequisites(cur, versions, code, passed, plannedEarlier)) problems.push({ kind: 'prerequisite', term: pt.term, code, requires });
        const recommendedSource = recommendedPrerequisiteSource(versions, code);
        if (recommendedSource) for (const requires of unmetPrerequisites(cur, versions, code, passed, plannedEarlier, 'recommended')) problems.push({ kind: 'recommended-prerequisite', term: pt.term, code, requires, source: recommendedSource });
        const offering = recentOfferingOf(cur, code);
        if (offering) problems.push({ kind: 'not-recently-offered', term: pt.term, code, offering });
        const version = versionOf(item.area);
        if (item.area !== 'liberal' && item.area !== 'free' && !(version && matchInVersion(cur, version, code))) {
          problems.push({ kind: 'not-in-unit', term: pt.term, code, area: item.area });
        }
      }

      for (const code of plannedNow) plannedEarlier.add(code);
      if (!past) {
        // 학점 출처별 한도(막지 않고 알린다)
        if (cyberCredits > cyberLimit) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'cyber', scope: 'term', credits: cyberCredits, limit: cyberLimit });
        if (exchangeLimits.perTerm !== undefined && exchangeTerm > exchangeLimits.perTerm) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'exchange', scope: 'term', credits: exchangeTerm, limit: exchangeLimits.perTerm });
        if (exchangeLimits.perSeason !== undefined && exchangeSeason > exchangeLimits.perSeason) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'exchange', scope: 'season', credits: exchangeSeason, limit: exchangeLimits.perSeason });
        if (seasonalCredits > seasonalCap) problems.push({ kind: 'over-seasonal-cap', term: pt.term, credits: seasonalCredits, cap: seasonalCap });
        if (kmoocTermAsked > kLimits.perTerm) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'kmooc', scope: 'term', credits: kmoocTermAsked, limit: kLimits.perTerm });
        if (kmoocTermAsked > 0 && kmoocAsked > kLimits.total) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'kmooc', scope: 'total', credits: kmoocAsked, limit: kLimits.total });
        if (imagineCredits > 0) {
          if (imagineCredits > imagine.perSummer) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'imagine-summer', scope: 'summer', credits: imagineCredits, limit: imagine.perSummer });
          const elig = imagineEligibility({ semester, prevTerm: pt.term - 1, summerGraduation: false, leaveNext: leaveAfter.has(pt.term - 1) });
          if (!elig.ok) problems.push({ kind: 'source-ineligible', term: pt.term, source: 'imagine-summer', reasons: elig.reasons });
        }
        if (pt.mySemester) {
          const track = sourceRule('my-semester', rules).tracks?.find((x) => x.id === pt.mySemester!.track);
          if (track && myCredits > track.perTerm.max) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'my-semester', scope: 'term', credits: myCredits, limit: track.perTerm.max, name: track.name });
          if (track && myCredits < track.perTerm.min) problems.push({ kind: 'source-over-limit', term: pt.term, source: 'my-semester', scope: 'term-min', credits: myCredits, limit: track.perTerm.min, name: track.name });
        }
        if (credits > creditLimit) problems.push({ kind: 'over-credit-cap', term: pt.term, credits, cap: creditLimit });
        if (retakeCredits > 0) retakeTerms.push({ term: pt.term, credits: retakeCredits, limitCredits: retakeLimitCredits });
        const minCredits = bundle.common.registration?.minCredits ?? 0;
        if (credits > 0 && credits < minCredits && !abroad) problems.push({ kind: 'under-credit-min', term: pt.term, credits, min: minCredits });
        if (credits > 0 || outsideCapCredits > 0 || seasonalCredits > 0) lastStudyTerm = Math.max(lastStudyTerm, pt.term);
      }
      return {
        term: pt.term,
        label: termLabel(pt.term),
        semester,
        past,
        abroad,
        overseasCredits,
        credits,
        creditCap: creditLimit,
        outsideCapCredits,
        seasonalCredits,
        seasonalCap,
        imagineCredits,
        sources,
        mySemester: pt.mySemester?.track ?? null,
        points,
        pointCap: termCap(extracurricular, pt.term),
        carriedIn: 0,
        recognized: 0,
        carriedOut: 0,
        problems,
      };
    });

  // 재수강 한도: 학기당(4학년 빼고)과 재학 중(이미 쓴 학점 + 계획)
  if (retakeRule) {
    for (const p of retakeLimitProblems(retakeRule, usedRetakeCredits(cur, s.records), retakeTerms)) terms.find((t) => t.term === p.term)?.problems.push(p);
  }

  // K-MOOC 졸업예정학기 한도(졸업예정학기에 한해 최대 3학점)
  const finalTerm = terms.find((t) => t.term === lastStudyTerm);
  const kmoocLast = finalTerm?.sources.kmooc ?? 0;
  if (finalTerm && !finalTerm.past && kmoocLast > kLimits.graduatingTerm) finalTerm.problems.push({ kind: 'source-over-limit', term: finalTerm.term, source: 'kmooc', scope: 'graduating', credits: kmoocLast, limit: kLimits.graduatingTerm });

  // 비교과는 학기 한도와 이월 규정대로 센다(lib/extracurricular/carry.ts). 지금 학기부터 정규 8학기(또는 계획의 마지막 학기)까지.
  const first = s.completedTerms + 1;
  const last = Math.max(first, NORMAL_TERMS, ...terms.map((t) => t.term));
  const pointsOf = (term: number) => terms.find((t) => t.term === term)?.points ?? 0;
  const recognition = recognizePoints(consecutiveTerms(first, last, pointsOf), extracurricular, s.carryOverPoints);
  for (const r of recognition) {
    const t = terms.find((x) => x.term === r.term);
    if (!t) continue;
    Object.assign(t, { carriedIn: r.carriedIn, recognized: r.recognized, carriedOut: r.carriedOut });
    if (r.lost > 0) t.problems.push({ kind: 'over-point-cap', term: r.term, points: r.earned, cap: termCap(extracurricular, r.term), carried: r.carriedOut, lost: r.lost, noNextTerm: r.noNextTerm > 0 });
  }
  const countedPoints = recognition.reduce((a, r) => a + r.recognized, 0);

  // 계획한 과목을 통과했다고 치고 다시 판정한다.
  // countedPoints에 이번 학기로 넘어온 이월이 이미 들어 있어 carryOverPoints는 비운다(evaluate가 두 번 세지 않게, AE-1)
  const after: Student = { ...s, records: [...s.records, ...plannedRecords], extracurricularPoints: s.extracurricularPoints + countedPoints, carryOverPoints: 0 };
  const report = evaluate(cur, bundle, after, adjustments);
  const projected: Assessment = { report, graduation: estimateGraduation(report, lastStudyTerm, creditCap) };
  const shortfall: Shortfall = {
    credits: report.remaining.credits,
    units: [...report.slots, ...report.additions.filter((a) => a.type === 'minor')]
      .filter((u) => u.remaining > 0 || u.missingRequired.length > 0)
      .map((u) => ({ unitName: u.unitName, credits: u.remaining, missingRequired: u.missingRequired })),
    liberal: Math.max(0, report.liberal.required - report.liberal.earned),
    liberalGroups: report.liberalDetail?.required.filter((g) => !g.done).map((g) => g.label) ?? [],
    liberalAreas: report.liberalDetail?.distribution?.needAreas ?? 0,
    liberalAreaCredits: report.liberalDetail?.distribution?.needCredits ?? 0,
    free: Math.max(0, report.free.required - report.free.earned),
    points: report.extracurricular.remaining,
  };
  const problems = terms.flatMap((t) => t.problems);
  const blocking = problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind));
  const satisfied = shortfall.credits === 0 && shortfall.points === 0 && shortfall.units.length === 0 && (report.liberalDetail?.done ?? true);
  // 졸업 학기는 교과 기준이다(#77): 계획을 다 들은 학기 + 남은 학점을 채우는 학기. 비교과 부족은 학기를 늘려도 교과 배치로는 채워지지 않으므로
  // 졸업 학기를 미루지 않고 shortfall.points로 따로 알린다(complete는 비교과까지 채워야 true).
  // 다만 이 계획이 추가 학기의 비교과까지 세어야 기준을 채우면, 그 학기를 마쳐야 졸업한다(결정 76).
  let pointsLeft = shortfall.points > 0 ? 0 : extracurricular.target - s.extracurricularPoints;
  const pointsTerm = recognition.find((r) => pointsLeft > 0 && (pointsLeft -= r.recognized) <= 0)?.term ?? 0;
  const graduationTerm = Math.max(lastStudyTerm + projected.graduation.trace.byCredits, pointsTerm, NORMAL_TERMS);

  return {
    combinationError: null,
    terms,
    problems,
    projected,
    shortfall,
    graduationTerm,
    graduationLabel: termLabel(graduationTerm),
    delayedTerms: graduationTerm - NORMAL_TERMS,
    complete: satisfied && blocking.length === 0,
    creditRules: creditRulesOf(bundle),
  };
}
