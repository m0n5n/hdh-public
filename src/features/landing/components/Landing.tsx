'use client';

// 로그인 전 첫 화면(/). AN-4: 말로 설명하지 않고 바로 고르게 한다.
// ① 첫 장면: 왼쪽 제목 · 한 줄 · 단추 둘(체험 학생은 작은 글자 링크), 오른쪽 트랙 두 개 고르기 카드(./PairCard.tsx, 값은 빌드 때 센 표)
// ② "남은 학기가 이렇게 채워져요" 학기 복도 한 줄(체험 학생의 실제 계획) ③ 강점 셋. 그 아래는 전체 틀의 바닥.
// 기능 카드 다섯 · 숫자 띠 · 자주 묻는 질문은 ./Sections.tsx로 옮겨 소개와 사용법에서 쓴다.
// 학기 복도는 계산 모듈을 쓰므로 따로 불러온다(next/dynamic, node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md).
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { startTransition, useEffect, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Magnet } from '@/components/depth';
import { AuroraBackdrop } from '@/components/site';
import { useApp } from '@/features/demo/appContext';
import type { PairTable } from '../pairs';
import { PairCard } from './PairCard';

const l = ko.landing;

const Corridor = dynamic(() => import('./Fragments').then((m) => m.Corridor), { ssr: false, loading: () => <div className="min-h-[60vh]" role="status" aria-label={l.corridor.loading} /> });

/** 첫 장면: 한 문장 + 단추 둘, 오른쪽(PC) · 아래(휴대폰)에 트랙 두 개 고르기 */
function Hero({ pairs }: { pairs: PairTable }) {
  const { go, me, signIn } = useApp();
  return (
    <section aria-labelledby="landing-promise" data-landing-hero data-contest-hero data-tour="landing-hero" className="hdh-bleed relative -mt-6 overflow-hidden bg-wash-to lg:-mt-8 lg:flex lg:min-h-[calc(100svh-72px)] lg:items-center">
      <AuroraBackdrop />
      <div className="relative mx-auto grid w-full max-w-wide items-center gap-8 pb-10 pt-8 lg:grid-cols-2 lg:gap-12 lg:py-12">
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
        <div className="mx-auto w-full min-w-0 max-w-[600px]">
          <PairCard table={pairs} />
        </div>
      </div>
    </section>
  );
}

/** 학기 복도(AD-1): 한 줄 제목과 카드 한 줄 */
function CorridorScene() {
  return (
    <section aria-labelledby="landing-corridor" className="hdh-bleed hdh-wash hdh-scene" data-scene="corridor">
      <div className="mx-auto max-w-wide">
        <h2 id="landing-corridor" className="font-display text-heading text-deep">
          {l.corridor.title}
        </h2>
        <p className="mt-1 text-caption text-muted">{l.corridor.lead}</p>
        {/* 화면에 들어오기 전에도 그린다(키보드로 내려갈 때 카드를 건너뛰지 않게). 켜짐 연출은 Corridor가 스스로 본다 */}
        <div className="mt-4">
          <Corridor />
        </div>
      </div>
    </section>
  );
}

/** 강점 셋(AN-4) */
function Strengths({ pairs }: { pairs: PairTable }) {
  return (
    <section aria-label={l.strengthsLabel} className="hdh-bleed bg-page py-10 lg:py-12" data-scene="strengths">
      <ul className="mx-auto grid max-w-wide gap-6 lg:grid-cols-3 lg:gap-10" data-strengths>
        {l.strengths(pairs.tracks.length, pairs.count).map((s) => (
          <li key={s.title}>
            <h2 className="text-section text-deep">{s.title}</h2>
            <p className="mt-1 text-body text-ink">{s.line}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 한가해진 다음 true(AA 성능). 첫 장면(약속 문장·버튼)을 먼저 그려 누를 수 있게 하고, 아래 구역은 그 뒤에 나눠 그린다(startTransition: 입력이 오면 양보).
 * 스크롤·터치·키 입력이 먼저 오면 바로 그린다
 */
function useWhenIdle(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on) return;
    const go = () => startTransition(() => setOn(true));
    const events = ['scroll', 'pointerdown', 'touchstart', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, go, { once: true, passive: true });
    const idle = typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(go, { timeout: 2000 }) : null;
    const timer = idle === null ? window.setTimeout(go, 300) : null;
    return () => {
      for (const e of events) window.removeEventListener(e, go);
      if (idle !== null) window.cancelIdleCallback(idle);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [on]);
  return on;
}

export function Landing({ pairs }: { pairs: PairTable }) {
  const rest = useWhenIdle();
  return (
    <div data-landing>
      <Hero pairs={pairs} />
      {rest ? (
        <>
          <CorridorScene />
          <Strengths pairs={pairs} />
        </>
      ) : (
        // 아래 구역이 그려질 자리(바닥이 첫 장면 바로 아래에 비쳤다가 밀려나지 않게)
        <div aria-hidden className="min-h-[70vh]" data-landing-rest-slot />
      )}
    </div>
  );
}
