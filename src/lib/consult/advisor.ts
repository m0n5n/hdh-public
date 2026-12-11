// 지도교수 화면: 학생이 공유한 요약판만 보고, 상담 기록(정한 것 제안)과 로드맵 "교수 추천" 표시를 남긴다.
// 교수 화면이 읽을 수 있는 것은 요약판(ShareSnapshot)뿐이다. 학생의 원래 기록·로드맵·상담 기록은 받지 않는다.
import { z } from 'zod';
import { DecisionLinkSchema, DECISION_MAX, DECISIONS_MAX, type ConsultNote } from './notes';
import { shareStatus, type ShareSnapshot, type ShareStatus } from './share';
import type { ShareScope } from './signals';

export const ProposalSchema = z.object({
  shareId: z.string(),
  /** 교수가 남긴 날(YYYY-MM-DD) */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** 상담한 곳: 역할만(예: "지도교수") */
  place: z.string().min(1).max(60),
  decisions: z.array(z.object({ id: z.string(), text: z.string().min(1).max(DECISION_MAX), link: DecisionLinkSchema })).max(DECISIONS_MAX),
  /** 로드맵 과목에 단 "교수 추천" 표시 */
  marks: z.array(z.object({ term: z.number().int(), code: z.string() })).max(20),
});
export type Proposal = z.infer<typeof ProposalSchema>;

/** 교수 화면 목록의 한 줄 */
export interface InboxRow {
  shareId: string;
  receivedAt: number;
  expiresAt: number;
  status: ShareStatus;
  signalCount: number;
  scopes: ShareScope[];
}

export function inboxRow(snap: ShareSnapshot, receivedAt: number, now: number, revoked: ReadonlySet<string> = new Set()): InboxRow {
  return { shareId: snap.id, receivedAt, expiresAt: snap.expiresAt, status: shareStatus(snap, now, revoked), signalCount: snap.signals.length, scopes: snap.scopes };
}

/** 교수가 "정한 것"으로 제안할 수 있는 과목: 공유된 범위의 남은 전공기초·전공필수(학점 현황을 공유했을 때만) */
export function proposableCourses(snap: ShareSnapshot): { code: string; role: string }[] {
  if (!snap.credits) return [];
  const seen = new Set<string>();
  return snap.credits.slots.flatMap((s) => s.missingRequired.filter((c) => !seen.has(c) && seen.add(c)).map((code) => ({ code, role: s.role })));
}

/** 학생이 받아들인 제안 → 학생의 상담 기록 */
export function proposalToNote(p: Proposal, noteId: string): ConsultNote {
  return { id: noteId, date: p.date, place: p.place, topic: 'course-plan', fromAdvisor: true, decisions: p.decisions.map((d) => ({ id: d.id, text: d.text, done: false, todo: { due: null, link: d.link } })) };
}
