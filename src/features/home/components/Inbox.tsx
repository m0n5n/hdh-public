'use client';

// 알림함(/inbox, M-2): 곧 마감·상담 할 일·새 공지·비교과 모집·졸업 내비 경고·학기 시기. 읽음·안 읽음, 모두 읽음, 누르면 그 화면으로.
// 모으기와 읽음 계산은 lib/inbox(테스트 tests/inbox.test.ts), 문장은 ../viewModel.ts. 브라우저 푸시 알림은 만들지 않는다.
import { useState } from 'react';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Basis } from '@/features/demo/Basis';
import { Button, EmptyState, Segmented, SURFACE, Tag } from '@/components/ui';
import { PageHeader } from '@/components/page';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { Icon } from '@/components/icons';
import { hubActions } from '../store';
import { useHub } from '../useHub';
import { GuideLink } from '@/features/guide/components/GuideLink';

const t = ko.inbox;

export function Inbox() {
  const { go, studentId } = useApp();
  const { inbox } = useHub();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const rows = filter === 'unread' ? inbox.rows.filter((r) => r.unread) : inbox.rows;
  return (
    <div className="lg:max-w-[760px]" data-tour="inbox">
      {/* D-016 P-5: "안 읽은 알림이 n개" 결론 카드는 아래 전환 "안 읽음 n"과 같은 숫자라 지웠다. 알림 카드 n장 → 면 하나 안의 한 줄 목록 */}
      <PageHeader
        title={t.title}
        sub={t.sub}
        primary={
          <Button kind="ghost" size="sm" icon="check" disabled={inbox.unread === 0} onClick={() => hubActions.markAllRead(studentId, inbox.rows.map((r) => r.id))}>
            {t.allRead}
          </Button>
        }
      />
      <p className="sr-only">{inbox.lead}</p>
      <div className="mb-4 max-w-xs" data-main-content>
        <Segmented
          label={t.title}
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: `${t.filter.all} ${inbox.rows.length}` },
            { id: 'unread', label: `${t.filter.unread} ${inbox.unread}` },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState art={ILLUSTRATION_SLOT.inboxEmpty} guide={<GuideLink chapter="start" />} title={t.empty} />
      ) : (
        <ul className={`rounded-card ${SURFACE[1]}`}>
          {rows.map((r) => (
            <li key={r.id} className="flex items-stretch gap-1 border-b border-line-soft last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  hubActions.markRead(studentId, r.id);
                  go(r.to);
                }}
                className="hdh-press flex min-h-[64px] min-w-0 flex-1 items-start gap-2 rounded-box px-4 py-2 text-left"
              >
                <span aria-hidden className={`mt-2 h-2 w-2 flex-none rounded-full ${r.unread ? 'bg-blue' : 'bg-transparent'}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1">
                    <span className="text-caption font-bold text-muted">{r.kindLabel}</span>
                    {r.unread && <span className="sr-only">{t.unread}</span>}
                  </span>
                  <span className={`block text-body ${r.unread ? 'font-bold text-ink' : 'font-semibold text-muted'}`}>{r.title}</span>
                  <span className="mt-1 inline-flex">
                    <Tag tone={r.urgent ? 'warn' : r.deadline ? 'blue' : 'gray'} icon={r.deadline ? 'calendar' : 'info'}>
                      {r.when}
                    </Tag>
                  </span>
                </span>
                <Icon name="chevron-right" className="mt-2 text-blue" />
              </button>
              <button
                type="button"
                onClick={() => (r.unread ? hubActions.markRead(studentId, r.id) : hubActions.markUnread(studentId, r.id))}
                className="hdh-press min-h-[44px] flex-none border-l border-line-soft px-2 text-small font-bold text-blue"
              >
                {r.unread ? t.markRead : t.markUnread}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Basis>{t.basis}</Basis>
    </div>
  );
}
