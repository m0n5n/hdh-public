// 상담 길찾기 데이터: 주제별 창구(desks.json)와 상담·컨설팅 프로그램(programs.json).
// 둘 다 scripts/consult-import.mts가 학교 자료로 만든다. 사람 이름·연락처는 없다(역할·부서와 공식 주소만).
import { z } from 'zod';
import desksJson from '../../data/consult/desks.json';
import programsJson from '../../data/consult/programs.json';

/** 상담 길찾기 주제. 화면의 순서이기도 하다 */
export const TOPIC_IDS = [
  'course-plan',
  'category',
  'track',
  'multi',
  'transfer',
  'registration',
  'graduation',
  'design',
  'study',
  'career',
  'mind',
  'writing',
  'extracurricular',
  'exchange',
  'internship',
  'leave',
  'international',
] as const;
export const TopicIdSchema = z.enum(TOPIC_IDS);
export type TopicId = z.infer<typeof TopicIdSchema>;

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Period = z.object({ start: DATE, end: DATE });

export const ConsultDeskSchema = z.object({
  topic: TopicIdSchema,
  title: z.string().min(1),
  when: z.string().min(1),
  /** 창구(역할·부서). 학교 원문에서 확인하지 못했으면 null */
  desk: z.string().nullable(),
  how: z.string().nullable(),
  sources: z.array(z.string()),
  _unverified: z.array(z.string()).optional(),
});
export type ConsultDesk = z.infer<typeof ConsultDeskSchema>;

export const ConsultProgramSchema = z.object({
  id: z.string().regex(/^cp-\d+$/),
  topic: TopicIdSchema,
  name: z.string().min(1),
  department: z.string().min(1),
  apply: Period,
  run: Period.nullable(),
  target: z.string(),
  url: z.string().url(),
});
export type ConsultProgram = z.infer<typeof ConsultProgramSchema>;

export interface ConsultData {
  desks: Map<TopicId, ConsultDesk>;
  programs: ConsultProgram[];
  /** 프로그램 목록을 모은 날(YYYY-MM-DD) */
  collectedAt: string;
  /** 창구를 학교 원문과 대조한 날 */
  checkedAt: string;
}

export function loadConsultData(raw: { desks: unknown; programs: unknown } = { desks: desksJson, programs: programsJson }): ConsultData {
  const d = z.object({ checkedAt: DATE, desks: z.array(ConsultDeskSchema) }).parse(raw.desks);
  const p = z.object({ collectedAt: DATE, programs: z.array(ConsultProgramSchema) }).parse(raw.programs);
  const desks = new Map(d.desks.map((x) => [x.topic, x]));
  for (const t of TOPIC_IDS) if (!desks.has(t)) throw new Error(`상담 창구 데이터에 주제 ${t}가 없다`);
  return { desks, programs: p.programs, collectedAt: p.collectedAt, checkedAt: d.checkedAt };
}
