// 첫 화면(/) 약속 한 문장(Pretendard, 굵기 800)이 쓰는 글꼴 조각(T-4 성능, D-022에서 서체를 Pretendard 하나로 바꾸며 조각도 바꿈).
// 서버 HTML의 약속 문장(components/LandingBoot.tsx) 바로 앞에 <link rel="preload">로 넣어 글꼴을 기다리느라 약속 문장이 늦게 그려지지 않게 한다.
// (첫 화면 본문은 브라우저에서만 그려서, 페이지에서 ReactDOM preload를 불러도 서버 HTML에 나오지 않았다)
// 조각 번호는 지금 문장(ko.landing.promise)의 글자가 든 조각이다(src/styles/fonts.css unicode-range). 문장이 바뀌면 tests/landing-fonts.test.ts가 알려 준다
export const PROMISE_FONT_SPLITS = [81, 83, 89, 90, 91] as const;
export const promiseFontUrl = (n: number) => `/fonts/pretendard/PretendardVariable.subset.${n}.woff2`;
