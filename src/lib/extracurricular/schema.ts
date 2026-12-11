// 비교과 프로그램 목록의 형식.
// 프로그램은 학기마다 새로 열리고 포인트도 프로그램마다 정해진다(스마트자기관리시스템 공지).
// 그래서 교육과정 데이터(src/data/curriculum)와 따로 src/data/extracurricular/programs.json에 둔다.
// programs와 recruiting은 scripts/extracurricular/import-annual.mts가 학교 CSV로 만든다(손으로 고치지 않는다).
import { z } from 'zod';

/** 학교가 정한 비교과 포인트 유형 7가지(https://www.hansung.ac.kr/css/2639/subview.do) */
export const PROGRAM_TYPES = ['봉사', '공모전ㆍ대회', '특강ㆍ워크숍', '소모임ㆍ멘토링', '어학ㆍ자격', '상담ㆍ검사', '현장체험활동'] as const;
export const ProgramTypeSchema = z.enum(PROGRAM_TYPES);

const IdSchema = z.string().regex(/^[a-z0-9-]+$/, 'id는 영문 소문자, 숫자, -만 쓴다');
const GradeLevel = z.number().int().min(1).max(4);
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 YYYY-MM-DD');

/** 핵심역량(학교가 정한 6가지). id는 학생 데이터의 competencyPoints 키로 쓴다 */
export const CompetencySchema = z.object({ id: IdSchema, name: z.string().min(1) });
export type Competency = z.infer<typeof CompetencySchema>;

/** 날짜 범위(스마트자기관리시스템의 신청·운영 기간). 하루짜리면 from = to */
export const PeriodSchema = z.object({ from: DateSchema, to: DateSchema });
export type Period = z.infer<typeof PeriodSchema>;

/**
 * 학교 자료에 없어 HDH가 정한 값. 화면에 "확인 필요"로 보인다.
 * competencies: 역량을 이름·영역으로 추정, offered: 학기가 미정·상시, grades: 기타 칸(신입생·고학년)으로 학년을 정함,
 * units: 학부·학과 이름으로 단위를 이음, type: 트랙 홈페이지 프로그램의 유형을 내용으로 정함, copied: 출처 페이지가 다른 트랙 페이지를 복사한 것으로 보임
 */
export const UNVERIFIED_FIELDS = ['competencies', 'offered', 'grades', 'units', 'type', 'copied'] as const;

export const ExProgramSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  type: ProgramTypeSchema,
  /** 이 프로그램으로 쌓이는 핵심역량(competencies의 id) */
  competencies: z.array(z.string()).min(1),
  /** 역량을 올해 같은 이름 운영분이 아닌 데서 가져왔으면 그 출처(예: "2025학년도 운영분 기준") */
  competenciesNote: z.string().min(1).optional(),
  /** 이수하면 받는 비교과포인트. 범위로 공지된 프로그램은 최솟값(범위는 pointsNote). 0이면 포인트 없음(장학금 등) */
  points: z.number().int().min(0).max(200),
  /** 포인트가 범위면 그 표기(예: "10~50") */
  pointsNote: z.string().min(1).optional(),
  /** 보통 열리는 학기. 하계방학은 1학기, 동계방학은 2학기에 든다 */
  offered: z.array(z.union([z.literal(1), z.literal(2)])).min(1),
  /** 트랙 키워드, 희망 직무와 맞춰 보는 낱말 */
  keywords: z.array(z.string().min(1)).default([]),
  /** 특정 트랙·학과·부전공·마이크로디그리와 이어지는 프로그램이면 그 단위 id */
  units: z.array(z.string()).default([]),
  /** 참여할 수 있는 학년 */
  grades: z.object({ from: GradeLevel, to: GradeLevel }).default({ from: 1, to: 4 }),
  /** 같은 프로그램을 다른 학기에 다시 해도 포인트를 받는지 */
  repeatable: z.boolean().default(false),
  /** 외국인 유학생 대상(맞춤 추천과 자동 계획에서 뺀다) */
  international: z.boolean().default(false),
  /** 운영부서 */
  department: z.string().min(1).optional(),
  /** 학교 분류 영역(학습역량강화, 전공역량강화 등) */
  area: z.string().min(1).optional(),
  /** 학교 목록의 기타 칸(대상 등) 그대로 */
  note: z.string().min(1).optional(),
  /** 아래 네 칸은 스마트자기관리시스템 모집 목록에서 붙인다(asOf 기준) */
  applyPeriod: PeriodSchema.optional(),
  runPeriod: PeriodSchema.optional(),
  /** 한성인재인증 프로그램 */
  certified: z.boolean().optional(),
  url: z.string().url().optional(),
  /** 신청·운영 기간을 확인한 날 */
  asOf: DateSchema.optional(),
  /** 연간 목록에 없는 프로그램(트랙 홈페이지 상시 프로그램)의 출처 페이지 */
  source: z.string().url().optional(),
  _unverified: z.array(z.enum(UNVERIFIED_FIELDS)).optional(),
});
export type ExProgram = z.infer<typeof ExProgramSchema>;

/** 스마트자기관리시스템에 모집 중으로 올라온 프로그램 하나(그날 목록 그대로) */
export const RecruitingSchema = z.object({
  /** 스마트자기관리시스템 프로그램 번호 */
  no: z.string().regex(/^\d+$/),
  name: z.string().min(1),
  department: z.string().min(1),
  points: z.number().int().min(0).max(200),
  /** 개인, 팀 */
  applyUnit: z.string().min(1),
  applyPeriod: PeriodSchema,
  runPeriod: PeriodSchema,
  competencies: z.array(z.string()).min(1),
  /** 스마트자기관리시스템의 분류(진로ㆍ취업지원 등) */
  category: z.string().min(1),
  certified: z.boolean(),
  url: z.string().url(),
  /** 연간 목록에서 이름이 같은 프로그램 id(없으면 연간 목록에 없는 프로그램) */
  programId: IdSchema.nullable(),
});
export type Recruiting = z.infer<typeof RecruitingSchema>;

/** 한성인재인증의 영역 하나(https://www.hansung.ac.kr/css/2640/subview.do) */
export const TalentAreaSchema = z.object({ id: IdSchema, name: z.string().min(1), competencies: z.array(z.string()).min(1) });
export type TalentArea = z.infer<typeof TalentAreaSchema>;

/** 한성인재인증 영역별 인증 조건(가이드북 p.11~13, talent-programs.json) */
export const TalentProgramsSchema = z.object({
  /** 기준 교과목·전공 교과목의 평균 평점 기준 */
  minGpa: z.number().min(0).max(4.5),
  /** 전공 교과목 조건(이 가운데 하나) */
  majorCourses: z.array(z.string().min(1)).min(1),
  areas: z
    .array(
      z.object({
        id: IdSchema,
        /** 인재상 이름(창의적 전문인 등) */
        title: z.string().min(1),
        /** 교양 기준 교과목과 인정 과목명 */
        liberalCourses: z.array(z.object({ name: z.string().min(1), accepted: z.array(z.string().min(1)).min(1) })).min(1),
        /** 영역별 지정 비교과 프로그램(이 가운데 서로 다른 프로그램 2개 이상) */
        programs: z.array(z.object({ name: z.string().min(1), group: z.string().min(1) })).min(1),
      }),
    )
    .min(1),
});
export type TalentPrograms = z.infer<typeof TalentProgramsSchema>;

export const ExCatalogSchema = z.object({
  /** 프로그램 목록을 마지막으로 학교 자료와 맞춘 날 */
  updatedAt: DateSchema,
  competencies: z.array(CompetencySchema).min(1),
  /** 한성인재인증 영역별 비교과 기준 */
  talent: z.object({
    pointsPerArea: z.number().int().min(1),
    programsPerArea: z.number().int().min(1),
    areas: z.array(TalentAreaSchema).min(1),
    _source: z.string().url(),
  }),
  recruiting: z.object({
    asOf: DateSchema,
    /** 최신 목록을 보는 곳 */
    listUrl: z.string().url(),
    items: z.array(RecruitingSchema).default([]),
  }),
  programs: z.array(ExProgramSchema).min(1),
});
