'use client';

// 사용 가이드(/guide, G-2): 맨 위 재생 목록 카드 3장 → 장 목록(PC 왼쪽 고정 목차, 휴대폰 가로 칩) + 가운데 재생기 + "직접 해 보기".
// 장을 끝까지 보면 틀 위에 "이 장에서 배운 것"과 다음 장 버튼이 뜨고, 본 장은 목차에 체크된다(브라우저 저장).
// 값은 ../viewModel.ts, 장면은 ../player, 실제 화면에서 따라 하기는 ../coach.
import { CallToAction, PillButton } from '@/components/site';
import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageTitle } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Illustration } from '@/components/illustrations/Isometric';
import { isReducedMotion } from '@/components/motion';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { markSeen, startCoach, useSeenChapters } from '../coach/store';
import { Player } from '../player/Player';
import { chapterOf } from '../scenes';
import { chapterLinks, guideToc, nextChapter, playlistCards, PLAYLISTS, type PlaylistId } from '../viewModel';

const t = ko.manual;

export function GuidePage() {
  const search = useSearchParams();
  const { go, isDept } = useApp();
  // 시험·녹화용: ?rate=20이면 20배 빠르게, ?auto=1이면 포스터 없이 바로 재생
  const rate = Math.min(50, Math.max(1, Number(search.get('rate')) || 1));
  const [at, setAt] = useState<{ id: string; auto: boolean; playlist: PlaylistId | null; n: number }>(() => {
    // ?list=first처럼 재생 목록으로 들어오면(도움 첫 화면·"어디부터 볼까요?") 그 목록의 첫 장부터 바로 재생한다
    const list = PLAYLISTS.find((p) => p.id === search.get('list'));
    if (list) return { id: list.chapters[0], auto: true, playlist: list.id, n: 0 };
    return { id: chapterOf(search.get('c')).id, auto: search.get('auto') === '1', playlist: null, n: 0 };
  });
  const seen = useSeenChapters();
  const chapter = chapterOf(at.id);
  const toc = guideToc(chapter.id, seen);
  const cards = playlistCards();
  const next = nextChapter(chapter.id, at.playlist);
  const links = chapterLinks(chapter.id, isDept);
  const stage = useRef<HTMLDivElement>(null);

  const open = (id: string, playlist: PlaylistId | null, auto: boolean) => {
    setAt((a) => ({ id, auto, playlist, n: a.n + 1 }));
    if (auto) stage.current?.scrollIntoView({ block: 'start', behavior: isReducedMotion() ? 'auto' : 'smooth' });
  };
  const onDone = () => markSeen(chapter.id);

  return (
    <div data-guide-page>
      <PageTitle title={t.head} crumb={t.crumb} noBasis />
      <p className="sr-only">{t.sub}</p>

      {/* 재생 목록 카드 3장: 누르면 그 목록의 첫 장부터 이어서 재생 */}
      <section aria-label={t.playlistsLabel} className="mb-10 grid gap-4 md:grid-cols-3" data-guide-playlists>
        {cards.map((c) => (
          <button key={c.id} type="button" aria-pressed={at.playlist === c.id} onClick={() => open(c.first, c.id, true)} className={`hdh-lift flex min-h-[132px] items-center gap-4 rounded-panel p-5 text-left lg:p-6 ${at.playlist === c.id ? 'bg-deep text-on-blue' : 'bg-band text-ink'}`} data-guide-playlist={c.id}>
            <span className="min-w-0 flex-1">
              <span className={`block text-caption font-bold tabular-nums ${at.playlist === c.id ? 'text-on-blue' : 'text-blue'}`}>{c.meta}</span>
              <span className={`mt-1 block font-display text-section ${at.playlist === c.id ? 'text-on-blue' : 'text-deep'}`}>{c.title}</span>
              <span className="sr-only">{c.chapters.join(' → ')}</span>
            </span>
            <Illustration name={c.art} size={72} className="hidden flex-none sm:block md:hidden lg:block" />
          </button>
        ))}
      </section>

      <div ref={stage} className="scroll-mt-24 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-10">
        {/* 장 목록: PC는 왼쪽에 붙어 있는 목차, 휴대폰은 가로로 넘기는 칩 */}
        <nav aria-label={t.chapters} className="mb-4 lg:sticky lg:top-24 lg:mb-0" data-guide-toc>
          <p className="mb-2 text-caption font-semibold tabular-nums text-muted" aria-live="polite" data-guide-progress>
            {toc.progress}
          </p>
          <ol className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0">
            {toc.rows.map((r) => (
              <li key={r.id} className="flex-none lg:flex-auto">
                <button
                  type="button"
                  aria-current={r.current ? 'true' : undefined}
                  onClick={() => open(r.id, at.playlist, false)}
                  className={`hdh-press flex min-h-[44px] w-full items-center gap-2 rounded-pill border px-4 text-left text-caption font-bold lg:min-h-[56px] lg:rounded-box lg:border-0 lg:px-3 ${r.current ? 'border-deep bg-deep text-on-blue' : 'border-line bg-card text-ink lg:hover:bg-band'}`}
                  data-guide-chapter={r.id}
                  data-seen={r.seen ? '' : undefined}
                >
                  <span className={`flex w-6 flex-none items-center justify-center text-small tabular-nums ${r.seen ? (r.current ? 'text-on-blue' : 'text-success') : r.current ? 'text-on-blue' : 'text-muted'}`}>
                    {r.seen ? <Icon name="check" size={16} /> : r.number.replace('장', '')}
                  </span>
                  <span className="min-w-0 whitespace-nowrap lg:whitespace-normal">
                    {r.title}
                    {r.seen && <span className="sr-only"> · {t.seen}</span>}
                    <span className={`hidden text-small font-normal lg:block ${r.current ? 'text-on-blue' : 'text-muted'}`}>{r.meta}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0">
          <h2 className="font-display text-heading text-deep" data-guide-chapter-title>
            {t.chapter(toc.rows.findIndex((r) => r.current) + 1, chapter.title)}
          </h2>
          <div className="mt-4">
            <Player
              key={`${chapter.id}:${at.n}`}
              chapter={chapter}
              rate={rate}
              autoplay={at.auto}
              onDone={onDone}
              after={
                <div className="w-full max-w-[420px] text-left" data-guide-learned>
                  <h3 className="text-caption font-bold text-blue">{t.learned}</h3>
                  <ul className="mt-2 space-y-1">
                    {chapter.learned.map((l) => (
                      <li key={l} className="flex items-start gap-2 text-body font-semibold text-ink">
                        <Icon name="check" size={20} className="mt-0.5 flex-none text-success" />
                        {l}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 grid gap-2">
                    {next ? (
                      <button type="button" onClick={() => open(next, at.playlist, true)} className="hdh-lift hdh-btn-primary inline-flex min-h-[48px] items-center justify-center gap-1 rounded-pill px-5 text-body font-bold text-on-blue" data-guide-next>
                        {t.nextChapter(chapterOf(next).title)} <Icon name="chevron-right" size={16} />
                      </button>
                    ) : (
                      <p className="text-body font-bold text-deep">{t.lastChapter}</p>
                    )}
                    <button type="button" onClick={() => startCoach(chapter.id)} className="hdh-press inline-flex min-h-[48px] items-center justify-center rounded-pill border border-line bg-card px-5 text-body font-bold text-ink">
                      {t.tryIt}
                    </button>
                  </div>
                </div>
              }
            />
          </div>

          {/* 직접 해 보기(D-026 행동 유도 구역): 실제 화면으로 가서 누를 곳을 밝혀 준다 */}
          <CallToAction
            className="mt-6"
            tone="wash"
            as="h3"
            title={t.tryItTitle(chapter.title)}
            line={t.tryItSub}
            action={
              <PillButton onClick={() => startCoach(chapter.id)} data-guide-try="">
                {t.tryIt}
              </PillButton>
            }
          />

          {links.length > 0 && (
            <section aria-label={t.related} className="mt-8">
              <h3 className="text-caption font-bold text-muted">{t.related}</h3>
              <ul className="mt-2 grid gap-2 sm:grid-cols-3">
                {links.map((l) => (
                  <li key={l.key}>
                    <button type="button" onClick={() => go(l.screen)} className="hdh-press flex min-h-[64px] w-full flex-col justify-center rounded-card border border-line-soft bg-card px-4 py-2 text-left">
                      <span className="text-body font-bold text-ink">{l.name}</span>
                      <span className="text-small text-muted">{l.desc}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => go('help-features')} className="hdh-press mt-2 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
                {t.allFeatures} <Icon name="chevron-right" size={16} />
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
