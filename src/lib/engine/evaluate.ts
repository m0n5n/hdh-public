// 졸업요건 판정. 화면, 서버, 데이터베이스를 모르는 순수 함수다.
// 같은 입력에는 항상 같은 결과가 나와야 하고, 결과가 나온 까닭을 issues로 거슬러 볼 수 있어야 한다.
// 화면에 보일 문장은 여기서 만들지 않는다. issues는 종류와 값만 담고, 문장은 src/content/ko.ts가 만든다.
import { matchInVersion, sameCourses, sumMin, type Bundle, type BundleSlot, type Curriculum, type VersionNote } from '../curriculum/load';
import { CATEGORIES, type Area, type Category, type CategoryMin, type CourseRecord, type Grade, type Student, type UnitVersion } from '../curriculum/schema';
import { liberalDetailOf, type LiberalDetail } from './liberal';
import { creditSources, sourceOfCode, sourceRule, type CreditSourceId, type OtherSourceId } from '../curriculum/credit-sources';
import { countsInGpa } from './credit-sources';
import { termsForPoints } from '../extracurricular/carry';
import type { ReportTrace, TraceEntry, TraceSkip, TraceTarget } from './trace';


export interface Progress {
  earned: number;
  required: number;
}

export interface SlotReport {
  role: BundleSlot['role'];
  label: string;
  unitId: string;
  unitName: string;
  unitKind: string;
  byCategory: Record<Category, Progress>;
  earned: number;
  required: number;
  /** 이 단위에서 더 들어야 할 전공 학점 */
  remaining: number;
  /** 아직 듣지 않은 전공기초·전공필수 과목 코드(그 이수구분 학점을 이미 채웠으면 빠진다) */
  missingRequired: string[];
  entryConditions: string[];
}

export interface AdditionReport {
  type: 'minor' | 'md';
  label: string;
  unitId: string;
  unitName: string;
  earned: number;
  required: number;
  remaining: number;
  /** 3학점 과목 기준으로 몇 과목이 남았는지 */
  remainingCourses: number;
  /** 부전공만: 아직 듣지 않은 전공기초·전공필수 과목 코드 */
  missingRequired: string[];
  byCategory?: Record<Category, Progress>;
}

/** 판정하면서 따로 처리한 과목. 화면은 이 목록으로 "왜 이렇게 계산됐는지"를 설명한다. */
export type Issue =
  /** 지금 조합의 전공으로 인정되지 않아 일반선택 학점으로 넘어간 과목 */
  | { kind: 'converted-to-free'; code: string; unitName: string | null }
  /** 교과목 사전에 없어 계산에서 뺀 과목 */
  | { kind: 'unknown-course'; code: string }
  /** 대체 과목 표에 따라 다른 과목(as)의 요건으로 인정한 과목 */
  | { kind: 'substituted'; code: string; as: string }
  /** 이수구분이 없어 추정한 과목. unitName이 null이면 일반선택으로 계산했다 */
  | { kind: 'inferred-area'; code: string; unitName: string | null }
  /** 다시 들어 마지막 성적만 반영한 과목 */
  | { kind: 'retaken'; code: string }
  /** 이 단위(unitName)의 전공기초·전공필수인데 학점은 다른 곳(countedIn)에 들어가 있는 과목 */
  | { kind: 'counted-elsewhere'; code: string; unitName: string; countedIn: string };

/** 과목 코드 없이 더하는 학점. 교환학생·현장실습처럼 학점만 인정받은 경우와, 로드맵에서 과목을 아직 정하지 않은 칸에 쓴다. */
export interface CreditAdjustment {
  area: Area;
  /** 전공 영역이면 이수구분. 비우면 전공선택으로 센다 */
  category?: Category;
  /** 교양이면 선택필수교양 분야(로드맵에서 "인문학 분야 한 과목"처럼 분야만 정한 칸) */
  liberalArea?: string;
  credits: number;
  /** 학점 출처(로드맵의 K-MOOC·학점교류·내가그린학기 칸). 출처별 학점(Report.bySource)에 센다 */
  source?: CreditSourceId;
}

/** 출처별로 딴 학점(정규 수강신청이 아닌 것). major는 전공으로 들어간 학점, pending은 인정 학점을 아직 모르는(0학점) 기록 수 */
export interface SourceTally {
  credits: number;
  liberal: number;
  free: number;
  major: number;
  count: number;
  pending: number;
}

export interface Report {
  admissionYear: number;
  /** 학번에 맞는 판이 없어 가장 가까운 판으로 계산한 단위(화면이 "학부(과)에 확인" 안내를 붙인다) */
  versionNotes: VersionNote[];
  programId: string;
  programName: string;
  total: Progress;
  slots: SlotReport[];
  additions: AdditionReport[];
  liberal: Progress;
  liberalDetail: LiberalDetail | null;
  free: Progress;
  /** value는 소수 셋째 자리에서 반올림한 값(판정에 쓴다) */
  gpa: { value: number | null; min: number; ok: boolean | null };
  /** 반올림 전 평점. 화면 표시는 features/gpa.ts가 학교 화면처럼 소수 셋째 자리에서 버려 보여 준다 */
  gpaExact: number | null;
  /** 평점에 넣은 학점(분모). 재수강 계산기(lib/retake)가 평점 변화를 셀 때 쓴다 */
  gpaCredits: number;
  extracurricular: {
    earned: number;
    target: number;
    remaining: number;
    minTermsNeeded: number;
    perTermCap: number;
    /** 다음 학기로 넘길 수 있는 최대 포인트 */
    carryOverCap: number;
    /** 이 재학 학기 순번부터 finalTermCap까지 인정(8학기 차·초과학기). 규칙에 없으면 undefined */
    finalTermFrom?: number;
    finalTermCap?: number;
    /** 졸업예정자 활동 인정 마감(월-일), 졸업 학기(1·2학기)별 */
    graduatingDeadline?: { 1: string; 2: string };
    /** 지난 학기에서 넘어와 이번 학기(completedTerms + 1번째) 인정분에 들어가는 포인트 */
    carriedIn: number;
    /** carriedIn 가운데 이번 학기 한도 안이라 earned에 이미 넣은 포인트 */
    carriedCounted: number;
  };
  remaining: { credits: number; majorCredits: number };
  /** 출처별 학점(K-MOOC, 외부사이버, 학점교류, 상상더학기, 내가그린학기). 기록이 없는 출처는 빠진다 */
  bySource: Partial<Record<OtherSourceId, SourceTally>>;
  manualChecks: string[];
  issues: Issue[];
  /** 숫자마다 "왜?"(M-4): 계산에 쓴 기록과 단계. 위 값과 같은 계산에서 나온다(tests/explain.test.ts) */
  trace: ReportTrace;
}

// 4.5 만점 기준(load.ts의 SUPPORTED_GPA_SCALES와 짝). P·NP는 평점에 넣지 않는다.
export const GRADE_POINT: Record<Grade, number | null> = {
  'A+': 4.5, A0: 4.0, 'B+': 3.5, B0: 3.0, 'C+': 2.5, C0: 2.0, 'D+': 1.5, D0: 1.0, F: 0, P: null, NP: null,
};
export const isPassingGrade = (g: Grade): boolean => g !== 'F' && g !== 'NP';
/** counted-elsewhere의 countedIn에 들어가는 값: 전공이 아닌 영역 */
export const COUNTED_AS_LIBERAL = '교양';
export const COUNTED_AS_FREE = '일반선택';
/** "몇 과목 남았는지"를 어림할 때 쓰는 과목당 학점 */
const TYPICAL_COURSE_CREDITS = 3;

const emptyByCategory = (min: CategoryMin): Record<Category, Progress> =>
  Object.fromEntries(CATEGORIES.map((c) => [c, { earned: 0, required: min[c] }])) as Record<Category, Progress>;
const sumEarned = (by: Record<Category, Progress>): number => CATEGORIES.reduce((a, c) => a + by[c].earned, 0);

/**
 * 전공 학점 가운데 더 들어야 할 학점.
 * 전공기초·전공필수를 최소 학점보다 더 들은 만큼은 전공선택으로 인정한다고 가정했다(docs/verified-facts.md).
 */
export function remainingMajor(by: Record<Category, Progress>): number {
  const over = (c: Category) => Math.max(0, by[c].earned - by[c].required);
  const gap = (c: Category, extra = 0) => Math.max(0, by[c].required - by[c].earned - extra);
  return gap('전공기초') + gap('전공필수') + gap('전공선택', over('전공기초') + over('전공필수'));
}

/** 대체 과목으로 이어진 과목들을 하나로 묶는 열쇠 */
const courseKey = (cur: Curriculum, code: string): string => [...sameCourses(cur, code)].sort()[0];

/**
 * 같은 과목(대체 과목 포함)을 다시 들었으면 마지막 기록만 남긴다.
 * 학교 규정: 재수강 성적은 재수강한 최종 성적(F 포함)으로만 인정한다(학업이수가이드 p.13, 수강신청 안내 6225).
 * retaken에는 재수강으로 남은 마지막 기록이 들어간다(평점 상한을 적용한다).
 */
function latestWithRetakes(cur: Curriculum, records: CourseRecord[], issues: Issue[]): { records: CourseRecord[]; retaken: Set<CourseRecord> } {
  const byKey = new Map<string, CourseRecord>();
  const again = new Set<string>();
  for (const r of [...records].sort((a, b) => a.term.localeCompare(b.term))) {
    const key = courseKey(cur, r.code);
    if (byKey.has(key)) {
      issues.push({ kind: 'retaken', code: r.code });
      again.add(key);
    }
    byKey.set(key, r);
  }
  // 성적표의 재수강 표시(retake)는 앞 성적이 기록에 없어도 재수강으로 본다.
  const latest = [...byKey.values()];
  for (const r of latest) if (r.retake && !again.has(courseKey(cur, r.code))) issues.push({ kind: 'retaken', code: r.code });
  return { records: latest, retaken: new Set([...[...again].map((k) => byKey.get(k)!), ...latest.filter((r) => r.retake)]) };
}
function latestRecords(cur: Curriculum, records: CourseRecord[], issues: Issue[]): CourseRecord[] {
  return latestWithRetakes(cur, records, issues).records;
}
/** 재수강 성적의 평점(상한 등급이 있으면 그 등급의 평점을 넘지 않는다) */
const retakePoint = (gp: number, cap: Grade | undefined): number => (cap ? Math.min(gp, GRADE_POINT[cap] ?? gp) : gp);

/** 과목(대체 과목 포함)마다 마지막 기록만 남긴 목록. 판정과 같은 규칙으로 기록을 볼 때 쓴다. */
export function latestRecordsOf(cur: Curriculum, records: CourseRecord[]): CourseRecord[] {
  return latestRecords(cur, records, []);
}

/** 통과한 과목 코드. 대체 과목은 들어 있지 않으므로 hasPassed로 묻는다. */
export function passedCodes(cur: Curriculum, student: Student): Set<string> {
  return new Set(latestRecords(cur, student.records, []).filter((r) => isPassingGrade(r.grade) && cur.catalog.has(r.code)).map((r) => r.code));
}
/** 이 과목이나 대체 과목을 통과했는지 */
export function hasPassed(cur: Curriculum, passed: ReadonlySet<string>, code: string): boolean {
  if (passed.has(code)) return true;
  for (const other of sameCourses(cur, code)) if (passed.has(other)) return true;
  return false;
}

interface Bucket {
  role: Area;
  name: string;
  version: UnitVersion;
  by: Record<Category, Progress>;
}

export function evaluate(cur: Curriculum, bundle: Bundle, student: Student, adjustments: CreditAdjustment[] = []): Report {
  const issues: Issue[] = [];
  const { records, retaken } = latestWithRetakes(cur, student.records, issues);
  const { common, program } = bundle;

  // 전공 학점을 담는 통: 이수 과정의 자리(제1·제2전공, 부전공)와 더한 부전공
  const slotBuckets: Bucket[] = bundle.slots.map((slot) => ({ role: slot.role, name: slot.unit.name, version: slot.version, by: emptyByCategory(slot.min) }));
  const minorAdd = bundle.additions.find((a) => a.type === 'minor');
  const minorBucket: Bucket | null = minorAdd ? { role: 'minor', name: minorAdd.unit.name, version: minorAdd.version, by: emptyByCategory(minorAdd.min) } : null;
  const bucketOf = (area: Area): Bucket | null => slotBuckets.find((b) => b.role === area) ?? (area === 'minor' ? minorBucket : null);

  const liberal: Progress = { earned: 0, required: common.liberalArtsCredits };
  const freeRequired = Math.max(0, program.freeElective - (minorAdd?.reducesFreeElective ? sumMin(minorAdd.min) : 0));
  const free: Progress = { earned: 0, required: freeRequired };
  let totalEarned = 0;
  let gpaSum = 0;
  let gpaCredits = 0;
  const passed = new Set<string>();
  /** 통과한 과목이 어느 통에 들어갔는지(과목 묶음 열쇠 → 통 이름) */
  const countedIn = new Map<string, string>();
  // 설명용 기록(계산에는 쓰지 않는다)
  const entries: TraceEntry[] = [];
  const skipped: TraceSkip[] = [];
  const bucketTarget = (b: Bucket, category: Category): TraceTarget =>
    b === minorBucket ? { area: 'minor', category } : { area: 'slot', index: slotBuckets.indexOf(b), category };

  for (const r of records) {
    const course = cur.catalog.get(r.code);
    if (!course) {
      issues.push({ kind: 'unknown-course', code: r.code });
      skipped.push({ code: r.code, term: r.term, reason: 'unknown-course' });
      continue;
    }
    const raw = GRADE_POINT[r.grade];
    // 재수강 성적은 상한(common.json retake.maxGrade, A0)까지만 평점에 넣는다
    const gp = raw !== null && retaken.has(r) ? retakePoint(raw, common.retake?.maxGrade) : raw;
    if (gp !== null) {
      gpaSum += gp * course.credits;
      gpaCredits += course.credits;
    }
    if (!isPassingGrade(r.grade)) {
      skipped.push({ code: r.code, term: r.term, reason: 'failed' });
      continue;
    }
    totalEarned += course.credits;
    passed.add(r.code);
    const entry = (to: TraceTarget, as?: string) => entries.push({ kind: 'record', code: r.code, term: r.term, credits: course.credits, to, ...(as ? { as } : {}) });

    let area = r.area;
    if (!area) {
      const owner = slotBuckets.find((b) => matchInVersion(cur, b.version, r.code));
      area = owner ? owner.role : 'free';
      issues.push({ kind: 'inferred-area', code: r.code, unitName: owner?.name ?? null });
    }
    if (area === 'liberal') {
      liberal.earned += course.credits;
      countedIn.set(courseKey(cur, r.code), COUNTED_AS_LIBERAL);
      entry({ area: 'liberal' });
      continue;
    }
    if (area === 'free') {
      free.earned += course.credits;
      countedIn.set(courseKey(cur, r.code), COUNTED_AS_FREE);
      entry({ area: 'free', reason: 'free' });
      continue;
    }

    const bucket = bucketOf(area);
    const hit = bucket ? matchInVersion(cur, bucket.version, r.code) : null;
    if (!bucket || !hit) {
      // 트랙을 바꾸면 이전 트랙에서 들은 전공 학점은 일반선택 학점으로 바뀐다(전공트랙제도 안내).
      free.earned += course.credits;
      countedIn.set(courseKey(cur, r.code), COUNTED_AS_FREE);
      issues.push({ kind: 'converted-to-free', code: r.code, unitName: bucket?.name ?? null });
      entry({ area: 'free', reason: 'converted' });
      continue;
    }
    if (hit.viaSubstitution) issues.push({ kind: 'substituted', code: r.code, as: hit.code });
    bucket.by[hit.category].earned += course.credits;
    countedIn.set(courseKey(cur, r.code), bucket.name);
    entry(bucketTarget(bucket, hit.category), hit.viaSubstitution ? hit.code : undefined);
  }

  // 출처별 학점: 외부사이버(과목코드)·상상더학기 등 출처가 적힌 기록
  const bySource: Partial<Record<OtherSourceId, SourceTally>> = {};
  const tally = (source: CreditSourceId, where: 'liberal' | 'free' | 'major', credits: number) => {
    if (source === 'regular') return;
    const t = (bySource[source] ??= { credits: 0, liberal: 0, free: 0, major: 0, count: 0, pending: 0 });
    t.count += 1;
    if (credits === 0) t.pending += 1;
    t.credits += credits;
    t[where] += credits;
  };
  for (const r of records) {
    const course = cur.catalog.get(r.code);
    if (!course || !isPassingGrade(r.grade)) continue;
    const where = countedIn.get(courseKey(cur, r.code));
    tally(r.source ?? sourceOfCode(r.code), where === COUNTED_AS_LIBERAL ? 'liberal' : where === COUNTED_AS_FREE || !where ? 'free' : 'major', course.credits);
  }

  // 직접 입력 과목(과목코드 없음): 인정 구분대로 넣는다. 전공 인정 요청은 학과 승인(majorApproved)이 있을 때만 그 자리의 전공선택
  const rules = creditSources();
  for (const c of student.customRecords ?? []) {
    const rule = c.source === 'regular' ? null : sourceRule(c.source, rules);
    const raw = GRADE_POINT[c.grade];
    if (raw !== null && c.credits > 0 && countsInGpa(rule)) {
      gpaSum += raw * c.credits;
      gpaCredits += c.credits;
    }
    if (!isPassingGrade(c.grade)) continue;
    const bucket = c.recognition === 'major-request' && c.majorApproved ? bucketOf(c.slot) : null;
    if (c.recognition === 'liberal') liberal.earned += c.credits;
    else if (bucket) bucket.by['전공선택'].earned += c.credits;
    else free.earned += c.credits;
    totalEarned += c.credits;
    entries.push({ kind: 'custom', code: c.name, term: c.term, credits: c.credits, to: c.recognition === 'liberal' ? { area: 'liberal' } : bucket ? bucketTarget(bucket, '전공선택') : { area: 'free', reason: 'free' } });
    tally(c.source, c.recognition === 'liberal' ? 'liberal' : bucket ? 'major' : 'free', c.credits);
  }

  const extraByArea = new Map<string, number>();
  for (const adj of adjustments) {
    if (adj.credits <= 0) continue;
    totalEarned += adj.credits;
    const bucket = bucketOf(adj.area);
    if (adj.area === 'liberal') {
      liberal.earned += adj.credits;
      if (adj.liberalArea) extraByArea.set(adj.liberalArea, (extraByArea.get(adj.liberalArea) ?? 0) + adj.credits);
    } else if (bucket) bucket.by[adj.category ?? '전공선택'].earned += adj.credits;
    else free.earned += adj.credits;
    entries.push({ kind: 'adjustment', code: null, term: null, credits: adj.credits, to: adj.area === 'liberal' ? { area: 'liberal' } : bucket ? bucketTarget(bucket, adj.category ?? '전공선택') : { area: 'free', reason: 'free' } });
    if (adj.source) tally(adj.source, adj.area === 'liberal' ? 'liberal' : bucket ? 'major' : 'free', adj.credits);
  }
  const passedRecords = records.filter((r) => isPassingGrade(r.grade) && cur.catalog.has(r.code));
  const liberalDetail = common.liberalRules
    ? liberalDetailOf(cur, common.liberalRules, student, { records: passedRecords, extraByArea, liberalEarned: liberal.earned, englishExempt: student.englishExempt })
    : null;

  // 아직 듣지 않은 전공기초·전공필수 과목. 그 이수구분의 학점을 이미 채웠으면(부전공처럼 필수 학점이 과목 수보다 적은 경우) 더 들을 필요가 없으므로 뺀다.
  const missingRequired = (b: Bucket): string[] => {
    const missing: string[] = [];
    for (const c of b.version.courses) {
      if (c.category === '전공선택' || b.by[c.category].earned >= b.by[c.category].required) continue;
      if (!hasPassed(cur, passed, c.code)) {
        missing.push(c.code);
        continue;
      }
      // 과목은 들었지만 학점이 다른 전공에 들어가 있으면, 이 전공의 필수 학점은 채워지지 않는다.
      const where = countedIn.get(courseKey(cur, c.code));
      if (where && where !== b.name) issues.push({ kind: 'counted-elsewhere', code: c.code, unitName: b.name, countedIn: where });
    }
    return missing;
  };

  const slots: SlotReport[] = bundle.slots.map((slot, i) => {
    const b = slotBuckets[i];
    return {
      role: slot.role,
      label: slot.label,
      unitId: slot.unit.id,
      unitName: slot.unit.name,
      unitKind: slot.unit.kind,
      byCategory: b.by,
      earned: sumEarned(b.by),
      required: sumMin(slot.min),
      remaining: remainingMajor(b.by),
      missingRequired: missingRequired(b),
      entryConditions: slot.version.entryConditions.map((e) => e.text),
    };
  });

  const additions: AdditionReport[] = bundle.additions.map((a) => {
    const base = { label: a.label, unitId: a.unit.id, unitName: a.unit.name };
    if (a.type === 'minor') {
      const b = minorBucket!;
      const remaining = remainingMajor(b.by);
      return { ...base, type: 'minor', earned: sumEarned(b.by), required: sumMin(a.min), remaining, remainingCourses: Math.ceil(remaining / TYPICAL_COURSE_CREDITS), missingRequired: missingRequired(b), byCategory: b.by };
    }
    // 마이크로디그리(유형 1): 전공 이수 학점 안에서 인정되므로 다른 영역과 겹쳐 센다.
    const earned = a.version.courses.filter((c) => hasPassed(cur, passed, c.code)).reduce((s, c) => s + (cur.catalog.get(c.code)?.credits ?? 0), 0);
    const remaining = Math.max(0, a.credits - earned);
    return { ...base, type: 'md', earned, required: a.credits, remaining, remainingCourses: Math.ceil(remaining / TYPICAL_COURSE_CREDITS), missingRequired: [] };
  });

  const majorRemaining = slots.reduce((s, x) => s + x.remaining, 0) + additions.filter((a) => a.type === 'minor').reduce((s, a) => s + a.remaining, 0);
  // 교양 총학점이 채워져도 세부 요건(필수 묶음, 분야)이 남으면 그만큼은 더 들어야 한다.
  const liberalGap = Math.max(0, liberal.required - liberal.earned, liberalDetail?.gapCredits ?? 0);
  const freeGap = Math.max(0, free.required - free.earned);
  // 총 학점이 모자란 만큼과 영역별로 모자란 만큼 가운데 큰 쪽이 실제로 더 들어야 할 학점이다.
  const remainingCredits = Math.max(common.totalCredits - totalEarned, majorRemaining + liberalGap + freeGap);
  const totalGap = Math.max(0, common.totalCredits - totalEarned);
  const areasGap = majorRemaining + liberalGap + freeGap;
  const trace: ReportTrace = {
    entries,
    skipped,
    remaining: {
      totalRequired: common.totalCredits,
      totalEarned,
      totalGap,
      major: [...slots.map((x, index) => ({ index: index as number | 'minor', remaining: x.remaining })), ...additions.filter((a) => a.type === 'minor').map((a) => ({ index: 'minor' as const, remaining: a.remaining }))],
      majorGap: majorRemaining,
      liberalGap,
      liberalDetailGap: Math.max(0, liberalGap - Math.max(0, liberal.required - liberal.earned)),
      freeGap,
      areasGap,
      decidedBy: totalGap >= areasGap ? 'total' : 'areas',
      credits: remainingCredits,
    },
    slots: slots.map((x, index) => {
      const by = x.byCategory;
      const over = Math.max(0, by['전공기초'].earned - by['전공기초'].required) + Math.max(0, by['전공필수'].earned - by['전공필수'].required);
      return {
        index,
        byCategory: CATEGORIES.map((c) => ({ category: c, earned: by[c].earned, required: by[c].required, gap: Math.max(0, by[c].required - by[c].earned) })),
        overflowToElective: Math.min(over, Math.max(0, by['전공선택'].required - by['전공선택'].earned)),
        remaining: x.remaining,
      };
    }),
  };

  const gpaValue = gpaCredits > 0 ? Math.round((gpaSum / gpaCredits) * 100) / 100 : null;
  // 비교과 졸업 인정 누계(AE-1, 비교과 포인트 hansung/6220 · FAQ 6148): 지난 학기에서 넘어온 이월은 이번 학기(completedTerms + 1번째) 포인트로
  // 들어가 그 학기 한도를 먼저 채운다. 그래서 이월은 넘어온 순간 졸업 인정에 든다(extracurricularPoints + 이번 학기에 들어간 이월).
  // 모든 화면(홈·졸업요건·비교과·졸업 내비·상담 카드·내보내기)이 이 값 하나를 쓴다.
  const exRules = common.extracurricular;
  const carriedIn = Math.min(student.carryOverPoints, exRules.carryOverCap);
  const nowTerm = student.completedTerms + 1;
  const nowCap = exRules.finalTermFrom !== undefined && exRules.finalTermCap !== undefined && nowTerm >= exRules.finalTermFrom ? exRules.finalTermCap : exRules.perTermCap;
  const carriedCounted = Math.min(carriedIn, nowCap);
  const exEarned = student.extracurricularPoints + carriedCounted;
  const exRemaining = Math.max(0, common.extracurricular.target - exEarned);

  return {
    admissionYear: bundle.admissionYear,
    versionNotes: bundle.versionNotes,
    programId: program.id,
    programName: program.name,
    total: { earned: totalEarned, required: common.totalCredits },
    slots,
    additions,
    liberal,
    liberalDetail,
    free,
    gpaExact: gpaCredits > 0 ? gpaSum / gpaCredits : null,
    gpaCredits,
    gpa: { value: gpaValue, min: common.minGpa, ok: gpaValue === null ? null : gpaValue >= common.minGpa },
    extracurricular: {
      earned: exEarned,
      target: common.extracurricular.target,
      remaining: exRemaining,
      minTermsNeeded: termsForPoints(common.extracurricular, exRemaining, student.completedTerms, carriedCounted),
      perTermCap: common.extracurricular.perTermCap,
      carryOverCap: common.extracurricular.carryOverCap,
      finalTermFrom: common.extracurricular.finalTermFrom,
      finalTermCap: common.extracurricular.finalTermCap,
      graduatingDeadline: common.extracurricular.graduatingDeadline,
      carriedIn,
      carriedCounted,
    },
    remaining: { credits: remainingCredits, majorCredits: majorRemaining },
    bySource,
    manualChecks: [...common.manualChecks, ...slots.flatMap((s) => s.entryConditions)],
    issues,
    trace,
  };
}

/** 한 학기의 평점(재수강 상한 적용, P·NP 제외). credits는 평점에 넣은 학점 */
export interface TermGpa {
  term: string;
  credits: number;
  /** 반올림 전 값. 화면은 features/gpa.ts로 보여 준다 */
  exact: number;
}

/**
 * 학기별 평점. 그 학기에 받은 성적(같은 과목을 뒤 학기에 다시 들었어도 그 학기 성적 그대로)으로 센다.
 * 재수강 기록(retake 표시나 같은 과목의 뒤 기록)은 평점 상한(common.json retake.maxGrade)을 적용한다.
 */
export function termGpas(cur: Curriculum, bundle: Pick<Bundle, 'common'>, student: Pick<Student, 'records'> & Partial<Pick<Student, 'customRecords'>>): TermGpa[] {
  const cap = bundle.common.retake?.maxGrade;
  const seen = new Set<string>();
  const by = new Map<string, { sum: number; credits: number }>();
  for (const r of [...student.records].sort((a, b) => a.term.localeCompare(b.term))) {
    const course = cur.catalog.get(r.code);
    if (!course) continue;
    const key = courseKey(cur, r.code);
    const again = seen.has(key) || r.retake === true;
    seen.add(key);
    const raw = GRADE_POINT[r.grade];
    if (raw === null) continue;
    const gp = again ? retakePoint(raw, cap) : raw;
    const t = by.get(r.term) ?? { sum: 0, credits: 0 };
    t.sum += gp * course.credits;
    t.credits += course.credits;
    by.set(r.term, t);
  }
  // 직접 입력 과목(학점교류 등 등급 과목). P/F 제도(K-MOOC·내가그린학기)는 넣지 않는다
  for (const c of student.customRecords ?? []) {
    const raw = GRADE_POINT[c.grade];
    if (raw === null || c.credits === 0 || !countsInGpa(c.source === 'regular' ? null : sourceRule(c.source))) continue;
    const t = by.get(c.term) ?? { sum: 0, credits: 0 };
    t.sum += raw * c.credits;
    t.credits += c.credits;
    by.set(c.term, t);
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([term, v]) => ({ term, credits: v.credits, exact: v.sum / v.credits }));
}
