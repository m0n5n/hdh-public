'use client';

// 체험 모드의 상담 연결 상태: 학생별 상담 기록·만든 공유·고친 질문·교수 추천 표시, 교수님 화면의 받은 카드와 보낸 제안.
// 브라우저 저장소(localStorage)에만 둔다. 로그인 서비스에서는 같은 모양을 consult_shares·consult_notes·consult_proposals 표에
// 저장한다(features/consult/remote.ts, supabase/migrations/*_consult_connect.sql).
// 교수님 화면 체험과 학생 화면이 같은 브라우저를 쓰므로, 교수가 보낸 제안은 여기를 거쳐 학생 화면에 보인다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { ConsultNoteSchema, ProposalSchema, SHARE_SCOPES, TopicIdSchema, type ConsultNote, type Proposal, type ShareScope, type TopicId } from '@/lib/consult';
import type { ChangeRequest } from '@/lib/change';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';

const KEY = 'hdh-consult-v1';

const ShareRecordSchema = z.object({ id: z.string(), createdAt: z.number(), expiresAt: z.number(), scopes: z.array(z.enum(SHARE_SCOPES)), revoked: z.boolean(), url: z.string() });
export type ShareRecord = z.infer<typeof ShareRecordSchema>;

const StudentSchema = z.object({
  notes: z.array(ConsultNoteSchema).default([]),
  shares: z.array(ShareRecordSchema).default([]),
  /** 고친 질문(숫자는 위험 신호 순번). null이면 미리 정한 질문 */
  questions: z.array(z.union([z.number(), z.string()])).nullable().default(null),
  /** 학생이 받아들인 "교수 추천" 표시 */
  recommended: z.array(z.object({ term: z.number(), code: z.string() })).default([]),
  /** 받아들인 제안 id */
  accepted: z.array(z.string()).default([]),
  /** "만약에" 비교함에서 붙인 판 요약(붙인 때의 숫자, 화면 문구로 만든 값) */
  compare: z.array(z.object({ name: z.string(), graduation: z.string(), remaining: z.string(), outcome: z.string() })).max(3).nullable().default(null),
});
export type StudentConsult = z.infer<typeof StudentSchema>;

const SavedSchema = z.object({
  students: z.record(z.string(), StudentSchema).default({}),
  advisor: z
    .object({
      inbox: z.array(z.object({ shareId: z.string(), receivedAt: z.number(), fragment: z.string() })).default([]),
      proposals: z.array(ProposalSchema.extend({ id: z.string() })).default([]),
    })
    .default({ inbox: [], proposals: [] }),
  focusTopic: TopicIdSchema.nullable().default(null),
  /** 트랙 바꾸면? 화면에서 "상담 준비"를 눌렀을 때 보던 바꾸기 */
  change: z.unknown().nullable().default(null),
});
export type ConsultSaved = z.infer<typeof SavedSchema>;

const EMPTY_STUDENT: StudentConsult = { notes: [], shares: [], questions: null, recommended: [], accepted: [], compare: null };
const empty = (): ConsultSaved => SavedSchema.parse({});

let state: ConsultSaved | null = null;
const listeners = new Set<() => void>();

function read(): ConsultSaved {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? SavedSchema.parse(JSON.parse(raw)) : empty();
  } catch {
    state = empty();
  }
  return state;
}

function write(next: ConsultSaved) {
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장할 수 없는 환경(사생활 보호 모드 등)에서는 화면 안에서만 유지한다.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
onOtherTab([KEY], () => {
  state = null;
  listeners.forEach((l) => l());
});
const SERVER = empty();

export function useConsultStore(): ConsultSaved {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

const update = (fn: (s: ConsultSaved) => ConsultSaved) => write(fn(read()));
const updateStudent = (id: string, fn: (s: StudentConsult) => StudentConsult) => update((s) => ({ ...s, students: { ...s.students, [id]: fn(s.students[id] ?? EMPTY_STUDENT) } }));

export const studentOf = (s: ConsultSaved, id: string): StudentConsult => s.students[id] ?? EMPTY_STUDENT;
/** 학생들이 끈 공유 id(체험 모드에서 같은 브라우저로 연 화면에 바로 반영) */
export const revokedIds = (s: ConsultSaved): Set<string> => new Set(Object.values(s.students).flatMap((x) => x.shares.filter((r) => r.revoked).map((r) => r.id)));

export const consultActions = {
  focus: (topic: TopicId | null) => update((s) => ({ ...s, focusTopic: topic })),
  setChange: (c: ChangeRequest | null) => update((s) => ({ ...s, change: c })),
  setQuestions: (id: string, q: (number | string)[] | null) => updateStudent(id, (s) => ({ ...s, questions: q })),
  addShare: (id: string, r: ShareRecord) => updateStudent(id, (s) => ({ ...s, shares: [r, ...s.shares].slice(0, 20) })),
  revokeShare: (id: string, shareId: string) => updateStudent(id, (s) => ({ ...s, shares: s.shares.map((r) => (r.id === shareId ? { ...r, revoked: true } : r)) })),
  saveNote: (id: string, note: ConsultNote) => updateStudent(id, (s) => ({ ...s, notes: [ConsultNoteSchema.parse(note), ...s.notes.filter((n) => n.id !== note.id)] })),
  updateNote: (id: string, noteId: string, fn: (n: ConsultNote) => ConsultNote) => updateStudent(id, (s) => ({ ...s, notes: s.notes.map((n) => (n.id === noteId ? ConsultNoteSchema.parse(fn(n)) : n)) })),
  recommend: (id: string, mark: { term: number; code: string }) =>
    updateStudent(id, (s) => ({ ...s, recommended: s.recommended.some((m) => m.term === mark.term && m.code === mark.code) ? s.recommended : [...s.recommended, mark] })),
  attachCompare: (id: string, briefs: NonNullable<StudentConsult['compare']>) => updateStudent(id, (s) => ({ ...s, compare: briefs.slice(0, 3) })),
  detachCompare: (id: string) => updateStudent(id, (s) => ({ ...s, compare: null })),
  accept: (id: string, proposalId: string) => updateStudent(id, (s) => ({ ...s, accepted: [...s.accepted, proposalId] })),
  keep: (shareId: string, fragment: string, now: number) =>
    update((s) => (s.advisor.inbox.some((x) => x.shareId === shareId) ? s : { ...s, advisor: { ...s.advisor, inbox: [{ shareId, fragment, receivedAt: now }, ...s.advisor.inbox] } })),
  propose: (p: Proposal & { id: string }) => update((s) => ({ ...s, advisor: { ...s.advisor, proposals: [ProposalSchema.extend({ id: z.string() }).parse(p), ...s.advisor.proposals] } })),
  reset: () => write(empty()),
};

export type { ShareScope };
