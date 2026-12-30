// 진로 로드맵(학기별 계획)의 형식.
// 한 학생이 전공 조합별로 여러 개를 만들 수 있고, 그중 하나를 대표 로드맵으로 정한다.
import { z } from 'zod';
import { CreditSourceIdSchema, RecognitionSchema } from '../curriculum/credit-sources';
import { AreaSchema, CategorySchema, CustomIdSchema, GradeSchema } from '../curriculum/schema';

/** planned 계획함, enrolled 수강신청·참가 신청함, done 마침, dropped 접음 */
export const ItemStatusSchema = z.enum(['planned', 'enrolled', 'done', 'dropped']);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;
const status = ItemStatusSchema.default('planned');

export const PlanItemSchema = z.discriminatedUnion('kind', [
  /** 교과목. 이수 여부는 status가 아니라 이수 내역(성적)으로 판단한다 */
  /**
   * source: imagine-summer면 2학기 과목을 여름방학(상상더학기)에 듣는다. 학점·성적은 그 2학기로 인정하고 2학기 한도 안에서 센다.
   * 외부사이버(U121·U122)는 과목코드로 알아서 source를 적지 않는다.
   */
  z.object({
    kind: z.literal('course'),
    code: z.string(),
    area: AreaSchema,
    status,
    source: CreditSourceIdSchema.optional(),
    /** 재수강(AK-3): 이미 C+ 이하로 들은 과목을 다시 듣는다. 이미 들은 과목이어도 경고하지 않고 학기당 · 재학 중 재수강 한도를 본다 */
    retake: z.boolean().optional(),
    /** 이 학기 뒤 계절학기에 듣는 과목(여름: 1학기 뒤, 겨울: 2학기 뒤). 학기 한도가 아니라 계절학기 한도로 센다 */
    season: z.enum(['summer', 'winter']).optional(),
  }),
  /**
   * 직접 입력 과목(과목코드 없음): K-MOOC 강좌, 타대학 학점교류 과목, 내가그린학기 프로그램(산학협력교육·창업실습·진로탐색).
   * credits 0은 인정 학점 심의 전(K-MOOC는 이수 시간으로 어림하고 시간도 없으면 1학점, lib/roadmap/kmooc.ts. 다른 출처는 계산에 넣지 않음). season이 있으면 그 학기 뒤 계절학기(여름: 1학기 뒤, 겨울: 2학기 뒤)에 듣는다.
   */
  z.object({
    kind: z.literal('custom'),
    id: CustomIdSchema,
    name: z.string().min(1).max(80),
    credits: z.number().int().min(0).max(18),
    source: CreditSourceIdSchema,
    recognition: RecognitionSchema.exclude(['as-course']),
    /** 전공 인정 요청을 학과가 승인했는지(승인 전에는 일반선택으로 센다) */
    majorApproved: z.boolean().default(false),
    slot: z.enum(['primary', 'secondary']).default('primary'),
    grade: GradeSchema.optional(),
    season: z.enum(['summer', 'winter']).optional(),
    partner: z.string().optional(),
    /** K-MOOC: 동영상 시간(분)과 본교 개발 강좌 여부 */
    videoMinutes: z.number().int().min(0).optional(),
    /** K-MOOC: 학습인정 시간(시간). 동영상 시간과 함께 적으면 적은 쪽으로 판단(6241) */
    studyHours: z.number().min(0).optional(),
    inHouse: z.boolean().optional(),
    /** K-MOOC 진행 단계(lib/roadmap/kmooc.ts): 신청 → 수강 중 → 이수증 → 심의 중 → 인정. 없으면 status로 어림 */
    kmoocStep: z.enum(['applied', 'taking', 'certified', 'reviewing', 'recognized', 'missed']).optional(),
    /** 내가그린학기 프로그램(src/data/rules/credit-sources.json tracks) */
    mySemester: z.object({ track: z.enum(['global', 'industry', 'startup', 'career']), program: z.string() }).optional(),
    /**
     * 학석사연계과정의 대학원 과목(재학 중 2과목 6학점, src/data/grad/combined-degree.json). 학부 졸업 학점·학기 한도와의 관계가
     * 원문에 없어 점검(check.ts)은 학부 학점에 넣지 않는다(대학원 교학팀 확인 필요). lib/grad의 graduateCoursesOf가 따로 센다
     */
    graduate: z.boolean().optional(),
    status,
  }),
  /** 과목을 아직 정하지 않은 학점(예: 교양 3학점) */
  z.object({
    kind: z.literal('credits'),
    area: AreaSchema,
    category: CategorySchema.optional(),
    credits: z.number().int().min(1).max(21),
    /** 교양 칸이면 채울 선택필수교양 분야(예: "사회과학") */
    liberalArea: z.string().optional(),
    label: z.string().optional(),
    /** 현장실습으로 인정받는 학점이면 그 과정(src/data/rules/practicum.json의 id). 졸업장 미리보기의 "산학협력"에 센다 */
    practicum: z.string().optional(),
  }),
  /** 비교과 프로그램 */
  z.object({ kind: z.literal('activity'), name: z.string().min(1), points: z.number().int().min(0), programId: z.string().optional(), status }),
  /** 학사제도(마이크로디그리, 내가 그린 학기, 교환학생, 현장실습 등) */
  z.object({ kind: z.literal('program'), name: z.string().min(1), link: z.string().url().optional(), status }),
  /** 교외 활동(공인 외국어 시험, 자격증, 인턴, 공모전 등) */
  z.object({ kind: z.literal('external'), name: z.string().min(1), link: z.string().url().optional(), status }),
  /**
   * 해외 프로그램(src/data/overseas/programs.json). 넣은 학기에 떠난다. 방학 프로그램은 다녀온 방학의 앞 학기에 넣는다.
   * terms는 다녀오는 학기(방학 프로그램은 앞 학기)마다 인정받을 학점 나누기다. 두 학기 프로그램은 넣은 학기와 다음 학기를 쓴다(lib/roadmap/overseas.ts).
   */
  z.object({
    kind: z.literal('overseas'),
    /** 화면에 보일 이름(프로그램 이름) */
    name: z.string().min(1),
    programId: z.string(),
    /** 형태(예: KOICA 단기·중기·장기, 방문학생 한 학기·두 학기) */
    variant: z.string().default('default'),
    /** 자료마다 학점이 다른 프로그램에서 학생이 고른 기준(디즈니) */
    basis: z.string().optional(),
    /** 교류대학(partners.json의 id) */
    partner: z.string().optional(),
    terms: z
      .array(z.object({ credits: z.array(z.object({ area: AreaSchema, credits: z.number().int().min(0).max(21) })) }))
      .min(1)
      .max(2),
    status,
  }),
]);
export type PlanItem = z.infer<typeof PlanItemSchema>;

export const PlanTermSchema = z.object({
  /** 학기 순번. 1학년 1학기 = 1 */
  term: z.number().int().min(1).max(12),
  /** 그 학기의 목표 한 줄 */
  goal: z.string().max(200).optional(),
  items: z.array(PlanItemSchema),
  /** 이 학기를 내가그린학기로 설계함(과정과 프로그램). 인정 학점은 items의 항목(해외 프로그램, 현장실습 칸, 직접 입력 과목)으로 센다 */
  mySemester: z.object({ track: z.enum(['global', 'industry', 'startup', 'career']), program: z.string() }).optional(),
});
export type PlanTerm = z.infer<typeof PlanTermSchema>;

export const RoadmapOriginSchema = z.object({
  /** self 직접 만듦, alumni 졸업 동문, recommended 전공 추천, student 다른 재학생 */
  type: z.enum(['self', 'alumni', 'recommended', 'student']),
  /** 공개 목록에 보이는 소개(예: "금융권 데이터 분석 직무") */
  label: z.string().optional(),
  /** 가져온 로드맵이면 원본 id */
  importedFrom: z.string().optional(),
});

export const RoadmapSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(60),
  targetJob: z.string().optional(),
  /**
   * 이 로드맵의 목표 직무(RM-1): 직무 → 키워드 대응표(src/data/career/jobs.json)의 id. 로드맵마다 하나.
   * 없으면(옛 데이터) 목표를 아직 고르지 않은 로드맵으로 열린다. 'none'은 학생이 목표를 비운 것. 자유 입력 글자는 targetJob
   */
  goalJobId: z.string().optional(),
  // 이 로드맵이 가정하는 전공 조합. 학생의 현재 조합과 달라도 된다(시뮬레이션).
  program: z.string(),
  slots: z.object({ primary: z.string(), secondary: z.string().optional(), minor: z.string().optional() }),
  additions: z.array(z.object({ type: z.enum(['minor', 'md']), unit: z.string() })).default([]),
  terms: z.array(PlanTermSchema),
  /**
   * 이 로드맵이 가정하는 휴학(휴학 타임머신에서 "이 휴학 판을 로드맵으로 쓰기"로 만든 로드맵). afterTerm번째 학기를 마치고 terms학기를 쉰다.
   * 점검할 때 학생의 plannedLeaves로 넘긴다(check.ts withCombination).
   */
  leaves: z.array(z.object({ afterTerm: z.number().int().min(0), terms: z.number().int().min(1).max(12), kind: z.enum(['general', 'military', 'startup', 'maternity']) })).optional(),
  /** 졸업 후 5년 계획. year 1 = 졸업한 해. 졸업 뒤 길을 고르면 자료에서 채운다(D-062, 직접 적는 칸은 없앴다) */
  afterGraduation: z.array(z.object({ year: z.number().int().min(1).max(5), text: z.string().max(500) })).default([]),
  /** 고른 졸업 뒤 길: job 취업, grad 대학원 */
  afterRoad: z.enum(['job', 'grad']).optional(),
  /** 졸업 후 5년을 정할 때의 목표 이름. 그 뒤 목표를 바꿨을 때만 있다(D-055). 길을 다시 고르면 지운다 */
  afterFor: z.string().max(100).optional(),
  representative: z.boolean().default(false),
  /** anonymous면 이름 없이 다른 학생에게 공개한다 */
  visibility: z.enum(['private', 'anonymous']).default('private'),
  origin: RoadmapOriginSchema.default({ type: 'self' }),
  /**
   * 학생이 이 로드맵을 직접 골랐는지(T-1 "기준 계획"): 자동 배치·빠른 계획의 "내 로드맵으로", 대표로 정하기, 직접 고치기.
   * 대표 로드맵이 골라지지 않았으면 홈·이수 현황·졸업 내비는 자동 배치 안을 기준으로 센다(lib/change/auto.ts referenceRoadmap)
   */
  chosen: z.boolean().optional(),
  /**
   * 이수구분 변경이 받아들여진다고 본 지난 과목(일반선택 → 새 전공 자리). 자동 배치의 "바꾸면" 기준을 로드맵으로 옮길 때
   * lib/change changedStudent와 같은 가정을 적어 둔다. 점검(withCombination)이 이 과목의 이수 자리를 바꿔 센다. 받아들여지는지는 학사운영팀 확인
   */
  reclassified: z.array(z.object({ term: z.string(), code: z.string(), area: AreaSchema })).optional(),
});
export type Roadmap = z.infer<typeof RoadmapSchema>;

/** 한 학생이 가질 수 있는 로드맵 수 */
export const MAX_ROADMAPS = 10;

/** 다른 학생에게 공개된 로드맵. 작성자를 알 수 있는 값은 넣지 않는다. */
export const SharedRoadmapSchema = RoadmapSchema.omit({ representative: true, visibility: true }).extend({
  stats: z.object({ views: z.number().int().min(0), imports: z.number().int().min(0), mentoring: z.boolean() }),
  keywords: z.array(z.string()).default([]),
});
export type SharedRoadmap = z.infer<typeof SharedRoadmapSchema>;
export const SharedRoadmapsSchema = z.object({ items: z.array(SharedRoadmapSchema) });
