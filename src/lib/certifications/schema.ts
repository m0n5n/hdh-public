// 트랙 관련 자격증 데이터의 형식.
// 트랙과 자격증의 대응은 학교 트랙 소개 페이지에 적힌 것만 옮긴다(트랙마다 _source에 그 페이지 주소).
// 시험 일정은 시행기관이 공고한 것만 넣는다(회차마다 _source). 공고 전 학년도는 비워 둔다.
import { z } from 'zod';

const IdSchema = z.string().regex(/^[a-z0-9-]+$/, 'id는 영문 소문자, 숫자, -만 쓴다');
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 YYYY-MM-DD');
const UrlSchema = z.string().url();

/** 국가기술자격, 국가전문자격, 국가공인 민간자격, 민간자격, 국제자격 */
export const CERT_KINDS = ['national-technical', 'national-professional', 'national-accredited', 'private', 'international'] as const;
export const CertKindSchema = z.enum(CERT_KINDS);
export type CertKind = z.infer<typeof CertKindSchema>;

/** 시험 한 회차(원서 접수 기간과 시험일) */
export const ExamSessionSchema = z.object({
  year: z.number().int().min(2000),
  /** 시행기관이 쓰는 회차 이름(예: "정기 기사 1회 필기") */
  round: z.string().min(1),
  applyFrom: DateSchema,
  applyTo: DateSchema,
  examDate: DateSchema,
  /** 시험이 여러 날에 걸치면 마지막 날 */
  examTo: DateSchema.optional(),
  _source: UrlSchema,
});
export type ExamSession = z.infer<typeof ExamSessionSchema>;

/** 여러 자격증이 함께 쓰는 일정(예: 큐넷 정기 기사 시험은 종목마다 회차가 같다) */
export const ScheduleGroupSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  sessions: z.array(ExamSessionSchema).default([]),
  _source: UrlSchema,
});

export const CertificationSchema = z.object({
  id: IdSchema,
  /** 시행기관이 쓰는 정식 이름 */
  name: z.string().min(1),
  kind: CertKindSchema,
  issuer: z.string().min(1),
  /** 원서 접수(신청) 사이트 */
  applyUrl: UrlSchema,
  /** applyUrl이 원서접수(apply)·시험일정(schedule) 페이지인지, 찾지 못해 기관 첫 화면(home)인지 */
  applyUrlKind: z.enum(['apply', 'schedule', 'home']).default('apply'),
  /** 일정 페이지 보는 법. yearly-tab: 처음엔 접수 중인 시험만 보이고 "전체일정표" 탭에 연간 표가 있음, calendar: 자격별 구분 없는 월별 달력 */
  scheduleHint: z.enum(['yearly-tab', 'calendar']).optional(),
  /** 일정을 함께 쓰면 그 묶음 id. 자기 회차는 sessions에 */
  scheduleGroup: IdSchema.optional(),
  /** 묶음 회차 가운데 일부에만 시험이 있으면 그 회차 이름(비면 모든 회차) */
  scheduleRounds: z.array(z.string().min(1)).default([]),
  /** exam: 시험을 봐서 받는다, coursework: 시험 없이 과목 이수·교육과정으로 받는다 */
  route: z.enum(['exam', 'coursework']).default('exam'),
  sessions: z.array(ExamSessionSchema).default([]),
  _source: UrlSchema,
  /** verified: 원자료와 맞춰 봤다(화면에 보인다), needs-check: 아직 확인 필요(화면에 보이지 않는다). 확인되면 이 값만 바꾼다 */
  status: z.enum(['verified', 'needs-check']).default('verified'),
  /** needs-check인 이유(무엇을 어디서 확인해야 하는지) */
  _unverified: z.string().min(1).optional(),
  /** _source와 마지막으로 맞춰 본 날(YYYY-MM-DD). 비면 데이터 전체의 scheduleCheckedAt */
  checkedAt: DateSchema.optional(),
  /** 옛 이름·학교 페이지 표기 등 다른 이름(이름이 바뀐 자격). 다른 자격증의 이름·다른 이름과 겹치지 않는다 */
  aliases: z.array(z.string().min(1)).default([]),
  /** 검정 중단(폐지·시행 중단)을 시행기관 원문으로 확인했으면 그 출처와 확인한 날. 있으면 추천하지 않는다 */
  discontinued: z.object({ _source: UrlSchema, checkedAt: DateSchema }).optional(),
}).refine((c) => c.status !== 'needs-check' || !!c._unverified, { message: 'needs-check에는 확인할 내용(_unverified)을 적는다', path: ['_unverified'] });
export type Certification = z.infer<typeof CertificationSchema>;

/** 트랙·학과 하나와 그 소개 페이지에 적힌 자격증 */
export const UnitCertsSchema = z.object({
  name: z.string().min(1),
  college: z.string().min(1),
  kind: z.enum(['track', 'department']),
  /** 저장소 교육과정 데이터에 있는 단위면 그 id(없으면 아직 교육과정을 넣지 않은 단위) */
  unit: z.string().optional(),
  /** 소개 페이지에 적힌 표기 그대로 */
  listed: z.array(z.string().min(1)).default([]),
  /** listed를 자격증 id로 옮긴 것(묶음 표기는 여러 개로 나눈다) */
  certifications: z.array(IdSchema).default([]),
  /** listed 가운데 자격증 사전에 넣지 않은 것과 그 이유(예: 시험이 아닌 직업 이름) */
  unmatched: z.array(z.object({ text: z.string().min(1), reason: z.string().min(1) })).default([]),
  careers: z.array(z.string().min(1)).default([]),
  _source: UrlSchema,
});
export type UnitCerts = z.infer<typeof UnitCertsSchema>;

export const CertCatalogSchema = z.object({
  /** 트랙 소개 페이지와 마지막으로 맞춘 날 */
  checkedAt: DateSchema,
  /** 시험 일정을 마지막으로 맞춘 날 */
  scheduleCheckedAt: DateSchema,
  groups: z.array(ScheduleGroupSchema).default([]),
  certifications: z.array(CertificationSchema).min(1),
  units: z.array(UnitCertsSchema).min(1),
});
