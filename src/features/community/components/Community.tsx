'use client';

// 조합별 커뮤니티: 같은 제1·제2트랙 조합 학생끼리만 보이는 게시판(이름은 보이지 않음)
import { useState } from 'react';
import { COMMUNITY, unitName, type Post } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { Button, Card, FIELD, Note, PageTitle, Tag } from '@/components/ui';
import { Basis } from '@/features/demo/Basis';

export function Community() {
  const { student, log, showToast } = useApp();
  const key = `${student.slots.primary}${student.slots.secondary ? `+${student.slots.secondary}` : ''}`;
  const [posts, setPosts] = useState<Post[]>(COMMUNITY[key] ?? []);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Record<string, string>>({});
  const title = [unitName(student.slots.primary), unitName(student.slots.secondary)].filter(Boolean).join(' + ');
  return (
    <div className="lg:max-w-[820px]">
      <PageTitle title="조합별 커뮤니티" sub={`${title} 학생들만 보는 게시판`} right={<Tag>{`같은 조합 ${key.includes('+') ? 63 : 41}명`}</Tag>} />
      <Note tone="info">이름과 학번은 보이지 않아요. 같은 조합을 고른 학생만 들어올 수 있고, 부적절한 글은 센터가 숨겨요.</Note>
      <Card className="mt-4">
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} placeholder="수업, 과제, 수강신청, 진로 고민을 나눠 보세요" className="w-full rounded-box border border-field bg-card p-4 text-body text-ink" aria-label="글쓰기" />
        <div className="mt-2 flex justify-end">
          <Button
            disabled={!text.trim()}
            onClick={() => {
              setPosts((p) => [{ id: `me-${Date.now()}`, body: text.trim(), ago: '방금', replies: [], mine: true }, ...p]);
              setText('');
              log('community_post', { combo: key });
            }}
          >
            올리기
          </Button>
        </div>
      </Card>
      <div className="mt-4 space-y-2">
        {posts.map((p) => (
          <Card key={p.id}>
            <p className="flex items-center gap-2 text-caption text-muted">
              <span className="font-bold text-ink">{p.mine ? '나' : '익명'}</span> · {p.ago}
              <button onClick={() => showToast('신고를 보냈어요. 센터가 확인해요')} className="ml-auto min-h-[44px] px-2 font-semibold">
                신고
              </button>
            </p>
            <p className="mt-1 text-body">{p.body}</p>
            {p.replies.length > 0 && (
              <ul className="mt-2 space-y-1 border-l-2 border-tint pl-4">
                {p.replies.map((r, i) => (
                  <li key={i} className="text-caption text-ink">
                    <b>익명</b> {r}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex gap-2">
              <input value={reply[p.id] ?? ''} onChange={(e) => setReply((x) => ({ ...x, [p.id]: e.target.value }))} maxLength={500} placeholder="댓글" className={`min-w-0 flex-1 ${FIELD}`} aria-label="댓글" />
              <Button
                kind="secondary"
                disabled={!(reply[p.id] ?? '').trim()}
                onClick={() => {
                  setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, replies: [...x.replies, reply[p.id].trim()] } : x)));
                  setReply((x) => ({ ...x, [p.id]: '' }));
                }}
              >
                달기
              </Button>
            </div>
          </Card>
        ))}
        {posts.length === 0 && <p className="text-caption text-muted">아직 글이 없어요. 첫 글을 남겨 보세요.</p>}
      </div>
      <Basis>예시 글은 가상이에요</Basis>
    </div>
  );
}
