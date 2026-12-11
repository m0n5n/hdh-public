// 대학원 안내: 일반대학원 학과와 가까운 학부 단위, 단위별 교수 전공 분야(이름·연락처 없음), 학석사연계과정 자격 판정.
// 데이터는 src/data/grad(departments.json·faculty-fields.json은 scripts/grad-import.mts가 만들고, combined-degree.json은 학교 원문 값).
// 의존 방향: lib/grad → lib/roadmap → lib/engine → lib/curriculum → data. 지금 학기 순번·평점·졸업 내비 결과는 인자로 받는다.
// 문장은 만들지 않는다(features/grad/viewModel.ts).
import { z } from 'zod';
import combinedJson from '../../data/grad/combined-degree.json';
import departmentsJson from '../../data/grad/departments.json';
import facultyJson from '../../data/grad/faculty-fields.json';
import type { CourseRecord, CustomRecord } from '../curriculum/schema';
import type { Report } from '../engine/evaluate';
import type { CriticalPath } from '../roadmap/critical-path';
import { nextCustomId, type CustomItem } from '../roadmap/credit-sources';
import type { Roadmap } from '../roadmap/schema';

// ---------- 데이터 형식 ----------

export const GradDepartmentSchema = z.object({
  id: z.string().regex(/^gd-\d{2}$/),
  name: z.string().min(1),
  field: z.string().min(1),
  nearUnits: z.array(z.string()),
  nearUnmatched: z.array(z.string()),
  /** 가까운 학부 단위는 HDH 추정(대학원 교학팀 확인 필요) */
  _hdhGuess: z.literal(true),
});
export type GradDepartment = z.infer<typeof GradDepartmentSchema>;

export const GradDepartmentsSchema = z.object({
  collectedAt: z.string(),
  pages: z.object({ general: z.string().url(), special: z.string().url() }),
  departments: z.array(GradDepartmentSchema).min(1),
  specialSchools: z.array(z.object({ name: z.string().min(1) })),
});

export const FacultyFieldsSchema = z.object({
  label: z.string(),
  professors: z.number().int().min(1),
  ranks: z.array(z.object({ rank: z.string(), count: z.number().int().min(0) })),
  fields: z.array(z.string()),
  withLabSite: z.number().int().min(0),
  /** 교수소개 공식 페이지(단과대학 홈페이지) */
  facultyPage: z.string().url(),
});
export type FacultyFields = z.infer<typeof FacultyFieldsSchema>;
export const FacultyFileSchema = z.object({ collectedAt: z.string(), units: z.record(z.string(), FacultyFieldsSchema) });

export const CombinedTrackIdSchema = z.enum(['early', 'regular1', 'regular2']);

export const CombinedTrackSchema = z.object({
  id: CombinedTrackIdSchema,
  name: z.string(),
  mode: z.string(),
  /** 지원하는 학기 순번(이 학기를 이수 예정일 때) */
  applyTerm: z.number().int().min(1).max(8),
  applyText: z.string(),
  /** 학부 졸업요건을 채워야 하는 학기 순번 */
  finishWithin: z.number().int().min(1).max(8),
  applyGpa: z.number(),
  graduateGpa: z.number(),
  researchPlans: z.number().int().min(1),
  enrollText: z.string(),
  /** 조기졸업 요건도 함께 보는 트랙(조기트랙) */
  earlyGraduation: z.boolean(),
});
export type CombinedTrack = z.infer<typeof CombinedTrackSchema>;

export const CombinedRulesSchema = z.object({
  checkedAt: z.string(),
  url: z.string().url(),
  gradSchoolUrl: z.string().url(),
  summary: z.string(),
  tracks: z.array(CombinedTrackSchema).length(3),
  graduateCourses: z.object({ courses: z.number().int(), credits: z.number().int(), text: z.string() }),
  common: z.object({ relatedOnly: z.string(), excluded: z.array(z.enum(['transfer', 'international'])), excludedText: z.string(), apply: z.string(), contact: z.string() }),
  benefits: z.array(z.string()),
  earlyGraduation: z.object({ terms: z.number().int(), gpa: z.number(), noFail: z.boolean(), maxSeasonalTerms: z.number().int(), text: z.string(), noteText: z.string(), url: z.string().url() }),
});
export type CombinedRules = z.infer<typeof CombinedRulesSchema>;

export interface GradData {
  departments: GradDepartment[];
  specialSchools: string[];
  pages: { general: string; special: string };
  collectedAt: string;
  faculty: Map<string, FacultyFields>;
}

let cached: GradData | null = null;
export function gradData(): GradData {
  if (cached) return cached;
  const d = GradDepartmentsSchema.parse(departmentsJson);
  const f = FacultyFileSchema.parse(facultyJson);
  cached = { departments: d.departments, specialSchools: d.specialSchools.map((x) => x.name), pages: d.pages, collectedAt: d.collectedAt, faculty: new Map(Object.entries(f.units)) };
  return cached;
}

let rulesCached: CombinedRules | null = null;
export function combinedRules(): CombinedRules {
  return (rulesCached ??= CombinedRulesSchema.parse(combinedJson));
}

/** 계열 순서(원문 목록 순서) */
export function gradFields(data: GradData = gradData()): string[] {
  return [...new Set(data.departments.map((d) => d.field))];
}

/** 이 단위들 가운데 하나라도 가까운 학부 단위로 둔 일반대학원 학과(원문 순서) */
export function nearDepartments(unitIds: readonly (string | undefined | null)[], data: GradData = gradData()): GradDepartment[] {
  const ids = new Set(unitIds.filter((x): x is string => !!x));
  return data.departments.filter((d) => d.nearUnits.some((u) => ids.has(u)));
}

/** 가까운 대학원 학과가 있는 단위인지("대학원과 이어져요" 칩) */
export const linksToGrad = (unitId: string | undefined | null, data: GradData = gradData()): boolean => !!unitId && data.departments.some((d) => d.nearUnits.includes(unitId));

// ---------- 학석사연계과정 자격 판정 ----------

/** 학교 성적 화면처럼 소수 셋째 자리에서 버린 평점(features/gpa.ts truncateGpa와 같은 규칙). 비교도 이 값으로 한다 */
export const truncateGpa = (v: number): number => Math.floor(v * 100 + 1e-9) / 100;

export type FinishStatus = 'yes' | 'conditional' | 'no' | 'unknown';
export type FinishReason = 'required-late' | 'credits-over' | 'credits-seasonal' | 'credits-extended' | 'extracurricular' | 'terms-passed' | 'combination';
export interface FinishCheck {
  /** 이 학기 순번 안에 학부 졸업요건을 채울 수 있는지 */
  within: number;
  status: FinishStatus;
  reasons: FinishReason[];
  /** 남은 학점을 남은 학기에 나눈 평균(졸업 내비 load). 모르면 null */
  average: number | null;
}

/**
 * 졸업 내비 결과로 "within학기 안에 졸업요건 충족 가능" 여부를 본다. nav는 targetTerm = within으로 계산한 결과를 넘긴다.
 * - 꼭 들어야 하는 과목이 밀리면(delayTerms > 0) no
 * - 남은 학점 평균이 늘릴 수 있는 한도(21)를 넘으면: 남은 정규 학기마다 계절학기 한 번(계절학기 최대 학점)을 더해도 모자라면 no,
 *   계절학기로 채울 수 있으면 conditional(credits-seasonal). 기본 한도는 넘지만 늘린 한도 안이면 conditional(성적 우수·학점이월 조건)
 * - 비교과포인트를 남은 학기에 다 채울 수 없으면(학기 한도) no
 * - 이미 within학기를 넘게 다녔으면 no(졸업요건을 다 채웠으면 yes)
 */
export function finishWithin(nav: CriticalPath | null, report: Report, completedTerms: number, within: number): FinishCheck {
  const done = report.remaining.credits === 0 && report.extracurricular.remaining === 0 && report.slots.every((s) => s.missingRequired.length === 0);
  if (completedTerms >= within) return { within, status: done ? 'yes' : 'no', reasons: done ? [] : ['terms-passed'], average: null };
  if (!nav || nav.combinationError) return { within, status: 'unknown', reasons: ['combination'], average: null };
  const reasons: FinishReason[] = [];
  if (nav.delayTerms > 0) reasons.push('required-late');
  const load = nav.load;
  const seasonalFits = !!load && load.seasonalMax !== null && load.remaining <= (load.extendedCap + load.seasonalMax) * load.terms;
  if (load?.level === 'over' && !seasonalFits) reasons.push('credits-over');
  if (report.extracurricular.minTermsNeeded > within - completedTerms) reasons.push('extracurricular');
  const hard = reasons.length > 0;
  if (!hard && load?.level === 'over') reasons.push('credits-seasonal');
  if (!hard && load?.level === 'extended') reasons.push('credits-extended');
  return { within, status: hard ? 'no' : reasons.length > 0 ? 'conditional' : 'yes', reasons, average: nav.load?.average ?? null };
}

export interface EligibilityInput {
  /** 지금 다니는(휴학 중이면 다음에 다닐) 학기 순번 = 마친 학기 + 1 */
  currentTerm: number;
  /** 반올림 전 평점(Report.gpaExact). 성적이 없으면 null */
  gpaExact: number | null;
  /** 학부 편입생 */
  transfer: boolean;
  /** 외국인 유학생 */
  international: boolean;
  /** 졸업 내비로 본 7학기·8학기 안 졸업 가능 여부(finishWithin) */
  finish: { 7: FinishCheck; 8: FinishCheck };
  /** 성적 기록에 F·NP가 있는지(재수강해서 지운 것 포함). 조기졸업 요건 */
  hasFailOrNp: boolean;
}

export type ApplyStatus = 'before' | 'now' | 'past';
export type CheckStatus = 'ok' | 'short' | 'unknown';
export type Overall = 'blocked' | 'missed' | 'short' | 'check' | 'now' | 'on-track';

export interface TrackEligibility {
  track: CombinedTrack;
  apply: { term: number; status: ApplyStatus; /** 지원 학기까지 남은 학기 수(지금이면 0, 지났으면 음수) */ termsUntil: number };
  gpa: { status: CheckStatus; now: number | null; min: number; gap: number | null };
  finish: FinishCheck;
  /** 조기트랙만: 조기졸업 요건(7학기, 평점 4.0, F 없음). 계절학기 3학기 이내는 기록에서 셀 수 없어 확인 항목 */
  earlyGraduation: { terms: FinishStatus; gpa: CheckStatus; gpaMin: number; noFail: CheckStatus; seasonalCheck: number } | null;
  /** 편입생·외국인 유학생이라 지원할 수 없음 */
  blocked: ('transfer' | 'international')[];
  /**
   * blocked 지원 불가 / missed 지원 시점이 지남 / short 평점이나 졸업 시기 조건이 모자람 / check 확인할 값이 있음(평점 없음, 학점 한도 조건 등) /
   * now 이번 학기가 지원 시점이고 조건을 채움 / on-track 지원 시점 전이고 지금 기준으로 조건을 채움
   */
  overall: Overall;
}

const gpaCheck = (exact: number | null, min: number): { status: CheckStatus; now: number | null; gap: number | null } => {
  if (exact === null) return { status: 'unknown', now: null, gap: null };
  const now = truncateGpa(exact);
  return { status: now >= min ? 'ok' : 'short', now, gap: now >= min ? 0 : Math.round((min - now) * 100) / 100 };
};

/** 세 트랙(조기·정규1·정규2)마다 지원 시점, 평점 조건, 학부 졸업 시기 조건을 판정한다. 같은 입력이면 늘 같은 결과 */
export function combinedEligibility(input: EligibilityInput, rules: CombinedRules = combinedRules()): TrackEligibility[] {
  const blocked = rules.common.excluded.filter((x) => (x === 'transfer' ? input.transfer : input.international));
  return rules.tracks.map((track) => {
    const termsUntil = track.applyTerm - input.currentTerm;
    const apply = { term: track.applyTerm, status: (termsUntil > 0 ? 'before' : termsUntil === 0 ? 'now' : 'past') as ApplyStatus, termsUntil };
    const g = gpaCheck(input.gpaExact, track.applyGpa);
    const finish = input.finish[track.finishWithin as 7 | 8] ?? { within: track.finishWithin, status: 'unknown', reasons: [], average: null };
    const eg = rules.earlyGraduation;
    const earlyGraduation = track.earlyGraduation
      ? { terms: input.finish[7].status, gpa: gpaCheck(input.gpaExact, eg.gpa).status, gpaMin: eg.gpa, noFail: (input.hasFailOrNp ? 'short' : 'ok') as CheckStatus, seasonalCheck: eg.maxSeasonalTerms }
      : null;
    let overall: Overall;
    if (blocked.length > 0) overall = 'blocked';
    else if (apply.status === 'past') overall = 'missed';
    else if (g.status === 'short' || finish.status === 'no') overall = 'short';
    else if (g.status === 'unknown' || finish.status === 'unknown' || finish.status === 'conditional') overall = 'check';
    else overall = apply.status === 'now' ? 'now' : 'on-track';
    return { track, apply, gpa: { ...g, min: track.applyGpa }, finish, earlyGraduation, blocked, overall };
  });
}

/** 성적 기록에 F·NP가 있는지(재수강 전 기록 포함) */
export const hasFailOrNp = (records: readonly Pick<CourseRecord, 'grade'>[], customs: readonly Pick<CustomRecord, 'grade'>[] = []): boolean =>
  [...records, ...customs].some((r) => r.grade === 'F' || r.grade === 'NP');

// ---------- 로드맵의 대학원 과목 칸 ----------

export interface GraduateCourses {
  items: { term: number; name: string; credits: number }[];
  count: number;
  credits: number;
  target: { courses: number; credits: number };
  /** 2과목 6학점 이상을 채웠는지(계획 포함) */
  done: boolean;
}

/** 로드맵에 넣은 대학원 과목(직접 입력 과목, graduate: true). 접은 항목은 빼고 계획한 것까지 센다 */
export function graduateCoursesOf(roadmap: Pick<Roadmap, 'terms'>, rules: CombinedRules = combinedRules()): GraduateCourses {
  const items = roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'custom' && i.graduate && i.status !== 'dropped' ? [{ term: t.term, name: i.name, credits: i.credits }] : [])));
  const credits = items.reduce((a, x) => a + x.credits, 0);
  const target = { courses: rules.graduateCourses.courses, credits: rules.graduateCourses.credits };
  return { items, count: items.length, credits, target, done: items.length >= target.courses && credits >= target.credits };
}

/** 대학원 과목 칸(직접 입력 과목). 학부 학점에는 넣지 않는다(check.ts가 graduate 항목을 건너뛴다) */
export function newGraduateItem(roadmap: Pick<Roadmap, 'terms'>, term: number, input: { name: string; credits: number }): CustomItem {
  return {
    kind: 'custom',
    id: nextCustomId(roadmap, 'graduate', term),
    name: input.name,
    credits: input.credits,
    source: 'regular',
    recognition: 'free',
    majorApproved: false,
    slot: 'primary',
    graduate: true,
    status: 'planned',
  };
}
