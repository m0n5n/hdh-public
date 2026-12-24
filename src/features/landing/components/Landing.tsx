'use client';

// 로그인 전 첫 화면(/). AN-4(D-050): 예전 첫 화면처럼 그림 하나와 카드 네 장만.
// ① 첫 장면: 왼쪽 제목 · 한 줄 · 단추 둘(체험 학생은 작은 글자 링크), 오른쪽 흰 카드에 학기별 진로 로드맵 그림(./RoadmapArt.tsx)
// ② 그라데이션 아래에 반쯤 걸친 카드 네 장(누르면 그 기능이 바로 열린다) ③ 믿을 수 있는 까닭 한 줄. 그 아래는 전체 틀의 바닥.
// 기능 조각 · 숫자 띠 · 자주 묻는 질문은 소개와 사용법에 있다(./Sections.tsx). 이 화면은 계산 모듈도 교육과정 자료도 받지 않는다.
import Link from 'next/link';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Magnet } from '@/components/depth';
import { AuroraBackdrop } from '@/components/site';
import { useApp } from '@/features/demo/appContext';
import { pathOf } from '@/features/demo/screens';
import { LANDING_CARDS, LANDING_STUDENT } from '../features';
import type { LandingStats } from '../stats';
import { RoadmapArt } from './RoadmapArt';

const l = ko.landing;

/** 첫 장면: 한 문장 + 단추 둘, 오른쪽(PC) · 아래(휴대폰)에 로드맵 그림 */
function Hero() {
  const { go, me, signIn } = useApp();
  return (
    <section aria-labelledby="landing-promise" data-landing-hero data-contest-hero data-tour="landing-hero" className="hdh-bleed relative -mt-6 overflow-hidden bg-wash-to lg:-mt-8">
      <AuroraBackdrop />
      <div className="relative mx-auto grid w-full max-w-wide items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="min-w-0 text-center lg:text-left">
          <h1 id="landing-promise" className="font-display text-scene">
            {ko.contestDesign.title} <span className="text-blue">HDH</span>
          </h1>
          <p className="mx-auto mt-5 max-w-read text-lead text-ink lg:mx-0">{ko.contestDesign.intro}</p>
          <div className="mt-8 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row sm:justify-center lg:justify-start">
            <Magnet className="flex w-full sm:inline-flex sm:w-auto">
              <Link href="/explore" className="hdh-press hdh-pill hdh-btn-primary inline-flex min-h-[56px] w-full items-center justify-center gap-1 px-8 text-body font-bold text-on-blue sm:w-auto">
                {l.findPair}
                <Icon name="chevron-right" size={20} />
              </Link>
            </Magnet>
            <button type="button" onClick={() => (me ? signIn('me') : go('input'))} className="hdh-press inline-flex min-h-[48px] items-center gap-1 text-body font-bold text-deep underline-offset-4 hover:underline">
              {me ? l.resume : l.mine}
              <Icon name="arrow-right" size={20} />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 lg:justify-start">
            <Link href="/login" className="hdh-press inline-flex min-h-[44px] items-center text-caption font-semibold text-muted underline underline-offset-4">
              {ko.contestDesign.demo}
            </Link>
            {me && (
              <button type="button" onClick={() => go('input')} className="hdh-press inline-flex min-h-[44px] items-center text-caption font-semibold text-muted underline underline-offset-4">
                {ko.entry.reenter}
              </button>
            )}
          </div>
        </div>
        <div className="hdh-landing-art mx-auto w-full min-w-0 rounded-panel bg-card" data-hero-art>
          <h2 className="text-section text-deep">{l.art.title}</h2>
          <p className="border-b border-line-soft pb-3 text-caption text-muted">{l.art.line}</p>
          <RoadmapArt animate label={l.art.label} />
        </div>
      </div>
    </section>
  );
}

const CARD = 'hdh-press hdh-landing-card group flex h-full w-full flex-col rounded-card border border-line-soft bg-card text-left transition-colors hover:border-blue';

/** 카드 네 장. 학생 값이 있어야 열리는 화면은 내 정보가 있으면 내 것으로, 없으면 가상의 체험 학생으로 연다 */
function Cards() {
  const { me, signIn } = useApp();
  const open = (to: (typeof LANDING_CARDS)[number]['to']) => (me ? signIn('me', to) : signIn(LANDING_STUDENT, to, l.trial));
  return (
    <section aria-label={l.cardsLabel} className="hdh-landing-cards relative mx-auto max-w-wide" data-landing-cards>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {LANDING_CARDS.map((c) => {
          const text = l.cards[c.id];
          const body = (
            <>
              <h2 className="text-section text-blue">{text.title}</h2>
              <p className="mt-1 text-caption text-muted">{text.line}</p>
            </>
          );
          return (
            <li key={c.id}>
              {c.needsStudent ? (
                <button type="button" onClick={() => open(c.to)} className={CARD} data-landing-card={c.id}>
                  {body}
                </button>
              ) : (
                <Link href={pathOf(c.to)} className={CARD} data-landing-card={c.id}>
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Landing({ stats }: { stats: LandingStats }) {
  return (
    <div data-landing>
      <Hero />
      <Cards />
      <p className="mt-6 text-center text-caption tabular-nums text-muted" data-landing-proof>
        {l.proof(stats.tests, stats.sources)}
      </p>
    </div>
  );
}
