// 교육과정·졸업요건 데이터와 학생 데이터의 형식.
// src/data 아래 JSON 파일은 모두 이 스키마로 검사한다(tests/data.test.ts).
// '_'로 시작하는 키(_note, _unverified, _change)는 사람이 읽는 메모이고 검사할 때 버린다. 단위 파일의 _source(출처 주소)만 화면에 보여 주려고 읽는다.
import { z } from 'zod';
import { CreditSourceIdSchema, RecognitionSchema } from './credit-sources';

export const CATEGORIES = ['전공기초', '전공필수', '전공선택'] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

/** 적용 입학 연도(학번) 범위. to가 없으면 그 해부터 계속 적용한다. */
export const YearsSchema = z.object({
  from: z.number().int().min(2000),
  to: z.number().int().min(2000).optional(),
});
export type Years = z.infer<typeof YearsSchema>;

/** 달력 학기(예: "2024-1"). 여름학기는 1학기, 겨울학기는 2학기로 적는다 */
export const TermLabelSchema = z.string().regex(/^\d{4}-[12]$/);

/** 시간표 학기(정규 1·2학기와 여름·겨울 계절학기) */
export const TimetableTermSchema = z.string().regex(/^\d{4}-(1|2|여름|겨울)$/);
/**
 * 최근 시간표에 열리지 않은 과목.
 * not-latest-year: 대조한 마지막 해(years.to)에는 정규학기로 열리지 않았고 그 전에는 열림.
 * not-in-timetable: 대조한 시간표(years.from~to) 어디에도 없음. seasonal-only: 계절학기에만 열림.
 */
export const RecentOfferingSchema = z.object({
  status: z.enum(['not-latest-year', 'not-in-timetable', 'seasonal-only']),
  years: z.object({ from: z.number().int(), to: z.number().int() }),
  /** 대조한 기간 안에서 마지막으로 열린 학기 */
  lastTerm: TimetableTermSchema.optional(),
});
export type RecentOffering = z.infer<typeof RecentOfferingSchema>;

export const CourseSchema = z.object({
  /** 학교 과목 코드(예: R013012, CTS0013, Y040001, GEN0924, REQ0311, CCB0001) */
  code: z.string().regex(/^[A-Z][A-Z0-9]{2,9}$/, '과목 코드는 영문 대문자로 시작하는 3~10자의 대문자·숫자로 적는다(예: EC101, R09F101, GEN9726)'),
  name: z.string().min(1),
  credits: z.number().int().min(1).max(4),
  /** 열리는 학기. 지금 열리지 않는 옛 과목(retired)은 마지막으로 열린 학기 */
  offered: z.array(z.union([z.literal(1), z.literal(2)])).min(1),
  /** 교양 과목이면 true. 로드맵에서 과목을 고를 때 영역을 미리 정해 주는 데 쓴다 */
  liberalArts: z.boolean().default(false),
  /** 지금(가장 최근에 열린 학기) 선택필수교양 영역(예: "인문학"). common.json liberalRules.distribution.areas 가운데 하나여야 한다. 로드맵에 계획한 과목은 이 영역으로 본다 */
  liberalArea: z.string().optional(),
  /**
   * 학기별 과목군(시간표 표기). 이수 기록은 들은 학기의 영역으로 판정한다(engine/liberal.ts의 areaAt).
   * 같은 과목도 학기에 따라 영역이 바뀐다(예: 미술의 이해와 감상은 2023-1까지 인문학, 2024-1부터 예술과 체육).
   * 배분이수 영역이 아닌 과목군(일반선택, 자율교양 등)도 그대로 적어, 그 학기에는 영역이 없었음을 나타낸다.
   */
  liberalAreas: z.array(z.object({ from: TermLabelSchema, to: TermLabelSchema, area: z.string().min(1) })).optional(),
  /** 지금 열리지 않는 옛 과목. 이수 기록 판정에는 쓰고, 로드맵에서는 새로 고를 수 없다 */
  retired: z.boolean().default(false),
  /** 옛 과목이 마지막으로 열린 학기 */
  lastOffered: TermLabelSchema.optional(),
  /**
   * 학교 시간표와 대조한 최근 개설 정보(scripts/curriculum-timetable.mts가 쓴다. 손으로 고치지 않는다).
   * 대조한 마지막 해에 정규학기로 열린 과목에는 없다. 개설 학기(offered)는 그대로 두고 화면에 안내만 붙인다.
   */
  recentOffering: RecentOfferingSchema.optional(),
  /**
   * 수업계획서 "선수과목" 칸의 원문(scripts/curriculum-prereq.mts). text-only: 글로만 있음, partial: 과목 이름을 일부만 찾음, found: 과목을 찾음("A 또는 B 중 한 과목"처럼 조건이 있을 수 있어 원문도 둔다).
   * 학교 공식 규칙이 아니라 교수가 적은 권장 사항이라 계산에 쓰지 않고 과목 자세히 보기에서 원문 그대로 보여 준다.
   */
  syllabusPrerequisite: z.object({ term: TermLabelSchema, text: z.string().min(1), kind: z.enum(['text-only', 'partial', 'found']) }).optional(),
});
export type Course = z.infer<typeof CourseSchema>;

export const CatalogSchema = z.object({ courses: z.array(CourseSchema).min(1) });

export const CategoryMinSchema = z.object({
  전공기초: z.number().int().min(0),
  전공필수: z.number().int().min(0),
  전공선택: z.number().int().min(0),
});
export type CategoryMin = z.infer<typeof CategoryMinSchema>;

// ---------- 1층: 학교 공통 ----------
/**
 * 교양 세부 요건. 교양 총학점과 따로 판정한다(scripts/liberal-import.mts가 학교 자료로 쓴다. 손으로 고치지 않는다).
 * required: 교양필수 묶음. 묶음마다 oneOf 가운데 한 과목(credits 학점 이상)을 들어야 한다. 한 과목은 한 묶음에만 센다.
 * distribution: 선택필수교양 배분이수. areas 가운데 minAreas개 영역에서 한 과목 이상, minCredits가 있으면 영역 과목 합계 그 학점 이상.
 */
export const LiberalGroupSchema = z.object({
  label: z.string(),
  oneOf: z.array(z.string()).min(1),
  credits: z.number().int().min(1),
  /** 영어커뮤니케이션 묶음(영어 우수자 면제 대상) */
  english: z.boolean().default(false),
  note: z.string().optional(),
});
export type LiberalGroup = z.infer<typeof LiberalGroupSchema>;
export const LiberalDistributionSchema = z.object({
  areas: z.array(z.string()).min(1),
  minAreas: z.number().int().min(1),
  /** 영역 과목 학점 합계의 최소(24학번 이후 15). 없으면 영역 수만 본다 */
  minCredits: z.number().int().min(1).nullable().default(null),
  rule: z.string().optional(),
});
export const LiberalVariantSchema = z.object({
  who: z.string(),
  /** 이 소속(학생 affiliation) 학생에게 적용한다 */
  affiliation: z.string(),
  /** 이 학번부터 적용한다 */
  fromYear: z.number().int().optional(),
  /** 묶음의 인정 과목을 바꾼다(상상력인재학부: 한성 이마기난스 → 창의융합 전공탐색·AI＋X 전공탐색) */
  replace: z.array(z.object({ label: z.string(), oneOf: z.array(z.string()).min(1) })).optional(),
  /** 교양필수 묶음 전체를 바꾼다(글로벌인재학부) */
  required: z.array(LiberalGroupSchema).optional(),
  distribution: LiberalDistributionSchema.optional(),
  freeCredits: z.number().int().optional(),
  liberalArtsCredits: z.number().int().optional(),
  note: z.string().optional(),
});
export type LiberalVariant = z.infer<typeof LiberalVariantSchema>;
export const LiberalRulesSchema = z.object({
  /** 화면에 보일 학번 판 이름(예: "19~23학번") */
  label: z.string().default(''),
  required: z.array(LiberalGroupSchema),
  distribution: LiberalDistributionSchema.nullable(),
  /** 자율선택(일반교양·일반선택) 최소 학점. 범위로만 안내된 학번(19~23학번 9~13)은 null */
  freeCredits: z.number().int().nullable().default(null),
  freeNote: z.string().nullable().default(null),
  /** 영어 우수자 면제: 영어커뮤니케이션 묶음(english)을 면제하고 교양 총학점은 그대로 */
  englishExemption: z.object({ who: z.array(z.string()), effect: z.string() }).nullable().default(null),
  variants: z.array(LiberalVariantSchema).default([]),
  /** 옛 교양필수 과목을 선택필수교양 영역 학점으로 인정(19~23학번) */
  legacyAreaCredit: z.array(z.object({ name: z.string(), area: z.string(), codes: z.array(z.string()).min(1) })).default([]),
  /** 1학년 교양필수 일괄 등록 학기(단과대학별) */
  offeringByCollege: z.array(z.object({ codes: z.array(z.string()).min(1), terms: z.object({ 1: z.array(z.string()), 2: z.array(z.string()) }) })).default([]),
  /** 영역의 다른 이름(학업이수가이드 "인문학적 상상력" 등) */
  areaAliases: z.record(z.string(), z.array(z.string())).default({}),
  source: z.string(),
});
export type LiberalRules = z.infer<typeof LiberalRulesSchema>;

export const CommonVersionSchema = z.object({
  id: z.string(),
  years: YearsSchema,
  totalCredits: z.number().int(),
  minGpa: z.number(),
  gpaScale: z.number(),
  liberalArtsCredits: z.number().int().min(0),
  termCreditCap: z.number().int(),
  extracurricular: z.object({
    target: z.number().int(),
    /** 한 학기에 인정되는 최대 비교과포인트 */
    perTermCap: z.number().int(),
    /** 한 학기에 perTermCap을 넘겨 받은 포인트 가운데 바로 다음 학기로 넘길 수 있는 최대치. 0이면 이월 없음(lib/extracurricular/carry.ts) */
    carryOverCap: z.number().int().min(0).default(0),
    /** 이 재학 학기 순번부터 finalTermCap까지 인정한다(8학기 차·수료생·초과학기생 400포인트, 비교과_포인트_규정_2026.md 2) */
    finalTermFrom: z.number().int().min(1).optional(),
    finalTermCap: z.number().int().optional(),
    /** 졸업예정자의 비교과 활동 인정 마감(월-일). 1학기 졸업(후기)은 07-10, 2학기 졸업(전기)은 다음 해 01-10 */
    graduatingDeadline: z.object({ 1: z.string().regex(/^\d{2}-\d{2}$/), 2: z.string().regex(/^\d{2}-\d{2}$/) }).optional(),
  }),
  /** 해외 프로그램·현장실습 학점 상한(lib/roadmap/overseas.ts). 규칙이 없으면 상한을 따지지 않는다 */
  overseasCredits: z
    .object({
      /** 교환·방문 학기당 */
      exchangePerTerm: z.number().int(),
      /** 교환·방문 학점 합은 졸업 이수학점(totalCredits)의 이 비율 이내 */
      exchangeMaxShareOfTotal: z.number().min(0).max(1),
      /** 국제교류지원팀 프로그램(교환·방문, 어학연수, 디즈니, 1+1) 1학기 */
      internationalPerTerm: z.number().int(),
      /** 국제교류지원팀 프로그램 재학 중 합산 */
      internationalTotal: z.number().int(),
      koicaTotal: z.number().int(),
      /** 현장실습·IPP 재학 중 합산 */
      practicumTotal: z.number().int(),
      /** 현장실습 한 프로그램 학기당, 그 가운데 전공선택 */
      practicumPerTerm: z.number().int(),
      practicumMajorPerTerm: z.number().int(),
      /** 교환·방문으로 이만큼 이상 따면 졸업증명서에 "글로벌리더" */
      globalLeaderCredits: z.number().int(),
      /** 심화전공(글로벌리더)의 전공 학점 */
      globalLeaderMajorCredits: z.number().int(),
      source: z.string(),
    })
    .optional(),
  manualChecks: z.array(z.string()),
  /**
   * 재수강(학업이수가이드 p.12~13, 수강신청 안내 https://www.hansung.ac.kr/hansung/6225/subview.do).
   * eligibleUpTo 이하 성적만 재수강할 수 있고, 성적은 마지막 성적만 인정하되 maxGrade까지(평점 계산에 쓴다).
   * 학기당 perTermCredits, 재학 중 totalCredits 이내(4학년은 학기 제한 없음, F 재수강과 계절학기 재수강은 totalCredits에 넣지 않음).
   */
  retake: z
    .object({
      eligibleUpTo: z.enum(['C+', 'C0', 'D+', 'D0', 'F']),
      maxGrade: z.enum(['A+', 'A0', 'B+', 'B0']),
      perTermCredits: z.number().int().min(0),
      totalCredits: z.number().int().min(0),
      noTermLimitFromYear: z.number().int().min(1).max(4),
      excludedFromTotal: z.array(z.string()),
      source: z.string(),
    })
    .optional(),
  /**
   * 수강신청 학점(학업이수가이드 p.7, 수강학점(학점이월제) https://www.hansung.ac.kr/hansung/6226/subview.do, 계절학기 6224).
   * termCreditCap(최대)은 위 칸 그대로 기본값이다. 로드맵 점검이 학기 최소 학점과 늘릴 수 있는 한도를 안내하는 데 쓴다.
   */
  registration: z
    .object({
      minCredits: z.number().int().min(0),
      /** 직전 학기 평점 honors.minGpa 이상이고 honors.minCredits 이상 이수, F 없음이면 extra학점 더 */
      honors: z.object({ minGpa: z.number(), minCredits: z.number().int(), extra: z.number().int(), noF: z.boolean().default(true) }),
      /** 직전 학기 학사경고(평점 gpaBelow 미만)면 maxCredits 이하 */
      probation: z.object({ gpaBelow: z.number(), maxCredits: z.number().int() }),
      /** 학점이월: 남은 학점을 최대 max까지 다음 학기로, 이월을 더한 최대 취득학점 totalMax */
      /** exclusiveWithHonors: 학점이월과 성적우수 추가 학점은 함께 쓸 수 없다(6226) */
      carryOver: z.object({ max: z.number().int(), totalMax: z.number().int(), exclusiveWithHonors: z.boolean().default(true) }),
      /** 계절학기 한 학기 최대 학점(타대학 학점교류 포함) */
      seasonalMaxCredits: z.number().int(),
      source: z.string(),
    })
    .optional(),
  /** 학번별 교양 세부 요건. 확인하지 못한 학번은 비워 두고, 그때는 교양 총학점만 본다 */
  liberalRules: LiberalRulesSchema.optional(),
});
export type CommonVersion = z.infer<typeof CommonVersionSchema>;
export const CommonSchema = z.object({
  /** 규칙 데이터를 마지막으로 학교 자료와 맞춘 날(화면 아래 "규칙 갱신"에 보인다) */
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  versions: z.array(CommonVersionSchema).min(1),
});

// ---------- 2층: 이수 과정(융합전공 I·II, 심화전공)과 더하기(부전공, 마이크로디그리) ----------
export const SlotRoleSchema = z.enum(['primary', 'secondary', 'minor']);
export type SlotRole = z.infer<typeof SlotRoleSchema>;

export const SlotSchema = z.object({
  role: SlotRoleSchema,
  label: z.string(),
  min: CategoryMinSchema,
  /** 소속 단과대학에 따라 학점 구성이 다른 경우(예: 창의융합대학 소속 학과의 심화전공) */
  variants: z.array(z.object({ when: z.object({ college: z.string() }), min: CategoryMinSchema })).optional(),
});

export const ProgramVersionSchema = z.object({
  id: z.string(),
  name: z.string(),
  years: YearsSchema,
  freeElective: z.number().int().min(0),
  slots: z.array(SlotSchema).min(1),
});
export type ProgramVersion = z.infer<typeof ProgramVersionSchema>;

export const MinorAdditionSchema = z.object({
  id: z.literal('minor'),
  label: z.string(),
  years: YearsSchema,
  min: CategoryMinSchema,
  reducesFreeElective: z.boolean(),
});
export const MdAdditionSchema = z.object({
  id: z.literal('md'),
  label: z.string(),
  years: YearsSchema,
  credits: z.number().int(),
  countsInsideMajor: z.boolean(),
});
export const ProgramsSchema = z.object({
  versions: z.array(ProgramVersionSchema).min(1),
  additions: z.array(z.discriminatedUnion('id', [MinorAdditionSchema, MdAdditionSchema])),
});
export type MinorAddition = z.infer<typeof MinorAdditionSchema>;
export type MdAddition = z.infer<typeof MdAdditionSchema>;

// ---------- 3층: 교육과정 단위(트랙, 학과, 부전공, 마이크로디그리) ----------
export const UnitCourseSchema = z.object({ code: z.string(), category: CategorySchema });
export const UnitVersionSchema = z.object({
  years: YearsSchema,
  /** 마이크로디그리처럼 학번이 아니라 운영 학년도로 열리는 과정 */
  operatingYears: z.array(z.number().int()).optional(),
  courses: z.array(UnitCourseSchema),
  /** 학교 안내에 과목명만 있고 과목코드를 아직 확인하지 못한 과목(마이크로디그리). 이수 여부를 계산하지 못하므로 화면에 이름과 "확인 필요"만 보여 준다 */
  uncodedCourses: z.array(z.string().min(1)).default([]),
  /**
   * 먼저 들어야 하는 과목. source가 없으면 학교 과목표의 선수과목(공식 규칙, 로드맵 점검이 막는다).
   * source가 있으면 다른 자료에서 옮긴 권장 사항이다(예: "syllabus-2026" = 2026 수업계획서 선수과목 칸). 점검은 막지 않고 안내만 한다.
   */
  prerequisites: z.array(z.object({ course: z.string(), requires: z.array(z.string()).min(1), source: z.string().optional() })).default([]),
  entryConditions: z.array(z.object({ type: z.literal('manual'), text: z.string() })).default([]),
}).refine((v) => v.courses.length + v.uncodedCourses.length > 0, { message: '과목(courses)이나 과목코드를 확인하지 못한 과목(uncodedCourses)이 하나는 있어야 한다', path: ['courses'] });
export type UnitVersion = z.infer<typeof UnitVersionSchema>;

export const UnitKindSchema = z.enum(['track', 'department', 'minor', 'md']);
export const UnitSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  kind: UnitKindSchema,
  affiliation: z.string(),
  college: z.string().nullable(),
  keywords: z.array(z.string()),
  /** 예시용으로 과목 일부만 넣은 단위. 데이터 검사에서 학점 충분 여부를 건너뛴다. */
  sampleOnly: z.boolean().default(false),
  /** 과목표를 옮겨 온 학교 페이지 주소. 화면에 출처 링크로 보여 준다(다른 '_' 메모와 달리 버리지 않는다) */
  _source: z.array(z.string().url()).default([]),
  /**
   * 마이크로디그리의 유형(학교 Micro Degree과정 안내). 유형1: 전공 이수학점 안에서 이수(융합형·현장연계형·대학공동형),
   * 유형2: 2개 트랙 전공 외에 추가로 이수(현장심화형, 다전공 이수신청). credits는 이수 인정 학점(9), category는 안내의 이수구분.
   * scripts/curriculum-md.mts가 쓴다.
   */
  md: z
    .object({
      type: z.enum(['유형1', '유형2']),
      form: z.enum(['융합형', '현장연계형', '대학공동형', '현장심화형']),
      credits: z.number().int().min(1),
      category: z.string(),
    })
    .optional(),
  versions: z.array(UnitVersionSchema).min(1),
});
export type Unit = z.infer<typeof UnitSchema>;

// ---------- 트랙 변경, 전부(과), 다전공 신청 기준 ----------
const MonthSchema = z.number().int().min(1).max(12);
/** 재학 학기 범위. 3이면 3번째 학기(2학년 1학기)에 다니는 중이라는 뜻이다. */
export const TermRangeSchema = z.object({ from: z.number().int().min(1), to: z.number().int().min(1) });
export const ChangeRuleVersionSchema = z.object({
  id: z.string(),
  years: YearsSchema,
  /** 트랙(전공) 변경 */
  trackChange: z.object({
    enrolledTerms: TermRangeSchema,
    /** 변경 횟수 제한. 제한이 없으면 null */
    limitCount: z.number().int().nullable(),
    /** 신청을 받는 달. 학교 안내에서 확인하지 못했으면 빈 배열 */
    applicationMonths: z.array(MonthSchema),
    source: z.string().url(),
  }),
  /** 전부(과): 제1트랙을 다른 모집단위로 옮기는 경우 */
  transfer: z.object({
    enrolledTerms: TermRangeSchema,
    applicationMonths: z.array(MonthSchema),
    /** 시스템이 판정할 수 없어 학생이 스스로 확인해야 하는 조건 */
    selfChecks: z.array(z.string()),
    selection: z.string(),
    source: z.string().url(),
  }),
  /** 1학년의 트랙 선택 신청(2학년 진급 예정). 화면 안내용 */
  trackSelect: z.object({ who: z.string(), applicationMonths: z.array(MonthSchema), source: z.string().url() }).optional(),
  /**
   * 부전공 등 전공을 하나 더 신청하는 경우. enrolledTerms는 트랙제 학생의 제3트랙(학업이수가이드: 4학기 이상 이수 ~ 8학기 이수 예정),
   * departmentEnrolledTerms는 학과 소속 학생의 다전공(2학기 이상 이수 ~ 8학기 이수 예정). 없으면 enrolledTerms를 쓴다.
   */
  extraUnit: z.object({
    enrolledTerms: TermRangeSchema,
    departmentEnrolledTerms: TermRangeSchema.optional(),
    /** 다전공(제3트랙) 신청·변경 신청을 받는 달 */
    applicationMonths: z.array(MonthSchema).default([]),
    /** 다전공 취소 신청을 받는 달 */
    cancelMonths: z.array(MonthSchema).default([]),
    warning: z.string(),
    source: z.string().url(),
  }),
  /** 선발 인원이 정해진 경우 */
  quotas: z.array(z.object({ role: SlotRoleSchema, targetCollege: z.string(), text: z.string(), source: z.string().url() })),
});
export type ChangeRuleVersion = z.infer<typeof ChangeRuleVersionSchema>;
export const ChangeRulesSchema = z.object({ versions: z.array(ChangeRuleVersionSchema).min(1) });

export const SubstitutionsSchema = z.object({
  items: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      since: z.number().int(),
      note: z.string().optional(),
      /**
       * true(기본): 이름만 바뀐 같은 과목. 요건 판정과 재수강(마지막 성적만 반영) 모두 같은 과목으로 본다.
       * false: 대체 인정 과목. 옛 과목의 이수를 인정하지만 동일교과목이 아니므로 재수강으로 묶지 않는다(학업이수가이드 p.23).
       *        교양필수 묶음은 common.json의 oneOf에 인정 과목이 모두 적혀 있어 이 표를 따로 보지 않는다.
       * null: 같은 과목인지 모름(학교 성적표로 이수 인정만 확인, 예: CTS0014 → CTS0016). 요건 판정은 대체 인정처럼 하고 재수강으로 묶지 않는다(확인 필요).
       * false·null은 전공 과목표(units)의 요건 판정에서 to 과목으로 인정한다(load.ts matchInVersion).
       */
      sameCourse: z.boolean().nullable().default(true),
    }),
  ),
});
export type Substitution = z.infer<typeof SubstitutionsSchema>['items'][number];

// ---------- 학생 데이터 ----------
export const GradeSchema = z.enum(['A+', 'A0', 'B+', 'B0', 'C+', 'C0', 'D+', 'D0', 'F', 'P', 'NP']);
export type Grade = z.infer<typeof GradeSchema>;

/** 성적표의 이수구분에서 읽은 영역. 수강신청 때 고른 트랙이 primary/secondary로 들어온다. */
export const AreaSchema = z.enum(['primary', 'secondary', 'minor', 'liberal', 'free']);
export type Area = z.infer<typeof AreaSchema>;

export const RecordSchema = z.object({
  term: z.string().regex(/^\d{4}-[12]$/),
  code: z.string(),
  grade: GradeSchema,
  area: AreaSchema.optional(),
  /**
   * 성적표의 재수강 표시((R)). 앞 성적이 기록에 없어도 재수강으로 본다(평점 상한, 재학 중 재수강 한도 계산).
   * 같은 과목 기록이 두 번 있으면 이 칸이 없어도 재수강으로 본다(evaluate.ts latestWithRetakes).
   */
  retake: z.boolean().optional(),
  /** 학점 출처(K-MOOC, 외부사이버 등). 비우면 정규(외부사이버 U121·U122 과목은 과목코드로 안다, credit-sources.ts sourceOfCode) */
  source: CreditSourceIdSchema.optional(),
  /** 계절학기에 들은 과목(여름: 그해 1학기 뒤, 겨울: 2학기 뒤). 이것만 있는 학기는 다닌 학기로 세지 않는다 */
  season: z.enum(['summer', 'winter']).optional(),
  /** 성적표에는 일반선택인데 학생이 전공으로 세기로 한 과목. 학교에 이수구분 변경을 신청해야 인정된다(결정 79) */
  claimed: z.boolean().optional(),
});
export type CourseRecord = z.infer<typeof RecordSchema>;

/** 직접 입력 과목의 id. 가짜 과목코드를 만들지 않고 custom-로 시작하는 id를 쓴다 */
export const CustomIdSchema = z.string().regex(/^custom-[a-z0-9-]+$/, '직접 입력 과목 id는 custom-로 시작하는 영문 소문자·숫자·-로 적는다');

/**
 * 과목코드가 없는 이수 기록(K-MOOC 강좌, 타대학 학점교류 과목, 내가그린학기 프로그램 등).
 * credits 0은 인정 학점을 아직 모름(심의 전)이라 계산에 넣지 않는다.
 * recognition이 major-request면 majorApproved가 true일 때만 slot 자리의 전공선택으로 세고, 아니면 일반선택으로 센다.
 */
export const CustomRecordSchema = z.object({
  id: CustomIdSchema,
  term: z.string().regex(/^\d{4}-[12]$/),
  name: z.string().min(1).max(80),
  credits: z.number().int().min(0).max(18),
  grade: GradeSchema,
  source: CreditSourceIdSchema,
  recognition: RecognitionSchema.exclude(['as-course']),
  majorApproved: z.boolean().default(false),
  slot: z.enum(['primary', 'secondary']).default('primary'),
  /** 계절학기에 들은 학점(타대학 학점교류 계절) */
  season: z.enum(['summer', 'winter']).optional(),
  /** 타대학 학점교류의 교류대학 이름 */
  partner: z.string().optional(),
  /** K-MOOC 본교 개발 강좌 여부 */
  inHouse: z.boolean().optional(),
});
export type CustomRecord = z.infer<typeof CustomRecordSchema>;

/** 휴학 종류(학사 규정의 휴학. 휴학 타임머신 lib/roadmap/leave.ts의 LEAVE_KINDS와 같다) */
export const LeaveKindSchema = z.enum(['general', 'military', 'startup', 'maternity']);

export const StudentSchema = z.object({
  id: z.string(),
  name: z.string(),
  admissionYear: z.number().int(),
  affiliation: z.string(),
  college: z.string().nullable(),
  program: z.string(),
  slots: z.object({ primary: z.string(), secondary: z.string().optional(), minor: z.string().optional() }),
  additions: z.array(z.object({ type: z.enum(['minor', 'md']), unit: z.string() })).default([]),
  completedTerms: z.number().int().min(0).max(12),
  /** 1번째 학기가 몇 학기였는지. 후기 입학이나 엇학기 복학이면 2 */
  entrySemester: z.union([z.literal(1), z.literal(2)]).default(1),
  /**
   * 다음에 다닐 학기(예: "2027-1"). 휴학 중이면 복학할 학기를 적는다.
   * 비우면 성적 기록의 마지막 학기 바로 다음 학기로 본다(roadmap/terms.ts).
   */
  upcomingTerm: z.string().regex(/^\d{4}-[12]$/).optional(),
  /**
   * 앞으로 쉴 학기(휴학 타임머신의 "휴학 판", lib/roadmap/leave.ts). afterTerm번째 학기를 마치고 terms학기를 쉰다.
   * 학기 순번은 다닌 학기만 세므로 순번은 그대로이고, 그 뒤 학기의 달력 학기만 밀린다(roadmap/terms.ts calendarOf).
   */
  plannedLeaves: z.array(z.object({ afterTerm: z.number().int().min(0), terms: z.number().int().min(1).max(12) })).optional(),
  /** 이미 쉰 휴학(from 학기부터 terms학기). 휴학 타임머신이 일반휴학 통산 한도를 셀 때 쓴다(usedGeneral) */
  pastLeaves: z.array(z.object({ from: z.string().regex(/^\d{4}-[12]$/), terms: z.number().int().min(1).max(12), kind: LeaveKindSchema })).optional(),
  /**
   * 바꾸려고 마음먹은 전공(부전공이 아니라 자리 바꾸기). slot 자리를 to 단위로 applyTerm 학기부터.
   * "트랙 바꾸면?" 화면의 기본 비교 대상, 할 일, 학사일정 알림(트랙변경 신청)에 쓴다. 판정(evaluate)은 지금 slots로 한다.
   */
  plannedChange: z.object({ slot: z.enum(['primary', 'secondary']), to: z.string(), applyTerm: z.string().regex(/^\d{4}-[12]$/) }).optional(),
  /**
   * 직전 학기(completedTerms번째)에 수강신청한 학점. 학점이월(common.json registration.carryOver)로 다음 학기 한도를 늘릴 때 쓴다.
   * 비우면 이월을 계산하지 않는다(기본 한도만 본다).
   */
  previousTermRegisteredCredits: z.number().int().min(0).max(24).optional(),
  extracurricularPoints: z.number().int().min(0),
  /** 지난 학기에 한도를 넘겨 다음 학기로 넘어온 비교과포인트(아직 extracurricularPoints에 들어가지 않은 값). 다음 학기 인정분을 먼저 채운다 */
  carryOverPoints: z.number().int().min(0).default(0),
  /** 핵심역량별로 쌓은 비교과포인트(키는 src/data/extracurricular/programs.json의 역량 id). 맞춤 비교과 추천에 쓴다 */
  competencyPoints: z.record(z.string(), z.number().int().min(0)).optional(),
  /** 이미 마친 비교과 프로그램 id. 다시 해도 포인트를 받는 프로그램이 아니면 추천에서 뺀다 */
  completedPrograms: z.array(z.string()).default([]),
  /**
   * 기록한 운영 기록 id(src/data/extracurricular/operated.json, "op-번호"). 스마트자기관리시스템에서 실제로 운영된 프로그램 가운데 학생이 한 것.
   * 포인트는 extracurricularPoints에 이미 들어 있다(lib/extracurricular/operated.ts recordOperated가 함께 더한다)
   */
  completedOperated: z.array(z.string()).default([]),
  /**
   * 이번 학기(completedTerms + 1번째, 지금 다니는 학기)에 받은 비교과포인트(스마트자기관리시스템 "이번 학기 취득" 그대로).
   * 학기 한도 안의 인정분은 extracurricularPoints에 들어 있다. 비우면 0으로 본다
   */
  currentTermPoints: z.number().int().min(0).optional(),
  targetJob: z.string().optional(),
  /** 영어 우수자 "영어커뮤니케이션" 면제를 받았는지. 영어 두 묶음을 면제하지만 교양 총학점은 그대로다 */
  englishExempt: z.boolean().default(false),
  /** 학적의 주간 · 야간(결정 88). 고르지 않았으면 비운다 */
  shift: z.enum(['day', 'night']).optional(),
  records: z.array(RecordSchema),
  /** 과목코드가 없는 이수 기록(직접 입력 과목). CustomRecordSchema */
  customRecords: z.array(CustomRecordSchema).default([]),
  /** K-MOOC 조기취업·창업자 한도(과목당 3, 학기당 6, 재학 중 12)를 쓸지. 학생이 고른다 */
  earlyEmployed: z.boolean().default(false),
});
export type Student = z.infer<typeof StudentSchema>;
