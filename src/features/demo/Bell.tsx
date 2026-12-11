'use client';

// 알림함 종: 안 읽은 수를 붙인다(머리 메뉴, ./SiteFrame.tsx가 로그인한 학생일 때만 따로 불러온다, T-4)
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { useUnreadCount } from '@/features/home/useHub';
import { badgeText } from '@/features/home/viewModel';
import { useApp } from './appContext';

/** 알림함 종: 안 읽은 수를 붙인다 */
export function Bell() {
  const { go, screen } = useApp();
  const unread = useUnreadCount();
  return (
    <button type="button" onClick={() => go('inbox')} aria-label={ko.inbox.bell(unread)} aria-current={screen === 'inbox' ? 'page' : undefined} className={`hdh-press relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-box ${screen === 'inbox' ? 'bg-tint text-blue' : 'text-ink'}`}>
      <Icon name="bell" size={24} />
      {unread > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-small font-bold tabular-nums text-on-blue">{badgeText(unread)}</span>}
    </button>
  );
}
