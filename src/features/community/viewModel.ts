// 조합별 커뮤니티 화면 값: 가상 예시 글과 이 브라우저에 쓴 글을 한 목록으로. 글을 저장하는 일은 ./store.ts, 문장은 content/ko.ts.
import { ko } from '../../content/ko';
import { COMMUNITY_EXAMPLES } from './examples';

export interface MyPost {
  id: string;
  combo: string;
  /** 쓴 체험 학생(또는 내 정보 'me') */
  by: string;
  body: string;
  /** 쓴 때(ms) */
  at: number;
}
export interface MyReply {
  postId: string;
  by: string;
  body: string;
}
export interface CommunityState {
  posts: MyPost[];
  replies: MyReply[];
  /** 신고해서 내 화면에서 가린 글 */
  hidden: string[];
}
export const EMPTY_COMMUNITY: CommunityState = { posts: [], replies: [], hidden: [] };

export const POST_MAX = 2000;
export const REPLY_MAX = 500;

export function addPost(s: CommunityState, p: Omit<MyPost, 'id'>): CommunityState {
  const body = p.body.trim().slice(0, POST_MAX);
  if (!body) return s;
  const last = Math.max(0, ...s.posts.map((x) => Number(x.id.slice(3)) || 0));
  return { ...s, posts: [{ ...p, body, id: `me-${last + 1}` }, ...s.posts] };
}
/** 글을 지우면 거기에 단 댓글도 지운다 */
export const removePost = (s: CommunityState, id: string): CommunityState => ({ posts: s.posts.filter((p) => p.id !== id), replies: s.replies.filter((r) => r.postId !== id), hidden: s.hidden.filter((h) => h !== id) });
export function addReply(s: CommunityState, r: MyReply): CommunityState {
  const body = r.body.trim().slice(0, REPLY_MAX);
  return body ? { ...s, replies: [...s.replies, { ...r, body }] } : s;
}
export const hidePost = (s: CommunityState, id: string): CommunityState => (s.hidden.includes(id) ? s : { ...s, hidden: [...s.hidden, id] });

const idsOf = (s: CommunityState, combo: string): string[] => [...s.posts.filter((p) => p.combo === combo).map((p) => p.id), ...(COMMUNITY_EXAMPLES[combo] ?? []).map((p) => p.id)];
/** 이 조합에서 가린 글을 다시 보인다 */
export function showHidden(s: CommunityState, combo: string): CommunityState {
  const ids = new Set(idsOf(s, combo));
  return { ...s, hidden: s.hidden.filter((h) => !ids.has(h)) };
}

export interface PostView {
  id: string;
  who: string;
  when: string;
  body: string;
  /** 내가 쓴 글(지울 수 있다) */
  mine: boolean;
  example: boolean;
  replies: { who: string; body: string }[];
}
export interface CommunityView {
  posts: PostView[];
  /** 이 조합에서 가린 글 수 */
  hidden: number;
  empty: string | null;
}

const MIN = 60_000;
/** 쓴 때 → "방금" · "n분 전" · "n시간 전" · "n일 전" */
export function agoText(at: number, now: number): string {
  const min = Math.max(0, Math.floor((now - at) / MIN));
  if (min < 1) return ko.community.justNow;
  if (min < 60) return ko.community.minutesAgo(min);
  if (min < 60 * 24) return ko.community.hoursAgo(Math.floor(min / 60));
  return ko.community.daysAgo(Math.floor(min / (60 * 24)));
}

export function buildCommunityView(state: CommunityState, opts: { combo: string; me: string; now: number }): CommunityView {
  const c = ko.community;
  const who = (by: string) => (by === opts.me ? c.me : c.anonymous);
  const mineReplies = (id: string) => state.replies.filter((r) => r.postId === id).map((r) => ({ who: who(r.by), body: r.body }));
  const all: PostView[] = [
    ...state.posts
      .filter((p) => p.combo === opts.combo)
      .map((p) => ({ id: p.id, who: who(p.by), when: agoText(p.at, opts.now), body: p.body, mine: p.by === opts.me, example: false, replies: mineReplies(p.id) })),
    ...(COMMUNITY_EXAMPLES[opts.combo] ?? []).map((p) => ({ id: p.id, who: c.anonymous, when: p.ago, body: p.body, mine: false, example: true, replies: [...p.replies.map((body) => ({ who: c.anonymous, body })), ...mineReplies(p.id)] })),
  ];
  const posts = all.filter((p) => !state.hidden.includes(p.id));
  return { posts, hidden: all.length - posts.length, empty: posts.length === 0 ? c.empty : null };
}
