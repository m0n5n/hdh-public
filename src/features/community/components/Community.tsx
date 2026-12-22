'use client';

// 조합별 커뮤니티: 같은 제1·제2트랙 조합 학생끼리 보는 게시판(이름은 보이지 않음). 체험판은 가상 예시 글과 이 브라우저에 쓴 글만 보인다.
import { useState } from 'react';
import { ko } from '@/content/ko';
import { unitName } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { nowMs } from '@/features/consult/time';
import { Button, Card, FIELD, Note, PageTitle, Tag } from '@/components/ui';
import { Basis } from '@/features/demo/Basis';
import { comboKey } from '../examples';
import { communityActions, useCommunity } from '../store';
import { POST_MAX, REPLY_MAX, buildCommunityView } from '../viewModel';

const c = ko.community;
const TEXT_BUTTON = 'hdh-press min-h-[44px] px-2 font-semibold';

export function Community() {
  const { student, studentId, log, showToast } = useApp();
  const combo = comboKey(student.slots);
  const saved = useCommunity();
  // 쓴 때는 화면을 연 때와 글을 올린 때를 기준으로 센다(그리는 동안 시계를 읽지 않는다)
  const [now, setNow] = useState(nowMs);
  const view = buildCommunityView(saved, { combo, me: studentId, now });
  const [text, setText] = useState('');
  const [reply, setReply] = useState<Record<string, string>>({});
  const title = [unitName(student.slots.primary), unitName(student.slots.secondary)].filter(Boolean).join(' + ');
  return (
    <div className="lg:max-w-[820px]">
      <PageTitle title={c.title} sub={c.sub(title)} right={<Tag tone="warn">{c.sampleTag}</Tag>} />
      <Note tone="info">{c.note}</Note>
      <Card className="mt-4">
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={POST_MAX} rows={3} placeholder={c.placeholder} className="w-full rounded-box border border-field bg-card p-4 text-body text-ink" aria-label={c.write} />
        <div className="mt-2 flex justify-end">
          <Button
            disabled={!text.trim()}
            onClick={() => {
              const at = nowMs();
              communityActions.post(combo, studentId, text, at);
              setNow(at);
              setText('');
              log('community_post', { combo });
              showToast(c.posted);
            }}
          >
            {c.post}
          </Button>
        </div>
      </Card>
      <ul className="mt-4 space-y-2" aria-label={c.list}>
        {view.posts.map((p) => (
          <li key={p.id} data-community-post={p.example ? 'example' : 'mine'}>
            <Card>
              <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
                <span className="font-bold text-ink">{p.who}</span> · {p.when}
                {p.example && <Tag tone="gray">{c.sampleTag}</Tag>}
                {p.mine ? (
                  <button
                    type="button"
                    onClick={() => {
                      communityActions.remove(p.id);
                      showToast(c.removed);
                    }}
                    className={`ml-auto ${TEXT_BUTTON}`}
                  >
                    {c.remove}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      communityActions.hide(p.id);
                      showToast(c.reported);
                    }}
                    className={`ml-auto ${TEXT_BUTTON}`}
                  >
                    {c.report}
                  </button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-body">{p.body}</p>
              {p.replies.length > 0 && (
                <ul className="mt-2 space-y-1 border-l-2 border-tint pl-4">
                  {p.replies.map((r, i) => (
                    <li key={i} className="break-words text-caption text-ink">
                      <b>{r.who}</b> {r.body}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex gap-2">
                <input value={reply[p.id] ?? ''} onChange={(e) => setReply((x) => ({ ...x, [p.id]: e.target.value }))} maxLength={REPLY_MAX} placeholder={c.reply} className={`min-w-0 flex-1 ${FIELD}`} aria-label={c.reply} />
                <Button
                  kind="secondary"
                  disabled={!(reply[p.id] ?? '').trim()}
                  onClick={() => {
                    communityActions.reply(p.id, studentId, reply[p.id]);
                    setReply((x) => ({ ...x, [p.id]: '' }));
                  }}
                >
                  {c.addReply}
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {view.empty && <p className="text-caption text-muted">{view.empty}</p>}
      {view.hidden > 0 && (
        <button type="button" onClick={() => communityActions.showHidden(combo)} className={`mt-2 text-caption text-blue underline underline-offset-2 ${TEXT_BUTTON}`}>
          {c.showHidden(view.hidden)}
        </button>
      )}
      <Basis>{c.basis}</Basis>
    </div>
  );
}
