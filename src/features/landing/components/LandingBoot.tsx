'use client';

// 첫 화면(/) 서버 HTML의 약속 한 문장(T-4 성능). 체험 모드 화면은 브라우저 저장소를 읽어야 해서 자바스크립트가 다 돈 뒤에 그려진다
// (features/demo/Shell.tsx ClientOnly). 그동안 로그인 전 첫 화면의 맨 위(약속 한 문장 + 버튼 두 개)를 서버 HTML로 먼저 보여 준다.
// 버튼은 링크라 자바스크립트가 돌기 전에 눌러도 그 화면으로 간다. 자리·글자 크기·칸 폭(PC: 두 칸 가운데 왼쪽 칸 = 50% − 간격 절반, AA)은 Landing.tsx의 Hero와 같다(W-2: 두 톤 큰 문장, 알약 버튼 "내 트랙 조합 찾기" + 글자 버튼 "내 성적표로 시작" + 작은 글자 링크 "체험 학생으로 둘러보기").
// 이미 학생으로 들어가 있거나(저장한 세션) 주소 끝에 #학생이 있으면, 그리기 전에 아래 짧은 스크립트가 이 부분을 숨기고 "화면을 준비하고 있어요"를 보인다
// (첫 화면이 아닌 홈이 잠깐 비치지 않게. node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md).
import { ko } from '@/content/ko';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { PROMISE_FONT_SPLITS, promiseFontUrl } from '../fonts';

const l = ko.landing;

/** 그리기 전에 도는 스크립트: 학생으로 들어가 있으면 html에 data-boot="app"(globals.css가 첫 화면 약속을 숨긴다) */
export const BOOT_SCRIPT = `try{var h=location.hash.replace(/^#\\/?/,'').split('/')[0];var s=JSON.parse(localStorage.getItem('hdh-demo-v1')||'null');if(h||(s&&s.session&&s.session.signedIn))document.documentElement.setAttribute('data-boot','app')}catch(e){}`;

export function LandingBoot() {
  return (
    <section aria-labelledby="landing-promise-boot" data-boot-landing className="pb-12 pt-2 text-center lg:max-w-[calc(50%-1rem)] lg:py-24 lg:text-left">
      {PROMISE_FONT_SPLITS.map((n) => (
        <link key={n} rel="preload" as="font" type="font/woff2" href={promiseFontUrl(n)} crossOrigin="" />
      ))}
      <h1 id="landing-promise-boot" className="font-display text-scene">
        {ko.contestDesign.title} <span className="text-blue">HDH</span>
      </h1>
      <p className="mx-auto mt-5 max-w-read text-lead text-ink lg:mx-0">{ko.contestDesign.intro}</p>
      <div className="mt-8 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row sm:justify-center lg:justify-start">
        <Link href="/explore" className="hdh-pill hdh-btn-primary inline-flex min-h-[56px] w-full items-center justify-center gap-1 px-8 text-body font-bold text-on-blue sm:w-auto">
          {l.findPair}
          <Icon name="chevron-right" size={20} />
        </Link>
        <Link href="/input" className="inline-flex min-h-[48px] items-center gap-1 text-body font-bold text-deep">
          {l.mine}
          <Icon name="arrow-right" size={20} />
        </Link>
      </div>
      <div className="mt-2 flex justify-center lg:justify-start">
        <Link href="/login" className="inline-flex min-h-[44px] items-center text-caption font-semibold text-muted underline underline-offset-4">
          {ko.contestDesign.demo}
        </Link>
      </div>
    </section>
  );
}
