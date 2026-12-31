'use client';

// 첫 화면(/) 서버 HTML의 약속 한 문장(T-4 성능). 체험 모드 화면은 브라우저 저장소를 읽어야 해서 자바스크립트가 다 돈 뒤에 그려진다
// (features/demo/Shell.tsx ClientOnly). 그동안 로그인 전 첫 화면의 맨 위(제목 + 단추 둘)를 서버 HTML로 먼저 보여 준다.
// 버튼은 링크라 자바스크립트가 돌기 전에 눌러도 그 화면으로 간다. 모양은 Landing.tsx와 같은 값(shape.ts)을 쓴다.
// 이미 학생으로 들어가 있거나(저장한 세션) 주소 끝에 #학생이 있으면, 그리기 전에 아래 짧은 스크립트가 이 부분을 숨기고 "화면을 준비하고 있어요"를 보인다
// (첫 화면이 아닌 홈이 잠깐 비치지 않게. node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md).
import { ko } from '@/content/ko';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { LANDING_BUTTONS, LANDING_LEAD, LANDING_MAIN, LANDING_SECOND, LANDING_TITLE } from './shape';
import { PROMISE_FONT_SPLITS, promiseFontUrl } from '../fonts';

const l = ko.landing;

/** 그리기 전에 도는 스크립트: 학생으로 들어가 있으면 html에 data-boot="app"(globals.css가 첫 화면 약속을 숨긴다) */
export const BOOT_SCRIPT = `try{var h=location.hash.replace(/^#\\/?/,'').split('/')[0];var s=JSON.parse(localStorage.getItem('hdh-demo-v1')||'null');if(h||(s&&s.session&&s.session.signedIn))document.documentElement.setAttribute('data-boot','app')}catch(e){}`;

export function LandingBoot() {
  return (
    <section aria-labelledby="landing-promise-boot" data-boot-landing data-contest-hero className="hdh-bleed hdh-landing-stage relative -mt-6 overflow-hidden bg-wash-to lg:-mt-8">
      {PROMISE_FONT_SPLITS.map((n) => (
        <link key={n} rel="preload" as="font" type="font/woff2" href={promiseFontUrl(n)} crossOrigin="" />
      ))}
      <div className="relative mx-auto grid w-full max-w-wide items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="min-w-0 text-center lg:text-left">
          <h1 id="landing-promise-boot" className={LANDING_TITLE}>
            {ko.contestDesign.title} <span className="text-blue">HDH</span>
          </h1>
          <p className={LANDING_LEAD}>{l.promise}</p>
          <div className={LANDING_BUTTONS}>
            <Link href="/input" className={LANDING_MAIN}>
              {l.findPair}
              <Icon name="chevron-right" size={20} />
            </Link>
            <Link href="/explore" className={LANDING_SECOND}>
              {l.pairs}
            </Link>
          </div>
        </div>
        {/* 그림이 들어올 자리(Landing.tsx data-hero-art) */}
        <div aria-hidden className="mx-auto aspect-[4/3] w-full max-w-[560px] lg:max-w-none" />
      </div>
    </section>
  );
}
