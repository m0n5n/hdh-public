'use client';

// "어디부터 볼까요?"(G-3): 체험 학생을 고른 직후 홈에서 한 번 뜨는 시트. 가이드 재생 목록 3장 또는 그냥 둘러보기.
import Link from 'next/link';
import { Sheet } from '@/components/sheet';
import { Illustration } from '@/components/illustrations/Isometric';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { useTourState } from '../coach/store';
import { closeWhereFirst, playlistHref, useWhereFirst } from '../entry';
import { playlistCards } from '../viewModel';

const t = ko.manual;

export function WhereFirst() {
  const pending = useWhereFirst();
  const tour = useTourState();
  const { signedIn, role, screen } = useApp();
  const open = pending && !tour.active && signedIn && role === 'student' && screen === 'home';
  if (!open) return null;
  return (
    <Sheet open onClose={closeWhereFirst} title={t.whereFirst} closeLabel={ko.ui.close}>
      <div className="space-y-3 p-4" data-where-first>
        <p className="text-body text-muted">{t.sub}</p>
        <ul className="space-y-2">
          {playlistCards().map((c) => (
            <li key={c.id}>
              <Link href={playlistHref(c.id)} onClick={closeWhereFirst} className="hdh-press flex min-h-[72px] items-center gap-3 rounded-card bg-band px-4 py-3 hover:bg-tint">
                <Illustration name={c.art} size={48} className="flex-none" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-bold text-deep">{c.title}</span>
                  <span className="block text-small tabular-nums text-muted">{c.meta}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" onClick={closeWhereFirst} className="hdh-press min-h-[48px] w-full rounded-pill border border-line bg-card text-body font-bold text-ink">
          {t.lookAround}
        </button>
      </div>
    </Sheet>
  );
}
