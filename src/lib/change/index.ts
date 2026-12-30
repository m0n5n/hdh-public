// 트랙 변경·전부(과)·전공 더하기를 신청할 수 있는지, 바꾸면 학점과 졸업 시기가 어떻게 되는지 한 번에 확인한다.
// 조건은 src/data/curriculum/change-rules.json(학교 안내 페이지 기준)에서 읽는다. 여기서 문장을 만들지 않는다.
import { BundleError, findUnitVersion, inYears, nearestUnitVersion, matchInVersion, sameCourses, type Curriculum } from '../curriculum/load';
import type { Area, Category, SlotRole, Student, Unit } from '../curriculum/schema';
import { applyChange, assess, type Assessment, type Change } from '../engine/assess';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { NORMAL_TERMS, termLabel } from '../engine/graduation';
import { autoPlan, pickPlan } from '../roadmap/auto-plan';
import { inProgressOf, withInProgress, type InProgressCourse } from '../roadmap/inprogress';
import type { Roadmap } from '../roadmap/schema';
import { regularTermNumbers } from '../roadmap/regular';
import { currentTerm } from '../roadmap/terms';

export type ChangeRequest =
  /** 제1·제2트랙(전공)이나 부전공 자리를 다른 단위로 바꾼다 */
  | { type: 'slot'; role: SlotRole; unit: string }
  /** 부전공이나 마이크로디그리를 더한다 */
  | { type: 'add'; addition: 'minor' | 'md'; unit: string };

/** 어떤 절차를 밟게 되는지 */
export type ChangeRoute = 'track-change' | 'transfer' | 'extra-unit' | 'md';

/** met 충족, unmet 지금은 안 됨, self-check 본인이 확인할 것, info 알아 둘 것 */
export type ConditionStatus = 'met' | 'unmet' | 'self-check' | 'info';

export type Condition =
  /** 신청할 수 있는 재학 학기 */
  | { kind: 'enrolled-term'; status: ConditionStatus; current: number; from: number; to: number; source: string }
  /** 변경 횟수 제한. limit이 null이면 제한 없음 */
  | { kind: 'count-limit'; status: ConditionStatus; limit: number | null; source: string }
  /** 같은 모집단위 안에서 옮기는지 */
  | { kind: 'same-admission-unit'; status: ConditionStatus; from: string; to: string; source: string }
  /** 전부(과) 선발 방식 */
  | { kind: 'selection'; status: ConditionStatus; text: string; source: string }
  /** 선발 인원이 정해진 경우 */
  | { kind: 'quota'; status: ConditionStatus; text: string; source: string }
  /** 학교 안내에 적힌, 본인이 확인할 조건 */
  | { kind: 'self-check'; status: ConditionStatus; text: string; source: string | null }
  /** 내 학번에 적용할 교육과정이 있는지 */
  /** usedYear가 있으면 내 학번 판이 없어 그 학번 판으로 계산했다(학부(과) 확인) */
  | { kind: 'curriculum'; status: ConditionStatus; unitName: string; admissionYear: number; usedYear?: number }
  /** 신청을 받는 달. months가 비어 있으면 학사공지 확인 */
  | { kind: 'application-window'; status: ConditionStatus; months: number[]; source: string }
  /** 전공을 하나 더 할 때의 주의 */
  | { kind: 'warning'; status: ConditionStatus; text: string; source: string }
  /** 일반선택으로 들은 과목을 새 전공 학점으로 돌리려면 이수구분 변경이 받아들여져야 함 */
  | { kind: 'reclassify'; status: ConditionStatus; codes: string[]; credits: number };

export interface CreditEffect {
  /** 새 전공에서 그대로 인정되는 과목(pending은 빠진다) */
  recognized: { code: string; category: Category }[];
  recognizedCredits: number;
  /** 전공에서 빠져 일반선택 학점으로 바뀌는 과목 */
  converted: string[];
  convertedCredits: number;
  /** 아직 듣지 않은 전공기초·전공필수 과목(후보). 부전공처럼 필수 학점이 과목 수보다 적으면 이 가운데 일부만 들으면 된다 */
  newRequired: string[];
  /** 새 전공에서 더 채워야 할 전공기초·전공필수 학점 */
  newRequiredCredits: number;
  /** 일반선택으로 들었지만 새 전공의 과목이라, 이수구분 변경이 받아들여지면 새 전공 학점이 되는 과목 */
  pending: { code: string; category: Category }[];
  pendingCredits: number;
}

export type ChangeVerdict =
  /** 조건을 채웠고 졸업 시기도 그대로 */
  | 'possible'
  /** 조건은 채웠지만 졸업이 늦어짐 */
  | 'possible-later'
  /** 본인이 확인할 조건이나 선발 절차가 남음 */
  | 'needs-check'
  /** 지금은 신청 조건에 맞지 않음 */
  | 'not-now';

export interface ChangeCheck {
  request: ChangeRequest;
  route: ChangeRoute;
  fromUnit: { id: string; name: string } | null;
  toUnit: { id: string; name: string };
  conditions: Condition[];
  /** 조합 자체를 계산할 수 없으면 까닭이 들어가고, 아래 값들은 null이다 */
  error: string | null;
  credits: CreditEffect | null;
  before: Assessment | null;
  after: Assessment | null;
  /** 더 들어야 하는 학점의 차이(바꾼 뒤 - 지금) */
  extraCredits: number | null;
  /**
   * 과목이 열리는 학기와 선수과목까지 넣어 계산한 졸업 학기.
   * after는 이수구분 변경(pending)이 받아들여진다고 본 값, afterIfDenied는 받아들여지지 않을 때의 값(pending이 없으면 after와 같다).
   */
  graduation: { before: number; after: number; afterIfDenied: number; label: string; extraTerms: number; delayedTerms: number; unplaced: string[] } | null;
  verdict: ChangeVerdict;
}

/** 일반선택으로 들은 기록 가운데 새 단위의 과목을 그 자리(role)로 옮긴 학생. 이수구분 변경이 받아들여진 경우를 계산할 때 쓴다. */
function reclassified(cur: Curriculum, student: Student, version: NonNullable<ReturnType<typeof findUnitVersion>>, role: Area): Student {
  return { ...student, records: student.records.map((r) => (r.area === 'free' && matchInVersion(cur, version, r.code) ? { ...r, area: role } : r)) };
}

function toChange(student: Student, request: ChangeRequest): Change {
  if (request.type === 'slot') return { slots: { [request.role]: request.unit } };
  return { additions: [...student.additions.filter((a) => a.unit !== request.unit), { type: request.addition, unit: request.unit }] };
}

/**
 * opts.inProgress: 이번 학기 수강 중인 과목. 주면 그 과목을 마쳤다고 보고 학점과 졸업 시기를 센다(신청 조건의 재학 학기는 지금 학기 그대로).
 */
export function checkChange(original: Student, request: ChangeRequest, cur: Curriculum, opts: { inProgress?: InProgressCourse[] } = {}): ChangeCheck {
  const student = original;
  const target = cur.units.get(request.unit);
  if (!target) throw new BundleError(`교육과정 단위 ${request.unit}가 없다.`);
  const rules = cur.changeRules.find((r) => inYears(r.years, student.admissionYear));
  if (!rules) throw new BundleError(`${student.admissionYear}학번에 적용할 변경 기준이 없다(change-rules.json).`);

  const fromId = request.type === 'slot' ? student.slots[request.role] : undefined;
  const from = fromId ? (cur.units.get(fromId) ?? null) : null;
  const term = currentTerm(student);
  const within = (range: { from: number; to: number }): ConditionStatus => (term >= range.from && term <= range.to ? 'met' : 'unmet');
  const conditions: Condition[] = [];
  let route: ChangeRoute;

  if (request.type === 'add' && request.addition === 'md') {
    route = 'md';
  } else if (request.type === 'add' || (request.type === 'slot' && !from)) {
    // 전공을 하나 더 하는 경우(부전공 더하기, 비어 있던 자리 채우기)
    route = 'extra-unit';
    const r = rules.extraUnit;
    // 학과 소속 학생은 다전공(2학기 이상 이수부터), 트랙제 학생은 제3트랙(4학기 이상 이수부터)
    const department = cur.units.get(student.slots.primary)?.kind === 'department';
    const range = department && r.departmentEnrolledTerms ? r.departmentEnrolledTerms : r.enrolledTerms;
    conditions.push({ kind: 'enrolled-term', status: within(range), current: term, ...range, source: r.source });
    if (r.applicationMonths.length > 0) conditions.push({ kind: 'application-window', status: 'info', months: r.applicationMonths, source: r.source });
    conditions.push({ kind: 'warning', status: 'info', text: r.warning, source: r.source });
  } else if (request.type === 'slot' && request.role === 'primary' && from && from.affiliation !== target.affiliation) {
    // 제1트랙을 다른 모집단위로 옮기면 전부(과) 절차가 필요할 수 있다.
    route = 'transfer';
    const r = rules.transfer;
    conditions.push({ kind: 'same-admission-unit', status: 'self-check', from: from.affiliation, to: target.affiliation, source: rules.trackChange.source });
    conditions.push({ kind: 'enrolled-term', status: within(r.enrolledTerms), current: term, ...r.enrolledTerms, source: r.source });
    for (const text of r.selfChecks) conditions.push({ kind: 'self-check', status: 'self-check', text, source: r.source });
    conditions.push({ kind: 'selection', status: 'info', text: r.selection, source: r.source });
    conditions.push({ kind: 'application-window', status: 'info', months: r.applicationMonths, source: r.source });
  } else {
    route = 'track-change';
    const r = rules.trackChange;
    conditions.push({ kind: 'enrolled-term', status: within(r.enrolledTerms), current: term, ...r.enrolledTerms, source: r.source });
    conditions.push({ kind: 'count-limit', status: 'met', limit: r.limitCount, source: r.source });
    if (request.type === 'slot' && request.role === 'primary' && from) {
      conditions.push({ kind: 'same-admission-unit', status: 'met', from: from.affiliation, to: target.affiliation, source: r.source });
    }
    conditions.push({ kind: 'application-window', status: 'info', months: r.applicationMonths, source: r.source });
  }

  if (request.type === 'slot') {
    for (const q of rules.quotas) {
      if (q.role === request.role && q.targetCollege === target.college) conditions.push({ kind: 'quota', status: 'self-check', text: q.text, source: q.source });
    }
  }
  // 내 학번 판이 없으면 가장 가까운 판으로 계산하고, 학부(과)에 확인할 조건으로 남긴다.
  const near = nearestUnitVersion(target, student.admissionYear);
  const version = near.version;
  conditions.push(
    near.exact
      ? { kind: 'curriculum', status: 'met', unitName: target.name, admissionYear: student.admissionYear }
      : { kind: 'curriculum', status: 'self-check', unitName: target.name, admissionYear: student.admissionYear, usedYear: version.years.from },
  );
  for (const e of version?.entryConditions ?? []) conditions.push({ kind: 'self-check', status: 'self-check', text: e.text, source: null });

  const base = { request, route, fromUnit: from ? { id: from.id, name: from.name } : null, toUnit: { id: target.id, name: target.name }, conditions };
  const failed = (error: string): ChangeCheck => ({ ...base, error, credits: null, before: null, after: null, extraCredits: null, graduation: null, verdict: 'not-now' });

  // 여기부터 학점·졸업 시기는 수강 중인 과목을 마쳤다고 본 학생으로 센다.
  const done = withInProgress(original, opts.inProgress ?? [], cur);
  // 일반선택으로 들은 새 전공 과목: 이수구분 변경이 받아들여지면 새 전공 학점이 된다(받아들여지는지는 학사운영팀 확인).
  const role: Area | null = request.type === 'slot' ? request.role : request.addition === 'minor' ? 'minor' : null;
  const moved = changeCredits(done, request, cur);
  const pendingCodes = moved.pending;
  if (pendingCodes.length > 0) conditions.push({ kind: 'reclassify', status: 'self-check', codes: pendingCodes, credits: moved.pendingCredits });

  let before: Assessment;
  let after: Assessment;
  let changed: Student;
  let plan: { before: number; after: number; afterIfDenied: number; unplaced: string[] };
  try {
    const plain = applyChange(done, toChange(done, request));
    changed = role && pendingCodes.length > 0 ? reclassified(cur, plain, version, role) : plain;
    before = assess(done, cur);
    after = assess(changed, cur);
    // 졸업 시기는 홈·로드맵·졸업 내비와 같은 배치기(기준 계획의 자동 배치, 기본 조건)로 센다(#76: 배치기는 하나만)
    const planned = (s: Student) => {
      const p = pickPlan(autoPlan(s, cur)).plan;
      // 비교과를 학기 한도까지 받아도 더 걸리면 그 학기까지 센다. 홈 · 로드맵의 점검(checkRoadmap)과 같은 규칙이다(결정 76)
      const byPoints = s.completedTerms + assess(s, cur).report.extracurricular.minTermsNeeded;
      return { term: Math.max(p.verdict.graduation.term, byPoints), unplaced: p.unmet.flatMap((u) => (u.kind === 'course' ? [u.code] : [])) };
    };
    const planAfter = planned(changed);
    const afterIfDenied = changed === plain ? planAfter.term : planned(plain).term;
    plan = { before: planned(done).term, after: planAfter.term, afterIfDenied, unplaced: planAfter.unplaced };
  } catch (e) {
    if (!(e instanceof BundleError)) throw e;
    return failed(e.message);
  }

  const credits = creditEffect(cur, done, target, request, after, moved);
  const graduation = {
    ...plan,
    label: termLabel(plan.after),
    extraTerms: plan.after - plan.before,
    delayedTerms: Math.max(0, plan.after - NORMAL_TERMS),
  };
  const verdict: ChangeVerdict = conditions.some((c) => c.status === 'unmet')
    ? 'not-now'
    : conditions.some((c) => c.status === 'self-check')
      ? 'needs-check'
      : graduation.extraTerms > 0
        ? 'possible-later'
        : 'possible';

  return { ...base, error: null, credits, before, after, extraCredits: after.report.remaining.credits - before.report.remaining.credits, graduation, verdict };
}

/** 바꾸면 자리가 움직이는 과목과 학점(docs/decisions.md 56) */
export interface ChangeCredits {
  /** 일반선택으로 들었지만 새 전공의 과목(이수구분 변경이 받아들여지면 전공 학점). 화면의 "전공 인정 확인" */
  pending: string[];
  pendingCredits: number;
  /** 전공에서 빠져 일반선택으로 넘어가는 과목 */
  converted: string[];
  convertedCredits: number;
}

/**
 * 바꿀 때 움직이는 학점을 세는 함수 하나. checkChange · 상담 카드 · 첫 화면 조각 · 비교함 · 로드맵 점검이 모두 이 값을 쓴다.
 * student는 이번 학기 수강 중 과목을 마쳤다고 본 학생(withInProgress)을 넣는다. 로드맵이 있으면 changeCreditsOf를 쓴다.
 */
export function changeCredits(student: Student, request: ChangeRequest, cur: Curriculum): ChangeCredits {
  const target = cur.units.get(request.unit);
  if (!target) throw new BundleError(`교육과정 단위 ${request.unit}가 없다.`);
  const version = nearestUnitVersion(target, student.admissionYear).version;
  const passed = passedCodes(cur, student);
  const creditsOf = (codes: string[]) => codes.reduce((sum, c) => sum + (cur.catalog.get(c)?.credits ?? 0), 0);
  const codesIn = (area: Area, inTarget: boolean) => [...new Set(student.records.filter((r) => r.area === area && passed.has(r.code) && !!matchInVersion(cur, version, r.code) === inTarget).map((r) => r.code))];
  // 마이크로디그리는 전공 학점 안에서 인정돼 자리를 옮기지 않는다
  const pending = request.type === 'slot' || request.addition === 'minor' ? codesIn('free', true) : [];
  // 자리를 바꾸는 경우에만 기존 전공 학점이 일반선택으로 넘어간다
  const converted = request.type === 'slot' ? codesIn(request.role, false) : [];
  return { pending, pendingCredits: creditsOf(pending), converted, convertedCredits: creditsOf(converted) };
}

/** 대표 로드맵의 이번 학기 수강 중 과목까지 포함해 센 값(결정 42와 같은 기준) */
export function changeCreditsOf(student: Student, roadmap: Pick<Roadmap, 'terms'>, request: ChangeRequest, cur: Curriculum): ChangeCredits {
  return changeCredits(withInProgress(student, inProgressOf(student, roadmap), cur), request, cur);
}

/** 화면이 쓰는 바꾸기 확인: 로드맵의 이번 학기 수강 중 과목을 마쳤다고 보고 센다(결정 42·56). 화면은 checkChange를 바로 부르지 않는다 */
export function checkChangeWith(student: Student, roadmap: Pick<Roadmap, 'terms'>, request: ChangeRequest, cur: Curriculum): ChangeCheck {
  return checkChange(student, request, cur, { inProgress: inProgressOf(student, roadmap) });
}

/** 지금까지 들은 과목이 새 전공에서 어떻게 처리되는지 */
function creditEffect(cur: Curriculum, student: Student, target: Unit, request: ChangeRequest, after: Assessment, moved: ChangeCredits): CreditEffect {
  const version = nearestUnitVersion(target, student.admissionYear).version;
  const passed = passedCodes(cur, student);
  // 그대로 인정되는 과목과 이수구분 변경이 필요한 과목(pending)을 나눠 센다.
  const pending = moved.pending.map((code) => ({ code, category: matchInVersion(cur, version, code)!.category }));
  const pendingSet = new Set(moved.pending.flatMap((code) => [...sameCourses(cur, code)]));
  const recognized = version.courses.filter((c) => hasPassed(cur, passed, c.code) && !pendingSet.has(c.code)).map((c) => ({ code: c.code, category: c.category }));
  const report = request.type === 'slot' ? after.report.slots.find((s) => s.role === request.role) : after.report.additions.find((a) => a.unitId === target.id);
  return {
    recognized,
    recognizedCredits: recognized.reduce((sum, r) => sum + (cur.catalog.get(r.code)?.credits ?? 0), 0),
    pending,
    pendingCredits: moved.pendingCredits,
    converted: moved.converted,
    convertedCredits: moved.convertedCredits,
    newRequired: report?.missingRequired ?? [],
    newRequiredCredits: report?.byCategory
      ? (['전공기초', '전공필수'] as const).reduce((a, c) => a + Math.max(0, report.byCategory![c].required - report.byCategory![c].earned), 0)
      : 0,
  };
}

/** 바꿀 수 있는 대상 목록(지금 고른 단위와 마이크로디그리는 뺀다). 화면의 선택 목록에 쓴다. */
export function changeTargets(student: Student, cur: Curriculum, kind: 'slot' | 'minor' | 'md'): Unit[] {
  const taken = new Set([...Object.values(student.slots), ...student.additions.map((a) => a.unit)]);
  return [...cur.units.values()].filter((u) => !taken.has(u.id) && (kind === 'md' ? u.kind === 'md' : u.kind !== 'md'));
}

/**
 * 자리를 바꾼 학생. 일반선택으로 들은 새 전공 과목은 이수구분 변경이 받아들여진다고 보고 새 전공 학점으로 옮긴다
 * (checkChange의 after와 같은 가정, 받아들여지는지는 학사운영팀 확인).
 */
export function changedStudent(student: Student, request: ChangeRequest, cur: Curriculum): Student {
  const plain = applyChange(student, toChange(student, request));
  const role: Area | null = request.type === 'slot' ? request.role : request.addition === 'minor' ? 'minor' : null;
  const target = cur.units.get(request.unit);
  if (!role || !target) return plain;
  return reclassified(cur, plain, nearestUnitVersion(target, student.admissionYear).version, role);
}

/**
 * 남은 학점을 정규 학기와 계절학기로 채울 수 있는지.
 * regular: 남은 정규 학기에 기본 한도(18)로 채움. seasonal: 계절학기를 더하면 채움. extended: 계절학기를 다 써도 모자라
 * 학기 한도를 늘려야(성적 우수·학점이월, 21) 채움. later: 그래도 모자라 정규 학기 안에 졸업할 수 없음.
 */
export type OutlookVerdict = 'regular' | 'seasonal' | 'extended' | 'later';

export interface GraduationOutlook {
  /** 수강 중인 과목을 마쳤다고 본 뒤 더 들어야 할 학점 */
  remainingCredits: number;
  majorRemaining: number;
  /** 수강 중인 과목을 마쳤다고 본 뒤 다닌 학기 수 */
  completedTerms: number;
  /** 정규 졸업(8학기)까지 남은 정규 학기 수와 그 학기 순번 */
  regularTerms: number[];
  cap: number;
  extendedCap: number;
  /** 계절학기 한 번의 최대 학점. 규칙이 없으면 0 */
  seasonalMax: number;
  /** 남은 정규 학기 앞뒤로 들을 수 있는 계절학기 수(정규 학기마다 한 번으로 센다: 겨울·여름) */
  seasons: number;
  verdict: OutlookVerdict;
  /** seasonal일 때 계절학기로 채울 학점 */
  seasonalCredits: number;
  /** 바꾼 뒤(또는 지금)의 판정. 전공별 학점 */
  assessment: Assessment;
}

/**
 * 이번 학기 수강 중인 과목(inProgress)을 마쳤다고 보고, 지금 조합 또는 바꾼 조합(request)으로 정규 학기 안에 졸업할 수 있는지 센다.
 * 과목이 열리는 학기는 보지 않고 학점만 센다(열리는 학기까지 넣은 졸업 학기는 draftPlan·criticalPath가 센다).
 */
export function graduationOutlook(student: Student, cur: Curriculum, opts: { inProgress?: InProgressCourse[]; request?: ChangeRequest } = {}): GraduationOutlook {
  const done = withInProgress(student, opts.inProgress ?? [], cur);
  const s = opts.request ? changedStudent(done, opts.request, cur) : done;
  const assessment = assess(s, cur);
  const common = cur.commons.find((c) => inYears(c.years, s.admissionYear))!;
  const cap = common.termCreditCap;
  const reg = common.registration;
  const extendedCap = reg ? Math.max(cap + reg.honors.extra, reg.carryOver.totalMax) : cap;
  const seasonalMax = reg?.seasonalMaxCredits ?? 0;
  // 수강 중 과목은 위 withInProgress가 다닌 학기로 넣었으므로 여기서는 다닌 학기만 뺀다(남은 학기 함수 하나, V-1)
  const regularTerms = regularTermNumbers(s.completedTerms, false);
  const seasons = regularTerms.length;
  const need = assessment.report.remaining.credits;
  const regular = regularTerms.length * cap;
  const verdict: OutlookVerdict =
    need <= regular ? 'regular' : need <= regular + seasons * seasonalMax ? 'seasonal' : need <= regularTerms.length * extendedCap + seasons * seasonalMax ? 'extended' : 'later';
  return {
    remainingCredits: need,
    majorRemaining: assessment.report.remaining.majorCredits,
    completedTerms: s.completedTerms,
    regularTerms,
    cap,
    extendedCap,
    seasonalMax,
    seasons,
    verdict,
    seasonalCredits: verdict === 'seasonal' ? need - regular : 0,
    assessment,
  };
}

/** 학생이 바꾸려고 마음먹은 전공(Student.plannedChange)을 트랙 바꾸면?의 요청으로. 없으면 null */
export function plannedRequest(student: Pick<Student, 'plannedChange'>): ChangeRequest | null {
  const p = student.plannedChange;
  return p ? { type: 'slot', role: p.slot, unit: p.to } : null;
}

export * from './fill';
export * from './auto';
export * from './rest';
