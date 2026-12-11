'use client';

// 공유받은 상담 카드(/consult/view#…): 주소 # 뒤의 요약판을 풀어 읽기 전용으로 보인다. 만료·취소면 내용을 보이지 않는다.
import { useEffect, useMemo, useState } from 'react';
import { decodeShare, shareStatus, type ShareSnapshot } from '@/lib/consult';
import { ko } from '@/content/ko';
import { Button, Card, EmptyState, PageTitle, Tag } from '@/components/ui';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { buildCardViewModel } from '../viewModel';
import { consultData } from '../useConsult';
import { consultActions, revokedIds, useConsultStore } from '../store';
import { nowMs } from '../time';
import { CardView } from './CardView';

type Loaded = { state: 'loading' } | { state: 'empty' } | { state: 'broken' } | { state: 'ok'; snapshot: ShareSnapshot; fragment: string };

/** 주소 # 뒤의 공유 요약판을 읽는다(바뀌면 다시 읽는다) */
export function useFragmentShare(): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  useEffect(() => {
    let alive = true;
    const read = async () => {
      const fragment = window.location.hash.replace(/^#/, '');
      const r = await decodeShare(fragment);
      if (!alive) return;
      setLoaded(r.ok ? { state: 'ok', snapshot: r.snapshot, fragment } : { state: r.reason });
    };
    void read();
    window.addEventListener('hashchange', read);
    return () => {
      alive = false;
      window.removeEventListener('hashchange', read);
    };
  }, []);
  return loaded;
}

const dateText = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
};

export function ShareView() {
  const loaded = useFragmentShare();
  const saved = useConsultStore();
  const { role, signInAdvisor, go, showToast } = useApp();
  const c = ko.consult;
  const snap = loaded.state === 'ok' ? loaded.snapshot : null;
  const status = snap ? shareStatus(snap, nowMs(), revokedIds(saved)) : null;
  const vm = useMemo(() => (snap && status === 'ok' ? buildCardViewModel(cur, consultData, snap) : null), [snap, status]);
  const kept = snap ? saved.advisor.inbox.some((x) => x.shareId === snap.id) : false;

  if (loaded.state === 'loading') return <PageTitle title={c.viewTitle} />;
  if (loaded.state === 'empty') return <EmptyState art="chat" title={c.viewEmpty} text={c.viewEmptySub} />;
  if (loaded.state === 'broken' || !snap) return <EmptyState icon="alert" title={c.viewBroken} text={c.viewBrokenSub} />;
  if (status === 'expired') return <EmptyState icon="alert" title={c.viewExpired} text={c.viewExpiredSub} />;
  if (status === 'revoked') return <EmptyState icon="alert" title={c.viewRevoked} text={c.viewRevokedSub} />;

  const keep = () => {
    if (loaded.state !== 'ok') return;
    consultActions.keep(snap.id, loaded.fragment, nowMs());
    showToast(c.kept);
    if (role === 'advisor') go('advisor');
    else signInAdvisor('/advisor');
  };
  return (
    <div className="lg:max-w-[760px]">
      <PageTitle title={c.viewTitle} sub={c.viewSub} right={<Tag tone="warn">{c.viewExpires(dateText(snap.expiresAt))}</Tag>} />
      <Card>{vm && <CardView vm={vm} />}</Card>
      <div className="no-print mt-4 flex flex-wrap gap-2">
        {kept ? (
          <Button kind="secondary" onClick={() => (role === 'advisor' ? go('advisor') : signInAdvisor('/advisor'))}>
            {c.kept}
          </Button>
        ) : (
          <Button onClick={keep}>{role === 'advisor' ? c.keep : c.keepAsAdvisor}</Button>
        )}
      </div>
    </div>
  );
}
