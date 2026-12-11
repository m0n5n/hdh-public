// 로그인 서비스용 상담 연결 저장소(Supabase). 체험 모드는 store.ts(브라우저 저장소)를 쓰고, 이 파일은 아직 화면에 연결하지 않는다.
// 표와 함수는 supabase/migrations/20261127000000_consult_connect.sql에 있다(실제 데이터베이스에는 아직 적용하지 않음).
// supabase-js를 아직 설치하지 않아, 쓰는 부분만 담은 작은 모양(ConsultDb)으로 받는다. 설치하면 createClient()의 결과를 그대로 넘기면 된다.
import { ConsultNoteSchema, ProposalSchema, unpack, pack, type ConsultNote, type Proposal, type ShareSnapshot } from '../../lib/consult';
import { ko } from '../../content/ko';

type Result<T> = PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>;

/** 데이터베이스의 도배 제한(supabase/migrations/20261202100422_write_limits.sql)에 걸렸을 때의 오류 코드. PostgREST는 HTTP 429로 돌려준다 */
export const WRITE_LIMIT_CODE = 'PT429';

/** supabase-js 클라이언트에서 쓰는 부분만 */
export interface ConsultDb {
  rpc(fn: string, args: Record<string, unknown>): Result<unknown>;
  from(table: string): {
    insert(row: Record<string, unknown>): { select(cols: string): { single(): Result<Record<string, unknown>> } };
    update(patch: Record<string, unknown>): { eq(col: string, v: unknown): Result<unknown> };
    select(cols: string): { order(col: string, o: { ascending: boolean }): Result<Record<string, unknown>[]> };
  };
}

export class ConsultDbError extends Error {}
async function must<T>(r: Result<T>): Promise<T> {
  const { data, error } = await r;
  // 도배 제한에 걸리면 한 문장만 보여 준다
  if (error) throw new ConsultDbError(error.code === WRITE_LIMIT_CODE ? ko.ui.tryLater : error.message);
  return data as T;
}

/** 요약판에 이름·학번이 들어가지 않았는지 한 번 더 막는다(데이터베이스의 check와 같은 조건) */
export function assertNoIdentity(snapshot: unknown): void {
  const s = snapshot as Record<string, unknown> | null;
  const st = (s?.student ?? {}) as Record<string, unknown>;
  for (const k of ['name', 'studentNumber']) if (s && (k in s || k in st)) throw new ConsultDbError('공유 요약판에 이름·학번을 넣을 수 없어요');
}

/** 학생: 공유 만들기. 토큰은 데이터베이스가 만든다. 요약판은 pack()한 짧은 모양 대신 읽기 쉬운 객체로 저장한다 */
export async function createShare(db: ConsultDb, snap: ShareSnapshot): Promise<{ id: string; token: string }> {
  // 화면에서 만든 임시 id와 만든 시각은 데이터베이스 값(id, created_at)을 쓴다
  const rest: Partial<ShareSnapshot> = { ...snap };
  delete rest.id;
  delete rest.createdAt;
  assertNoIdentity(rest);
  const row = await must(db.from('consult_shares').insert({ scopes: snap.scopes, snapshot: rest, expires_at: new Date(snap.expiresAt).toISOString() }).select('id, token').single());
  return { id: String(row.id), token: String(row.token) };
}

/** 학생: 공유 끄기(다시 켜지 않는다) */
export async function revokeShare(db: ConsultDb, shareId: string, now: number): Promise<void> {
  await must(db.from('consult_shares').update({ revoked: true, revoked_at: new Date(now).toISOString() }).eq('id', shareId));
}

/** 링크를 연 사람: 토큰으로 한 건만. 만료·취소면 null */
export async function readShare(db: ConsultDb, token: string): Promise<ShareSnapshot | null> {
  const rows = (await must(db.rpc('read_consult_share', { p_token: token }))) as { share_id: string; snapshot: Omit<ShareSnapshot, 'id' | 'createdAt'>; created_at: string }[] | null;
  const r = rows?.[0];
  if (!r) return null;
  // 화면이 쓰는 모양으로 되돌린 뒤 같은 검사(unpack)를 거친다
  const snap = { ...r.snapshot, id: r.share_id.replace(/-/g, '').slice(0, 32), createdAt: Date.parse(r.created_at) } as ShareSnapshot;
  return unpack(pack(snap));
}

/** 지도교수: 보관 */
// 로그인 서비스용으로 남긴다(아직 화면에서 부르지 않음)
export async function keepShare(db: ConsultDb, token: string): Promise<string> {
  return String(await must(db.rpc('keep_consult_share', { p_token: token })));
}

/** 학생: 상담 기록 저장 */
export async function saveNote(db: ConsultDb, note: ConsultNote): Promise<void> {
  const n = ConsultNoteSchema.parse(note);
  await must(db.from('consult_notes').insert({ met_on: n.date, place: n.place, topic: n.topic, decisions: n.decisions, from_advisor: n.fromAdvisor }).select('id').single());
}

/** 지도교수: 보관한 카드에 제안 남기기 */
// 로그인 서비스용으로 남긴다(아직 화면에서 부르지 않음)
export async function sendProposal(db: ConsultDb, shareId: string, p: Proposal): Promise<void> {
  const v = ProposalSchema.parse(p);
  await must(db.from('consult_proposals').insert({ share_id: shareId, decisions: v.decisions, marks: v.marks }).select('id').single());
}
