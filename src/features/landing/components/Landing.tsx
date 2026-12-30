'use client';

// 로그인 전 첫 화면(/). D-080: 제목 한 줄과 단추 둘(내 로드맵 짜기 · 진로·트랙 골라보기)뿐이다. PC는 오른쪽에 글 없는 로드맵 그림이 함께 있다.
// 예전 카드 네 장의 기능은 로드맵을 연 뒤 메뉴와 로드맵 아래 부가 기능 카드에서, 시험 수 · 자료 수는 소개에서 본다.
// 체험 학생 · 소개 · 사용법은 바닥의 작은 줄(features/demo/SiteFrame.tsx LandingFooter). 이 화면은 계산 모듈도 교육과정 자료도 받지 않는다.
import Link from 'next/link';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { AuroraBackdrop } from '@/components/site';
import { useApp } from '@/features/demo/appContext';
import { RoadmapArt } from './RoadmapArt';
import { LANDING_BUTTONS, LANDING_MAIN, LANDING_SECOND, LANDING_TITLE } from './shape';

const l = ko.landing;

export function Landing() {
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
          <div className="hdh-landing-art mx-auto hidden w-full min-w-0 rounded-panel bg-card lg:block" data-hero-art>
            <RoadmapArt animate label={l.art.label} />
          </div>
        </div>
      </section>
    </div>
  );
}
