// 상담 기록과 "정한 것" → 할 일. 마감일은 학사일정의 신청 기간에서 제안한다.
// 오늘 날짜(today, YYYY-MM-DD)는 인자로 받는다. 문장은 만들지 않는다.
import { z } from 'zod';
import type { Calendar, CalendarKind } from '../calendar';
import { TopicIdSchema, type TopicId } from './data';
import { periodsFor } from './topics';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** 할 일이 이어지는 화면 */
export const DecisionLinkSchema = z.discriminatedUnion('kind', [
  /** 로드맵의 학기. code가 있으면 "로드맵에 넣기"로 그 과목을 그 학기에 넣는다 */
  z.object({ kind: z.literal('roadmap'), term: z.number().int().min(1).max(12).optional(), code: z.string().optional(), area: z.string().optional() }),
  z.object({ kind: z.literal('change') }),
  z.object({ kind: z.literal('activities') }),
  z.object({ kind: z.literal('consult'), topic: TopicIdSchema }),
  z.object({ kind: z.literal('none') }),
]);
export type DecisionLink = z.infer<typeof DecisionLinkSchema>;

export const DECISIONS_MAX = 5;
export const DECISION_MAX = 120;

export const DecisionSchema = z.object({
  id: z.string(),
  text: z.string().min(1).max(DECISION_MAX),
  done: z.boolean().default(false),
  /** 할 일로 만들었으면 마감일과 연결 화면 */
  todo: z.object({ due: DATE.nullable(), link: DecisionLinkSchema }).optional(),
  /** 로드맵에 넣기를 마쳤는지 */
  placed: z.boolean().optional(),
});
export type Decision = z.infer<typeof DecisionSchema>;

export const ConsultNoteSchema = z.object({
  id: z.string(),
  date: DATE,
  /** 상담한 곳(역할·부서). 사람 이름은 받지 않는다(화면 안내) */
  place: z.string().min(1).max(60),
  topic: TopicIdSchema.nullable().default(null),
  decisions: z.array(DecisionSchema).max(DECISIONS_MAX),
  /** 지도교수가 제안해서 학생이 받아들인 기록 */
  fromAdvisor: z.boolean().default(false),
});
export type ConsultNote = z.infer<typeof ConsultNoteSchema>;

/** 연결 화면마다 마감으로 볼 학사일정 신청 기간 */
const LINK_KIND: Partial<Record<DecisionLink['kind'], CalendarKind>> = { roadmap: 'registration', change: 'track-change' };

export interface DueSuggestion {
  date: string;
  /** 학사일정의 일정 이름 */
  event: string;
  start: string;
}

/**
 * 마감일 제안: 로드맵 → 가장 가까운 수강신청, 트랙 변경 → 트랙변경 신청 마지막 날, 상담 길찾기 주제 → 그 주제의 가장 가까운 신청 기간.
 * 학사일정에 맞는 기간이 없으면 null(학생이 직접 고른다).
 */
export function suggestDue(cal: Calendar, link: DecisionLink, today: string): DueSuggestion | null {
  if (link.kind === 'consult') {
    const p = periodsFor(cal, link.topic, today, 1)[0];
    return p ? { date: p.end, event: p.name, start: p.start } : null;
  }
  const kind = LINK_KIND[link.kind];
  if (!kind) return null;
  const e = cal.events.find((x) => x.kind === kind && x.end >= today);
  return e ? { date: e.end, event: e.name, start: e.start } : null;
}

/** 정한 것의 글에서 연결 화면을 짐작한다(규칙 기반). 학생이 바꿀 수 있다 */
export function guessLink(text: string): DecisionLink {
  if (/트랙\s?(변경|바꾸|바꿔)|전과|다전공|부전공|제3트랙/.test(text)) return { kind: 'change' };
  if (/비교과|포인트|인재인증/.test(text)) return { kind: 'activities' };
  if (/과목|학기|수강|재수강|로드맵|학점/.test(text)) return { kind: 'roadmap' };
  return { kind: 'none' };
}

/** "YYYY-MM-DD" 두 날짜 사이의 날 수(b - a) */
export function daysBetween(a: string, b: string): number {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

export interface ConsultTodo {
  noteId: string;
  decisionId: string;
  text: string;
  due: string | null;
  /** 마감까지 남은 날(오늘이면 0, 지났으면 음수). 마감이 없으면 null */
  daysLeft: number | null;
  link: DecisionLink;
  placed: boolean;
}

/** 아직 하지 않은 "할 일로 만든" 정한 것. 마감이 가까운 순, 마감 없는 것은 뒤에 */
export function consultTodos(notes: readonly ConsultNote[], today: string): ConsultTodo[] {
  return notes
    .flatMap((n) =>
      n.decisions.flatMap((d) =>
        d.todo && !d.done ? [{ noteId: n.id, decisionId: d.id, text: d.text, due: d.todo.due, daysLeft: d.todo.due ? daysBetween(today, d.todo.due) : null, link: d.todo.link, placed: d.placed ?? false }] : [],
      ),
    )
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}

/** 다음 상담 카드 맨 위에 보일 지난 상담: 가장 최근 상담 기록과 정한 것의 진행 상태 */
export function lastConsult(notes: readonly ConsultNote[]): { note: ConsultNote; done: number; total: number } | null {
  const note = [...notes].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!note) return null;
  return { note, done: note.decisions.filter((d) => d.done).length, total: note.decisions.length };
}

export type { TopicId };
