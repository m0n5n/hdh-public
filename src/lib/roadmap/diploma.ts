// 졸업장 미리보기: 지금 로드맵대로 졸업하면 받게 될 것(학위 칸, 졸업증명서 기재, 마이크로디그리 이수 인정, 졸업 요건 줄)을 한 장으로 모은다.
// 규칙은 src/data/rules/diploma.json(졸업 및 학위 6234, 학업이수가이드 PDF 27~28쪽(인쇄 25~26쪽), Micro Degree 6215).
// 학위 명칭은 공개 자료에 없어 만들지 않는다(name: null, 화면에 "학위 명칭은 학사운영팀 확인").
// 공식 문서가 아니다: 화면은 학교 로고·직인·문양·서명 모양을 쓰지 않고 모든 쪽에 "미리보기 · 공식 증명서 아님"을 찍는다.
import { z } from 'zod';
import diplomaJson from '../../data/rules/diploma.json';
import { inYears, type Curriculum } from '../curriculum/load';
import { YearsSchema, type Student } from '../curriculum/schema';
import { checkRoadmap, type RoadmapCheck } from './check';
import { criticalPath, type GraduationCalendar } from './critical-path';
import { checkOverseas, compareOverseas, layoutOverseas, newOverseasItem, overseasData, programOf, type OverseasData } from './overseas';
import { plannedPracticumCredits } from './practicum';
import type { Roadmap } from './schema';

const NoteSchema = z.object({ label: z.string(), credits: z.number().int(), basis: z.string() });
export const DiplomaRulesSchema = z.object({
  checkedAt: z.string(),
  degreeMonths: z.object({ months: z.array(z.number().int()).length(2), source: z.string() }),
  overtime: z.object({ fromTerm: z.number().int(), source: z.string() }),
  totals: z.array(z.object({ years: YearsSchema, credits: z.number().int(), points: z.number().int().nullable() })).min(1),
  totalsSource: z.string(),
  minGpa: z.number(),
  certificateNotes: z.object({ industry: NoteSchema, global: NoteSchema, both: z.boolean(), source: z.string() }),
  deepSpecial: z.object({ years: YearsSchema, majorCredits: z.number().int(), source: z.string() }),
  degrees: z.object({ convergence1: z.string(), doubleMajor: z.string(), minor: z.string(), name: z.string().nullable(), source: z.string() }),
  md: z.object({ type1: z.string(), type2: z.string(), issued: z.string().nullable(), source: z.string() }),
  talent: z.object({ certificate: z.string().nullable(), source: z.string() }),
});
export type DiplomaRules = z.infer<typeof DiplomaRulesSchema>;
let cached: DiplomaRules | null = null;
export const diplomaRules = (): DiplomaRules => (cached ??= DiplomaRulesSchema.parse(diplomaJson));

/** 학번별 졸업 학점과 비교과포인트 기준(15학번 이전 140학점·비교과 해당 없음, 16학번 이후 130학점·800포인트) */
export function requirementBasis(admissionYear: number, rules: DiplomaRules = diplomaRules()): { credits: number; points: number | null } {
  const hit = rules.totals.find((t) => inYears(t.years, admissionYear)) ?? rules.totals[rules.totals.length - 1];
  return { credits: hit.credits, points: hit.points };
}

export interface DegreeSlot {
  role: string;
  label: string;
  unitName: string;
  unitKind: string;
  /** degree: 학위를 받는 자리, no-degree: 부전공(학위 없음) */
  kind: 'degree' | 'no-degree';
  earned: number;
  required: number;
  /** 계획을 다 마치면 이 전공의 졸업요건을 채우는지 */
  met: boolean;
  /** 학위 명칭. 공개 자료에 없어 늘 null */
  name: null;
}

export interface AdditionLine {
  type: 'minor' | 'md';
  unitName: string;
  earned: number;
  required: number;
  met: boolean;
  /** 마이크로디그리 유형(유형1: 신청 없이 이수 인정, 유형2: 12월~1월 신청) */
  mdType: '유형1' | '유형2' | null;
}

export interface CertificateNote {
  label: string;
  need: number;
  credits: number;
  earned: boolean;
  /** 이미 딴 학점(학생이 적은 값)과 로드맵에 넣은 학점 */
  before: number;
  planned: number;
}

export type RequirementId = 'credits' | 'areas' | 'points' | 'gpa' | 'unit';
export interface RequirementLine {
  id: RequirementId;
  /** met 채움, unmet 못 채움, self-check 직접 확인(졸업종합시험 등), na 해당 없음(15학번 이전 비교과) */
  status: 'met' | 'unmet' | 'self-check' | 'na';
  earned: number | null;
  required: number | null;
  /** 못 채우면: complete 수료, short 졸업 불가(더 들어야 함) */
  ifUnmet: 'complete' | 'short';
}

export interface DiplomaPreview {
  combinationError: string | null;
  admissionYear: number;
  programId: string;
  programName: string;
  graduation: GraduationCalendar;
  degrees: DegreeSlot[];
  additions: AdditionLine[];
  industry: CertificateNote;
  global: CertificateNote;
  /** 16학번 이전 심화전공(산학협력/글로벌리더) 전공 90학점 */
  deepSpecial: { majorCredits: number } | null;
  requirements: RequirementLine[];
  /** graduate 졸업, complete 수료(비교과·학부 졸업요건만 남음), short 학점·영역 요건이 남음 */
  outcome: 'graduate' | 'complete' | 'short';
  manualChecks: string[];
  check: RoadmapCheck;
  rules: DiplomaRules;
}

export interface DiplomaInput {
  /** 이미 딴 현장실습 학점과 교환·방문학생 학점(학생이 적은 값. 이수 내역에는 구분이 없다) */
  industryCreditsEarned?: number;
  exchangeCreditsEarned?: number;
}

const note = (rule: { label: string; credits: number }, before: number, planned: number): CertificateNote => ({
  label: rule.label,
  need: rule.credits,
  credits: before + planned,
  earned: before + planned >= rule.credits,
  before,
  planned,
});

export function diplomaPreview(student: Student, roadmap: Roadmap, cur: Curriculum, input: DiplomaInput = {}, data: OverseasData = overseasData(), rules: DiplomaRules = diplomaRules()): DiplomaPreview {
  const check = checkRoadmap(student, roadmap, cur, data);
  const nav = criticalPath(student, roadmap, cur, { check });
  const report = check.projected?.report ?? null;
  const basis = requirementBasis(student.admissionYear, rules);
  const exchangePlanned = layoutOverseas(roadmap, student.completedTerms, data)
    .filter((p) => p.program?.plan?.caps.includes('exchange'))
    .reduce((a, p) => a + p.terms.reduce((b, t) => b + t.total, 0), 0);
  const practicum = plannedPracticumCredits(roadmap, student.completedTerms, data);
  const industry = note(rules.certificateNotes.industry, input.industryCreditsEarned ?? 0, practicum.total);
  const global = note(rules.certificateNotes.global, input.exchangeCreditsEarned ?? 0, exchangePlanned);

  const programId = report?.programId ?? roadmap.program;
  const degrees: DegreeSlot[] = (report?.slots ?? []).map((x) => ({
    role: x.role,
    label: x.label,
    unitName: x.unitName,
    unitKind: x.unitKind,
    kind: x.role === 'minor' ? 'no-degree' : 'degree',
    earned: x.earned,
    required: x.required,
    met: x.remaining === 0 && x.missingRequired.length === 0,
    name: null,
  }));
  const additions: AdditionLine[] = (report?.additions ?? []).map((a) => ({
    type: a.type,
    unitName: a.unitName,
    earned: a.earned,
    required: a.required,
    met: a.remaining === 0 && a.missingRequired.length === 0,
    mdType: a.type === 'md' ? (cur.units.get(a.unitId)?.md?.type ?? '유형1') : null,
  }));

  const requirements: RequirementLine[] = [];
  if (report) {
    const areasMet = degrees.every((d) => d.met) && additions.filter((a) => a.type === 'minor').every((a) => a.met) && report.liberal.earned >= report.liberal.required && (report.liberalDetail?.done ?? true) && report.free.earned >= report.free.required;
    requirements.push({ id: 'credits', status: report.total.earned >= basis.credits ? 'met' : 'unmet', earned: report.total.earned, required: basis.credits, ifUnmet: 'short' });
    requirements.push({ id: 'areas', status: areasMet ? 'met' : 'unmet', earned: null, required: null, ifUnmet: 'short' });
    requirements.push(
      basis.points === null
        ? { id: 'points', status: 'na', earned: null, required: null, ifUnmet: 'complete' }
        : { id: 'points', status: report.extracurricular.earned >= basis.points ? 'met' : 'unmet', earned: report.extracurricular.earned, required: basis.points, ifUnmet: 'complete' },
    );
    requirements.push({ id: 'gpa', status: report.gpa.value === null ? 'self-check' : report.gpa.value >= rules.minGpa ? 'met' : 'unmet', earned: report.gpa.value, required: rules.minGpa, ifUnmet: 'short' });
    requirements.push({ id: 'unit', status: 'self-check', earned: null, required: null, ifUnmet: 'complete' });
  }
  const unmet = requirements.filter((r) => r.status === 'unmet');
  const outcome: DiplomaPreview['outcome'] = !report || unmet.some((r) => r.ifUnmet === 'short') ? 'short' : unmet.length > 0 ? 'complete' : 'graduate';

  return {
    combinationError: check.combinationError,
    admissionYear: student.admissionYear,
    programId,
    programName: report?.programName ?? programId,
    graduation: nav.graduation,
    degrees,
    additions,
    industry,
    global,
    deepSpecial: programId === 'deep' && inYears(rules.deepSpecial.years, student.admissionYear) ? { majorCredits: rules.deepSpecial.majorCredits } : null,
    requirements,
    outcome,
    manualChecks: report?.manualChecks ?? [],
    check,
    rules,
  };
}

/** 비교용 사본: 교환·방문학생 한 학기(방문학생 한 학기)를 넣고, 그 학기에 넣었던 본교 과목은 다른 학기로 옮긴 로드맵. 넣을 학기가 없으면 null */
export function withExchangeTerm(student: Student, roadmap: Roadmap, cur: Curriculum, data: OverseasData = overseasData()): { roadmap: Roadmap; term: number } | null {
  const program = programOf(data, 'visiting');
  if (!program?.plan) return null;
  const fit = compareOverseas(student, cur, {}, data).find((f) => f.program.id === 'visiting');
  const last = Math.max(8, ...roadmap.terms.map((t) => t.term));
  const busy = new Set(layoutOverseas(roadmap, student.completedTerms, data).flatMap((p) => p.terms.map((t) => t.term)));
  let term = Math.max(student.completedTerms + 2, fit?.earliestTerm ?? 0);
  while (busy.has(term)) term++;
  // 다녀온 뒤 본교에서 한 학기는 더 다녀야 한다(termAfterReturn)
  if (term >= last) return null;
  const item = newOverseasItem(program, { variant: 'one', majorArea: 'primary' });
  const withItem: Roadmap = roadmap.terms.some((t) => t.term === term)
    ? { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t)) }
    : { ...roadmap, terms: [...roadmap.terms, { term, items: [item] }].sort((a, b) => a.term - b.term) };
  return { roadmap: checkOverseas(student, withItem, cur, {}, data).adjustedRoadmap, term };
}
