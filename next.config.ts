import type { NextConfig } from "next";
import { MERGED, MERGED_IDS, RETIRED, isMerged, isRetired, ownPathOf, type Destination } from "./src/features/demo/screens";

// 서비스 워커 등록 주소의 버전(M-6). 바뀌면 브라우저가 새 버전을 받는다. 비밀 값이 아니다(커밋 해시 또는 빌드 시각)
// 빌드 안의 여러 작업 프로세스가 같은 값을 쓰도록 처음 정한 값을 환경 변수(HDH_BUILD)에 남긴다(화면 묶음과 /version 값이 같아야 한다, T-4)
// Vercel에서는 VERCEL_GIT_COMMIT_SHA를 먼저 쓴다: 같은 커밋을 다시 배포해도 값이 같아 "새 버전" 알림이 뜨지 않는다(V-1)
const BUILD = process.env.HDH_BUILD ?? process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? process.env.GITHUB_SHA?.slice(0, 12) ?? Date.now().toString(36);
process.env.HDH_BUILD = BUILD;

// 보안 헤더(docs/decisions.md 32).
// 모든 화면이 빌드 때 만들어지는 정적 페이지라 요청마다 nonce를 넣을 수 없다. 그래서 Next.js 안내(node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md
// "Without Nonces")처럼 인라인 스크립트는 허용하되, 다른 사이트의 스크립트·이미지·전송·끼워 넣기를 막는다.
// 체험 모드는 성적을 브라우저에 저장하므로, 혹시 화면에 스크립트가 끼어들어도 바깥 주소로 보내지 못하게 하는 것이 목적이다.
// connect-src는 이 사이트만 연다. 앱이 아직 Supabase를 부르지 않고, *.supabase.co처럼 열면 누구나 만든 다른 프로젝트로도 보낼 수 있다.
// 로그인 서비스를 붙일 때는 우리 프로젝트 주소 하나만 더한다(https://<프로젝트>.supabase.co와 wss://<프로젝트>.supabase.co, 별표 없이).
const isDev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // 다른 사이트가 이 앱을 iframe으로 덮어씌워 누르게 하는 것(클릭재킹)을 막는다. frame-ancestors를 모르는 옛 브라우저용
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // 상담 카드 내용은 주소 # 뒤에 있어 원래 보내지지 않는다. 바깥 사이트로는 주소의 경로도 보내지 않는다
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // 쓰지 않는 기기 권한은 끈다(클립보드 복사는 쓰므로 막지 않는다)
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

// 합친 화면의 옛 주소(V-2, docs/decisions.md D-020): /requirements → /status?tab=requirements.
// 임시 이동(307)으로 둔다: 합치기를 되돌리면 이 줄만 지우면 된다. 주소 끝 #(바로가기·상담 카드)은 브라우저가 그대로 붙여 간다
export const mergedRedirects = MERGED_IDS.filter((id) => !isRetired(id)).map((id) => {
  const host = MERGED[id].screen;
  return { source: MERGED[id].oldPath, destination: `/${host}?tab=${id}`, permanent: false };
});

// 내린 기능(AN-4, docs/decisions.md 66)의 주소는 대신 여는 곳으로 넘긴다. 되살릴 때는 screens.ts RETIRED에서 한 줄을 지운다.
// 탭이던 기능은 옛 주소(/liberal-bingo)와 탭 주소(/status?tab=liberal-bingo)를 함께 넘긴다
export const retiredRedirects = (Object.entries(RETIRED) as [Destination, Destination][]).flatMap(([id, to]) => {
  const destination = ownPathOf(to);
  if (!isMerged(id)) return [{ source: ownPathOf(id), destination, permanent: false }];
  const host = MERGED[id].screen;
  return [
    { source: MERGED[id].oldPath, destination, permanent: false },
    { source: `/${host}`, has: [{ type: "query" as const, key: "tab", value: id }], destination: destination.includes("?") ? destination : `${destination}?tab=${to}`, permanent: false },
  ];
});

// AK-1 안내 하나로: 사용 가이드 9장(/guide)과 기능 한눈에(/help/features)는 사용법 한 장(/how-to-use)으로 넘긴다.
// 임시 이동(307): 되돌릴 때는 이 표만 지운다. 가이드 코드와 장면 자료(src/data/guide)는 그대로 둔다(시연 투어 /?tour=1이 쓴다)
export const howToRedirects = ["/guide", "/help/features"].map((source) => ({ source, destination: "/how-to-use", permanent: false }));

// D-036: 없앤 "수강 계획 비교 체험"의 옛 주소(/?demo=1)는 체험 학생 고르기(/login)로 넘긴다. 홈(/)의 다른 주소(/?tour=1 등)는 그대로다
export const demoRedirect = { source: "/", has: [{ type: "query" as const, key: "demo", value: "1" }], destination: "/login", permanent: false };

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_HDH_BUILD: BUILD },
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [...retiredRedirects, ...mergedRedirects, ...howToRedirects, demoRedirect];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
