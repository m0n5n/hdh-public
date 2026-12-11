// 학교 API 응답의 형식(zod). docs/api/school-data-api.yaml과 같은 모양이다.
// 학교 응답은 이 스키마를 통과해야만 map.ts로 바뀌어 계산(lib/engine)에 들어간다. 통과하지 못하면 화면은 "불러오지 못했어요"로 멈춘다.
// 트랙·학과·이수 과정은 학교가 쓰는 이름(또는 코드)으로 받고, 우리 단위 id로 바꾸는 일은 map.ts가 한다.
import { z } from 'zod';
import { GradeSchema } from '../curriculum/schema';

const Term = z.string().regex(/^\d{4}-(1|2)$/);
/** 계절학기까지 받는 학기 표기(성적표) */
const RecordTerm = z.string().regex(/^\d{4}-(1|2|summer|winter)$/);

/** 학교가 주는 교육과정 단위 표기. name은 학교 홈페이지 교육과정소개의 트랙·학과 이름, code는 학교 내부 코드(있으면) */
export const SchoolUnitRefSchema = z.object({ name: z.string().min(1), code: z.string().optional() });
export type SchoolUnitRef = z.infer<typeof SchoolUnitRefSchema>;

/** GET /me */
export const SchoolMeSchema = z.object({
  userId: z.string().min(1).max(128),
  /** 학번 해시(선택). 학번 자체는 받지 않는다 */
  studentNoHash: z.string().max(128).optional(),
  displayName: z.string().max(40).optional(),
  admissionYear: z.number().int().min(2000).max(2100),
  affiliation: z.string().min(1),
  college: z.string().nullable().default(null),
  /** 이수 과정(학교 표기: "융합전공 I", "융합전공 II", "심화전공" 또는 우리 id) */
  program: z.string().min(1),
  units: z.object({ primary: SchoolUnitRefSchema, secondary: SchoolUnitRefSchema.optional(), minor: SchoolUnitRefSchema.optional() }),
  additions: z.array(z.object({ type: z.enum(['minor', 'md']), unit: SchoolUnitRefSchema })).default([]),
  gradeYear: z.number().int().min(1).max(6),
  status: z.enum(['enrolled', 'on-leave', 'completed', 'graduated', 'withdrawn']),
  completedTerms: z.number().int().min(0).max(12),
  entrySemester: z.union([z.literal(1), z.literal(2)]).default(1),
  upcomingTerm: Term.optional(),
  pastLeaves: z.array(z.object({ from: Term, terms: z.number().int().min(1).max(12), kind: z.enum(['general', 'military', 'startup', 'maternity']) })).default([]),
});
export type SchoolMe = z.infer<typeof SchoolMeSchema>;

/** 트랙 인정(성적표의 "인정 트랙" 칸). first/second는 제1·제2트랙(학과 소속은 학과 전공·제2전공) */
export const SchoolRecognitionSchema = z.enum(['first', 'second', 'minor', 'liberal', 'general']);

/** GET /me/records 한 줄 */
export const SchoolRecordSchema = z.object({
  term: RecordTerm,
  code: z.string().regex(/^[A-Z0-9]{5,10}$/),
  credits: z.number().min(0).max(18),
  grade: GradeSchema,
  /** 이수구분 원문(전공기초·전공필수·전공선택·교양필수·교양선택·일반선택 …) */
  category: z.string().min(1),
  retake: z.boolean().default(false),
  recognition: SchoolRecognitionSchema.optional(),
});
export type SchoolRecord = z.infer<typeof SchoolRecordSchema>;
export const SchoolRecordsSchema = z.object({ records: z.array(SchoolRecordSchema) });

/** GET /me/enrollments?term= */
export const SchoolEnrollmentsSchema = z.object({
  term: Term,
  courses: z.array(z.object({ code: z.string().regex(/^[A-Z0-9]{5,10}$/), recognition: SchoolRecognitionSchema.optional() })),
});
export type SchoolEnrollments = z.infer<typeof SchoolEnrollmentsSchema>;

/** GET /me/extracurricular */
export const SchoolExtracurricularSchema = z.object({
  totalPoints: z.number().int().min(0),
  carryOverPoints: z.number().int().min(0).default(0),
  byTerm: z.array(z.object({ term: Term, points: z.number().int().min(0) })).default([]),
  competencyPoints: z.record(z.string(), z.number().int().min(0)).optional(),
  completedPrograms: z.array(z.object({ id: z.string(), term: Term.optional() })).default([]),
});
export type SchoolExtracurricular = z.infer<typeof SchoolExtracurricularSchema>;

/** GET /curriculum/{admissionYear}/units */
export const SchoolCurriculumUnitsSchema = z.object({
  admissionYear: z.number().int(),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  units: z.array(
    z.object({
      unit: SchoolUnitRefSchema,
      kind: z.enum(['track', 'department', 'minor', 'md']),
      courses: z.array(z.object({ code: z.string(), name: z.string(), credits: z.number(), category: z.string(), offered: z.array(z.union([z.literal(1), z.literal(2)])).optional() })),
    }),
  ),
});
export type SchoolCurriculumUnits = z.infer<typeof SchoolCurriculumUnitsSchema>;

/** GET /timetable/{term} */
export const SchoolTimetableSchema = z.object({
  term: z.string().regex(/^\d{4}-(1|2|summer|winter)$/),
  courses: z.array(z.object({ code: z.string(), name: z.string(), credits: z.number(), sections: z.number().int().min(1).default(1) })),
});
export type SchoolTimetable = z.infer<typeof SchoolTimetableSchema>;

/** 검사 결과: 통과하면 값, 아니면 어느 칸이 틀렸는지(학생 값은 담지 않는다) */
export type Checked<T> = { ok: true; value: T } | { ok: false; paths: string[] };

export function check<S extends z.ZodType>(schema: S, value: unknown): Checked<z.infer<S>> {
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, value: r.data };
  return { ok: false, paths: r.error.issues.map((i) => i.path.join('.') || '(root)') };
}
