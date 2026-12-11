// 사용 가이드(G-1) 데이터 형식: 기능 목록(src/data/guide/features.json)과 장면(src/data/guide/scenes/*.json).
// 장면은 코드가 아니라 데이터다: 장 = 단계 목록, 단계 = 자막 한 문장 + 보여 줄 화면(실제 화면 id + 체험 학생) + 동작 목록.
// 상대 경로만 쓴다(테스트가 바로 가져온다).
import { z } from 'zod';
import { MERGED_IDS, SCREEN_IDS } from '../demo/screens';

export const GUIDE_GROUPS = ['start', 'plan', 'check', 'act', 'help'] as const;
export type GuideGroup = (typeof GUIDE_GROUPS)[number];

const DestinationSchema = z.enum([...SCREEN_IDS, ...MERGED_IDS]);

/** 장면 틀(player/Stage.tsx)이 그릴 수 있는 화면. 장면의 screen은 이 화면이거나 이 화면의 탭이어야 한다 */
export const STAGE_SCREENS = ['login', 'input', 'home', 'plan-quick', 'roadmap', 'timetable', 'change', 'status', 'activities', 'todo', 'consult'] as const;
export type StageScreen = (typeof STAGE_SCREENS)[number];

export const FeatureSchema = z.object({
  /** 이름 */
  name: z.string().min(1),
  /** 한 줄 설명: 무엇을 대신해 주는지 */
  desc: z.string().min(1),
  /** 어떤 학생에게 필요한지(학생 말투) */
  who: z.string().min(1),
  /** 이럴 때 써요 문장 */
  uses: z.array(z.string().min(1)).min(1),
  group: z.enum(GUIDE_GROUPS),
  /** 들어가는 화면 */
  screen: DestinationSchema,
  /** 학과 소속 학생이면 들어가는 화면 */
  deptScreen: DestinationSchema.optional(),
  /** 걸리는 시간("30초"·"1분") */
  time: z.string().regex(/^\d+(초|분)$/),
  /** 가이드 장 id */
  chapter: z.string().min(1),
});
export type GuideFeature = z.infer<typeof FeatureSchema>;

export const FeaturesFileSchema = z.object({
  groups: z.record(z.enum(GUIDE_GROUPS), z.string()),
  features: z.record(z.string(), FeatureSchema),
  start: z.record(z.string(), FeatureSchema),
  landing: z.record(z.string(), z.object({ feature: z.string(), title: z.string(), line: z.string() })),
});

/** 동작 하나. target은 화면의 data-guide 이름 */
export const ActionSchema = z.discriminatedUnion('type', [
  /** 커서 이동 */
  z.object({ type: z.literal('move'), target: z.string() }),
  /** 누르기(커서가 살짝 눌리고 물결). real이면 실제로 누른다(탭 바꾸기처럼 화면 안에서 끝나는 것만) */
  z.object({ type: z.literal('click'), target: z.string(), real: z.boolean().optional() }),
  /** 글자 입력(한 글자씩) */
  z.object({ type: z.literal('type'), target: z.string(), text: z.string() }),
  /** 그 자리가 보이게 스크롤 */
  z.object({ type: z.literal('scroll'), target: z.string() }),
  /** 강조: 대상 주위만 밝고 나머지는 어둡게 */
  z.object({ type: z.literal('highlight'), target: z.string() }),
  /** 결과 나타남: 바뀐 숫자·카드가 살짝 커졌다 돌아옴 */
  z.object({ type: z.literal('result'), target: z.string() }),
  /** 말풍선: 대상 옆 짧은 설명 */
  z.object({ type: z.literal('bubble'), target: z.string(), text: z.string().max(30) }),
]);
export type GuideAction = z.infer<typeof ActionSchema>;

export const StepSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** 자막 한 문장: 무엇을 누르는지와 무엇이 나오는지 */
  caption: z.string().min(8).max(60),
  /** 보여 줄 화면 */
  screen: DestinationSchema,
  /** 로그인 전 화면이면 true(체험 학생 고르기·성적표 붙여넣기) */
  guest: z.boolean().optional(),
  /** 앞 단계의 화면 상태를 이어서 쓴다(질문 1 → 2 → 3처럼). 없으면 그 화면의 처음 상태에서 시작 */
  continue: z.boolean().optional(),
  actions: z.array(ActionSchema).min(1).max(6),
  /** "직접 해 보기"에서 밝힐 대상과 방식(G-2). 없으면 마지막 동작의 대상, 읽기만 */
  coach: z.object({ target: z.string(), mode: z.enum(['click', 'read']) }).optional(),
});
export type GuideStep = z.infer<typeof StepSchema>;

export const ChapterSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/),
  /** "1장 시작하기"의 "시작하기" */
  title: z.string().min(2),
  /** 장 한 줄 소개 */
  lead: z.string().min(4).max(40),
  /** 체험 학생 */
  student: z.string(),
  /** 장마다 단계 3~5개 */
  steps: z.array(StepSchema).min(3).max(5),
  /** 이 장에서 배운 것 2~3줄 */
  learned: z.array(z.string().min(4).max(40)).min(2).max(3),
});
export type GuideChapter = z.infer<typeof ChapterSchema>;
