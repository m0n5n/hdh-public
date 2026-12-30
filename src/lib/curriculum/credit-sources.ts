// 정규 수강신청 말고 학점을 받는 제도(K-MOOC, 외부사이버, 타대학 학점교류, 상상더학기, 내가그린학기)의 규칙 형식과 읽기.
// 규칙은 src/data/rules/credit-sources.json(학교 학사안내 원문과 학업이수가이드에 적힌 값만). 계산은 lib/engine/credit-sources.ts가 한다.
import { z } from 'zod';
import creditSourcesJson from '../../data/rules/credit-sources.json';
import imagineJson from '../../data/rules/imagine-summer-offerings.json';

/** 학점 출처. regular는 본교 정규 수강신청(기본값) */
export const CREDIT_SOURCES = ['regular', 'kmooc', 'cyber', 'exchange', 'imagine-summer', 'my-semester'] as const;
export const CreditSourceIdSchema = z.enum(CREDIT_SOURCES);
export type CreditSourceId = z.infer<typeof CreditSourceIdSchema>;
/** 정규가 아닌 출처(규칙 파일에 있는 것) */
export type OtherSourceId = Exclude<CreditSourceId, 'regular'>;

/**
 * 인정 구분. liberal 교양(K-MOOC는 자율교양), free 일반선택, major-request 전공 인정 요청(학과 승인 전에는 일반선택으로 센다),
 * as-course 과목의 이수구분 그대로(상상더학기)
 */
export const RecognitionSchema = z.enum(['liberal', 'free', 'major-request', 'as-course']);
export type Recognition = z.infer<typeof RecognitionSchema>;

const ConflictSchema = z.object({
  topic: z.string(),
  values: z.array(z.object({ text: z.string(), where: z.string() })).min(2),
  used: z.string(),
});

const MySemesterProgramSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** overseas: 해외 프로그램(lib/roadmap/overseas.ts)으로 넣는다, practicum: 현장실습(lib/roadmap/practicum.ts)으로 넣는다. 없으면 직접 입력 과목 */
  link: z.enum(['overseas', 'practicum']).optional(),
  overseasProgram: z.string().optional(),
  practicum: z.string().optional(),
  /** 고를 수 있는 인정 학점(원문 값) */
  credits: z.array(z.number().int().min(1)).optional(),
  creditsBasis: z.string().optional(),
  recognition: z.array(RecognitionSchema).optional(),
  /** 수강신청 학점 한도 안에서 인정하는지. null은 원문에 없음(한도 안으로 세고 담당 부서 확인을 보인다) */
  insideTermCap: z.boolean().nullable().optional(),
  /** 재학 중 최대 인정 학점 */
  total: z.number().int().optional(),
  /** 이만큼 학기를 마쳐야 참가할 수 있다 */
  minCompletedTerms: z.number().int().optional(),
  note: z.string().optional(),
});
export type MySemesterProgram = z.infer<typeof MySemesterProgramSchema>;
const MySemesterTrackSchema = z.object({
  id: z.enum(['global', 'industry', 'startup', 'career']),
  name: z.string(),
  office: z.string(),
  perTerm: z.object({ min: z.number().int(), max: z.number().int() }),
  total: z.number().int(),
  programs: z.array(MySemesterProgramSchema).min(1),
});
export type MySemesterTrack = z.infer<typeof MySemesterTrackSchema>;
export type MySemesterTrackId = MySemesterTrack['id'];

export const CreditSourceRuleSchema = z.object({
  id: CreditSourceIdSchema.exclude(['regular']),
  name: z.string(),
  url: z.string().url(),
  /** 원문 Q&A(질문으로 찾기)에서 이 제도 문단을 찾는 검색어 */
  qaQuery: z.string(),
  recognition: z.array(RecognitionSchema).min(1),
  recognitionLabel: z.string(),
  /** pf: P/F, graded: 등급 */
  grading: z.enum(['pf', 'graded']),
  /** 평점에 넣는지 */
  gpa: z.boolean(),
  /** false면 원문에 직접 적혀 있지 않은 값(화면에 "학교 확인 필요") */
  gpaVerified: z.boolean().default(true),
  /** 수강신청 학점(학기 한도)에 들어가는지 */
  insideTermCap: z.boolean(),
  insideTermCapVerified: z.boolean().default(true),
  limits: z
    .object({
      perCourse: z.number().int().optional(),
      perTerm: z.number().int().optional(),
      perSeason: z.number().int().optional(),
      perSummer: z.number().int().optional(),
      withSecondTerm: z.number().int().optional(),
      annual: z.number().int().optional(),
      total: z.number().int().optional(),
      totalWithInHouse: z.number().int().optional(),
      graduatingTerm: z.number().int().optional(),
    })
    .default({}),
  earlyEmployed: z.object({ perCourse: z.number().int(), perTerm: z.number().int(), total: z.number().int() }).optional(),
  hours: z.array(z.object({ credits: z.number().int(), videoMinutes: z.number().int(), studyHours: z.number().int() })).optional(),
  /** 확인한 서류 마감일(K-MOOC). 원문의 "말"과 다르고 학기마다 공지로 정해진다 */
  deadlines: z.array(z.object({ year: z.number().int(), semester: z.union([z.literal(1), z.literal(2)]), due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), basis: z.string() })).optional(),
  codePrefixes: z.array(z.string()).optional(),
  providers: z.array(z.object({ prefix: z.string(), name: z.string() })).optional(),
  exchangeEligibility: z.object({ fromTerm: z.number().int(), toTerm: z.number().int(), minGpa: z.number(), consultFromTerm: z.number().int() }).optional(),
  partners: z.array(z.string()).optional(),
  tracks: z.array(MySemesterTrackSchema).optional(),
  courseTypes: z.array(z.string()).optional(),
  eligibility: z.array(z.string()),
  timing: z.array(z.string()),
  steps: z.array(z.string()),
  office: z.string(),
  conflicts: z.array(ConflictSchema).default([]),
  notes: z.array(z.string()).default([]),
});
export type CreditSourceRule = z.infer<typeof CreditSourceRuleSchema>;

export const CreditSourcesSchema = z.object({
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  termCap: z.object({ base: z.number().int(), extended: z.number().int(), seasonal: z.number().int(), source: z.string() }),
  sources: z.array(CreditSourceRuleSchema).length(5),
});
export type CreditSources = z.infer<typeof CreditSourcesSchema>;

let cached: CreditSources | null = null;
export const creditSources = (): CreditSources => (cached ??= CreditSourcesSchema.parse(creditSourcesJson));

export function sourceRule(id: OtherSourceId, data: CreditSources = creditSources()): CreditSourceRule {
  const hit = data.sources.find((s) => s.id === id);
  if (!hit) throw new Error(`학점 출처 규칙이 없다: ${id}`);
  return hit;
}

/** 과목코드로 본 학점 출처(외부사이버 U121·U122). 그 밖은 정규 */
export function sourceOfCode(code: string, data: CreditSources = creditSources()): CreditSourceId {
  const prefixes = sourceRule('cyber', data).codePrefixes ?? [];
  return prefixes.some((p) => code.startsWith(p)) ? 'cyber' : 'regular';
}

/** 내가그린학기 과정과 프로그램 */
export function mySemesterProgram(track: MySemesterTrackId, program: string, data: CreditSources = creditSources()): { track: MySemesterTrack; program: MySemesterProgram } | null {
  const t = sourceRule('my-semester', data).tracks?.find((x) => x.id === track);
  const p = t?.programs.find((x) => x.id === program);
  return t && p ? { track: t, program: p } : null;
}

/** 시간표에서 이름에 "(상상더학기)"가 붙어 열린 과목(scripts/credit-sources-import.mts). 과목코드 → 열린 학기 */
export const ImagineOfferingsSchema = z.object({ source: z.string(), items: z.array(z.object({ code: z.string(), name: z.string(), terms: z.array(z.string()).min(1) })) });
let imagineCached: Map<string, string[]> | null = null;
export function imagineOfferings(): Map<string, string[]> {
  return (imagineCached ??= new Map(ImagineOfferingsSchema.parse(imagineJson).items.map((x) => [x.code, x.terms])));
}
