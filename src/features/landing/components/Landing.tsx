'use client';

// 로그인 전 첫 화면(/). 첫 장면의 단추는 둘(내 로드맵 짜기 · 진로·트랙 골라보기, D-080), 그 아래로 웹사이트처럼 이어진다(Below.tsx, D-086).
// 이 화면은 계산 모듈도 교육과정 자료도 받지 않는다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { AuroraBackdrop } from '@/components/site';
import { useApp } from '@/features/demo/appContext';
import { RoadmapArt } from './RoadmapArt';
import { LANDING_BUTTONS, LANDING_LEAD, LANDING_MAIN, LANDING_SECOND, LANDING_TITLE } from './shape';
import type { LandingStats } from '../stats';

// 불러오는 동안 바닥이 올라왔다가 밀리지 않게 자리를 둔다
const Below = dynamic(() => import('./Below').then((m) => m.Below), { ssr: false, loading: () => <div aria-hidden className="min-h-[100svh]" /> });

const l = ko.landing;

export function Landing({ stats }: { stats?: LandingStats }) {
  const { me, signIn } = useApp();
  return (
    <div data-landing>
      <section aria-labelledby="landing-promise" data-landing-hero data-contest-hero data-tour="landing-hero" className="hdh-bleed hdh-landing-stage relative -mt-6 overflow-hidden bg-wash-to lg:-mt-8">
        <AuroraBackdrop />
        <div className="relative mx-auto grid w-full max-w-wide items-center gap-8 lg:grid-cols-2 lg:gap-12">
          <div className="min-w-0 text-center lg:text-left">
            <h1 id="landing-promise" className={LANDING_TITLE}>
              {ko.contestDesign.title} <span className="text-blue">HDH</span>
            </h1>
            <p className={LANDING_LEAD}>{l.promise}</p>
            <div className={LANDING_BUTTONS}>
              {/* 내 정보가 있으면 이어서 보기(D-077) */}
              {me ? (
                <button type="button" onClick={() => signIn('me')} className={LANDING_MAIN}>
                  {l.resume}
                  <Icon name="chevron-right" size={20} />
                </button>
              ) : (
                <Link href="/input" className={LANDING_MAIN}>
                  {l.findPair}
                  <Icon name="chevron-right" size={20} />
                </Link>
              )}
              <Link href="/explore" className={LANDING_SECOND} data-landing-pairs>
                {l.pairs}
              </Link>
            </div>
          </div>
          <div className="hdh-landing-art mx-auto w-full min-w-0 max-w-[560px] rounded-panel bg-card lg:max-w-none" data-hero-art>
            <RoadmapArt animate label={l.art.label} />
          </div>
        </div>
      </section>
      <Below stats={stats} />
    </div>
  );
}
