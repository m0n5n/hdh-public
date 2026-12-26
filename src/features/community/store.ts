'use client';

// 조합별 커뮤니티에 쓴 글 · 댓글 · 가린 글. 체험 모드에서는 이 브라우저에만 둔다(서버로 보내지 않는다).
// 정식 서비스의 표와 보안 규칙은 supabase/migrations/20261126000000_sharing_community_admin.sql
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';
import { EMPTY_COMMUNITY, addPost, addReply, hidePost, removePost, showHidden, type CommunityState } from './viewModel';

const KEY = 'hdh-community-v1';
const SavedSchema = z.object({
  posts: z.array(z.object({ id: z.string(), combo: z.string(), by: z.string(), body: z.string(), at: z.number() })),
  replies: z.array(z.object({ postId: z.string(), by: z.string(), body: z.string() })),
  hidden: z.array(z.string()),
});

let state: CommunityState | null = null;
const listeners = new Set<() => void>();

function read(): CommunityState {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? SavedSchema.parse(JSON.parse(raw)) : EMPTY_COMMUNITY;
  } catch {
    state = EMPTY_COMMUNITY;
  }
  return state;
}
function write(next: CommunityState) {
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장할 수 없는 환경에서는 이번 방문 동안만 유지한다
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

export const useCommunity = (): CommunityState => useSyncExternalStore(subscribe, read, () => EMPTY_COMMUNITY);

export const communityActions = {
  post: (combo: string, by: string, body: string, at: number) => write(addPost(read(), { combo, by, body, at })),
  remove: (id: string) => write(removePost(read(), id)),
  reply: (postId: string, by: string, body: string) => write(addReply(read(), { postId, by, body })),
  hide: (id: string) => write(hidePost(read(), id)),
  showHidden: (combo: string) => write(showHidden(read(), combo)),
};
