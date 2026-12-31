'use client';

// 체험 모드 전체 틀(D-017 홈페이지형): 위 가로 메뉴(펼침 메뉴, 휴대폰 ☰) · 경로·제목 · 본문(왼쪽 하위 메뉴) · 바닥. 아래 고정 막대는 없다.
// 머리·하위 메뉴·바닥 부품은 ./SiteFrame. 운영자는 운영 대시보드만. 화면 내용은 src/app/<화면>/page.tsx가 넣는다.
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ClientOnly } from '@/components/ClientOnly';
import { Button, EmptyState, LOGO, LoadingState, Skeleton } from '@/components/ui';
import { MotionRoot, motionMs } from '@/components/motion';
import { ko } from '@/content/ko';
import { useApp } from './appContext';
import { SiteBasisCtx, useSiteBasis, type SiteBasis } from './siteBasis';
import { LiteProvider, isLitePath, type Pending } from './LiteProvider';
import { hasJump, startsLite } from './boot';
import { SubNavContext } from '@/components/nav';
import { BottomTabs, SiteFooter, SiteHeader, SkipLink, TopButton, UtilityBar, WayTabsRow } from './SiteFrame';
import { Helpful } from '@/features/feedback/components/Helpful';
import { Coach } from '@/features/guide/coach/Coach';
import { PageInfoHost } from '@/components/pageInfo';
import { store } from '@/components/storage';
import { usePathname } from 'next/navigation';
import { BOOT_SCRIPT, LandingBoot } from '@/features/landing/components/LandingBoot';
import { loadHomeHub } from '@/features/home/loadHomeHub';
import { LanguageRuntime } from '@/features/app/LanguageSelect';
import { useSimpleView } from '@/features/app/simpleView';
import { hasThread } from '@/features/hub/thread';
import type { Destination } from './screens';
import { featureOfScreen } from '@/features/guide/features';
import { GuideLink } from '@/features/guide/components/GuideLink';

// 하나로 이어지는 길(D-082): 간단히 보기의 단계 줄과 화면 끝 "다음"
const ThreadBar = dynamic(() => import('@/features/hub/components/Thread').then((m) => m.ThreadBar), { ssr: false });
const NextStep = dynamic(() => import('@/features/hub/components/Thread').then((m) => m.NextStep), { ssr: false });

// 서비스 워커 · 새 버전 띠 · 오프라인 배너는 화면이 뜬 뒤에 받는다(처음 받는 JS 예산, scripts/perf-budget.mts). 평소에는 아무것도 그리지 않아 화면이 밀리지 않는다
const AppStatus = dynamic(() => import('@/features/app/AppStatus').then((m) => m.AppStatus), { ssr: false });

function Frame({ children }: { children: ReactNode }) {
  const { toast, screen, tab, admissionYear, go, role, signedIn } = useApp();
  const siteBasis = useSiteBasis();
  // ⓘ 시트 맨 위 한 줄: 이 화면이 무엇을 해 주는지(기능 목록 src/data/guide/features.json, G-1)
  const feature = featureOfScreen(tab);
  const [y, m, d] = siteBasis.updatedAt.split('-').map(Number);
  const headBasis = useMemo(() => ({ text: ko.ui.headBasis(Math.min(admissionYear, y), m, d), go: () => go('sources') }), [admissionYear, y, m, d, go]);
  // 길 안내는 두 겹(AC-2): 위 메뉴 한 줄(휴대폰은 아래 고정 탭) + 화면 제목 아래 탭 한 줄. 왼쪽 하위 메뉴는 없다
  const student_ = signedIn && role === 'student';
  // 글자 단계(D-024): 로그인 뒤 화면은 촘촘한 단계(tokens.css [data-density='compact']). 로그인 전 화면과 서비스 소개·사용 가이드는 웹사이트 단계 그대로
  // 처음 시작하기(D-077): 한 화면에 질문 하나만 보이게 위 메뉴 · 아래 탭 · 바닥 · 의견 단추를 그리지 않는다. 뒤로 가기는 질문 화면이 갖는다
  const starting = screen === 'input';
  const onThread = useSimpleView() && student_ && hasThread(screen);
  const compact = signedIn && !starting && screen !== 'about' && screen !== 'guide';
  return (
    <div className={`flex min-h-screen flex-col ${student_ && !starting ? 'max-lg:pb-[calc(56px+env(safe-area-inset-bottom))]' : ''}`} data-density={compact ? 'compact' : undefined} data-app-canvas={compact ? '' : undefined} data-bottom-tabs-on={student_ && !starting ? '' : undefined}>
      <MotionRoot />
      <SkipLink />
      {/* 새 버전 알림은 맨 위 얇은 띠(D-016 P-2). 오프라인 배너·홈 화면에 추가 안내는 제자리(fixed) */}
      <AppStatus />
      <LanguageRuntime />
      {!starting && <UtilityBar />}
      {!starting && <SiteHeader />}
      {/* 본문 높이는 적어도 화면 하나(W-3): 내용을 불러오는 동안 큰 바닥이 첫 화면에 올라왔다가 밀려나며 화면이 밀리지 않게(CLS) */}
      {/* 본문: 가운데 정렬 최대 폭 1200(좌우 여백 PC 32 · 휴대폰 16). 화면이 바뀌면 내용이 아래에서 8px 올라오며 나타난다 */}
      <main id="main" tabIndex={-1} key={screen} className={`mx-auto min-h-[100svh] w-full max-w-[1264px] flex-1 px-4 outline-none lg:px-8 ${starting ? '' : `hdh-page pb-12 lg:pb-16 ${onThread ? 'pt-3' : 'pt-6 lg:pt-8'}`}`}>
        <div>
          <div className="min-w-0">
            <SubNavContext.Provider value={student_ ? <WayTabsRow /> : null}>
              {/* 기준·출처(D-016 P-2): 화면 머리 ⓘ → 시트. 시트 맨 위는 학번 기준·갱신일과 자료 출처 링크 */}
              <PageInfoHost
                head={
                  <>
                  {feature && (
                    <p className="text-body text-ink" data-page-feature>
                      <b className="text-deep">{feature.name}</b> {feature.desc}
                    </p>
                  )}
                  {/* G-3: 이 화면을 어떻게 쓰는지 1분 가이드로(가이드 화면 자신은 뺀다) */}
                  {feature && screen !== 'guide' && <GuideLink chapter={feature.chapter} />}
                  <p className="flex flex-wrap items-center gap-x-2">
                    <span className="font-semibold tabular-nums">{headBasis.text}</span>
                    <Link href="/sources" className="inline-flex min-h-[44px] items-center font-semibold text-blue underline underline-offset-2">
                      {ko.trust.basisLink}
                    </Link>
                  </p>
                  </>
                }
              >
                {onThread && (
                  <div className="no-print mb-1 h-6">
                    <ThreadBar />
                  </div>
                )}
                {children}
              </PageInfoHost>
            </SubNavContext.Provider>
            {onThread && <NextStep here={(tab || screen) as Destination} />}
            {!starting && <Helpful />}
          </div>
        </div>
      </main>
      {/* 바닥(D-026): 로그인 전 화면(첫 화면·/about·/guide)은 짙은 남색 큰 바닥, 로그인 뒤 화면은 낮은 옅은 바닥 */}
      {!starting && (
        <>
          <SiteFooter basis={headBasis.text} tone={compact ? 'light' : 'night'} />
          <BottomTabs />
          <TopButton />
        </>
      )}
      <Toast text={toast} />
      <Coach />
      <FirstPaint />
    </div>
  );
}

const INTRO_KEY = 'hdh-intro-seen';

/**
 * 첫 그리기(D-014): 뼈대(Loading)를 위에 한 번 더 그려 겹쳐 사라지게 한다(base 200ms) — 뼈대에서 실제 내용으로 crossfade.
 * 맨 처음 방문(브라우저 저장소에 기록 없음)이면 대신 로고 마크가 한 번 그려지고(slow 400ms) 화면이 나타난다. 그 뒤에는 없다.
 * 움직임 줄이기면 아무것도 그리지 않는다. 저장이 막힌 브라우저는 로고 없이 crossfade만
 */
function FirstPaint() {
  const [mode, setMode] = useState<'intro' | 'fade' | null>(() => {
    if (motionMs('base') === 0) return null;
    try {
      return store.getItem(INTRO_KEY) === null ? 'intro' : 'fade';
    } catch {
      return 'fade';
    }
  });
  useEffect(() => {
    if (!mode) return;
    if (mode === 'intro') {
      try {
        store.setItem(INTRO_KEY, '1');
      } catch {
        // 저장이 막힌 브라우저: 다음에도 로고가 나올 수 있다
      }
    }
    const wait = mode === 'intro' ? motionMs('slow') + motionMs('base') : motionMs('base');
    const id = window.setTimeout(() => setMode(null), wait);
    return () => window.clearTimeout(id);
  }, [mode]);
  if (!mode) return null;
  if (mode === 'fade')
    return (
      <div aria-hidden className="hdh-crossfade-out pointer-events-none fixed inset-0 z-30">
        <Loading />
      </div>
    );
  return (
    <div aria-hidden className="hdh-intro-out pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-page">
      <svg viewBox="0 0 64 64" width="96" height="96">
        <rect x="1" y="1" width="62" height="62" rx="15" fill="none" className="hdh-logo-draw stroke-deep" strokeWidth="2" pathLength={1} />
        <g className="hdh-logo-fill">
          <rect width="64" height="64" rx="15" className="fill-deep" />
          <rect x="15" y="14" width="8.5" height="36" rx="4.25" className="fill-card" />
          <rect x="40.5" y="14" width="8.5" height="36" rx="4.25" className="fill-card" />
          <path d="M21 43 L28.46 28.46 L35.54 35.54 Z" className="fill-card" />
          <path d="M43 21 L28.46 28.46 L35.54 35.54 Z" className="fill-needle" />
          <circle cx="32" cy="32" r="2" className="fill-deep" />
        </g>
      </svg>
    </div>
  );
}

/** 알림: 아래에서 올라오고, 사라질 때 아래로 내려간다. 내려가는 동안 마지막 문장을 들고 있는다 */
function Toast({ text }: { text: string | null }) {
  const [last, setLast] = useState(text);
  if (text !== null && text !== last) setLast(text);
  const leaving = text === null && last !== null;
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => setLast(null), motionMs('fast'));
    return () => window.clearTimeout(id);
  }, [leaving]);
  return (
    <div role="status" aria-live="polite" className="no-print float-bottom pointer-events-none fixed inset-x-4 z-40 mx-auto max-w-[420px]">
      {last && (
        <p key={last} className={`${leaving ? 'hdh-toast-out' : 'hdh-toast-in'} rounded-box border border-ink bg-ink px-4 py-2 text-center text-caption font-semibold text-on-blue shadow-e3`}>
          {last}
        </p>
      )}
    </div>
  );
}

/** 서버에서는 뼈대만, 브라우저에서 체험 데이터(localStorage)를 읽은 뒤 화면을 그린다.
 *  boot(서버 HTML·첫 그리기)이고 첫 화면(/)이면 뼈대 자리에 로그인 전 첫 화면의 약속 한 문장을 먼저 그린다(T-4, features/landing LandingBoot) */
/** 불러오기가 이만큼 넘으면 "느린 연결" 안내와 다시 열기 단추를 보인다(AF-4) */
export const SLOW_LOADING_MS = 8000;

function useSlow(ms: number): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), ms);
    return () => window.clearTimeout(id);
  }, [ms]);
  return slow;
}

/** 처음 방문자 화면에서 체험을 시작했는데 받는 데 오래 걸릴 때: 지금 화면은 그대로 두고 아래에 한 줄(AF-4) */
function SlowStrip() {
  const slow = useSlow(SLOW_LOADING_MS);
  if (!slow) return null;
  return (
    <div role="status" data-loading-slow className="no-print fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-40 mx-auto flex w-fit max-w-[calc(100%-32px)] items-center gap-2 rounded-pill bg-deep px-4 text-caption font-semibold text-on-blue shadow-e2">
      <span className="py-2">{ko.ui.loadingSlow}</span>
      <button type="button" onClick={() => window.location.reload()} className="hdh-press inline-flex min-h-[44px] items-center px-2 font-bold underline underline-offset-2">
        {ko.ui.loadingReload}
      </button>
    </div>
  );
}

/** 전체 상태 묶음을 받지 못했을 때(오프라인 · 배포가 바뀐 직후): 오류 화면과 같은 모양 + 다시 해 보기 */
function LoadFailed({ retry }: { retry: () => void }) {
  return (
    <div className="min-h-screen bg-page" data-load-failed>
      <div className="mx-auto max-w-[420px] px-4 pt-16">
        <EmptyState icon="offline" title={ko.ui.loadFailTitle} text={ko.ui.loadFailText} action={<Button onClick={retry}>{ko.ui.retry}</Button>} />
      </div>
    </div>
  );
}

function Loading({ boot = false }: { boot?: boolean }) {
  const pathname = usePathname();
  const landing = boot && pathname === '/';
  const slow = useSlow(SLOW_LOADING_MS);
  return (
    <div className="min-h-screen bg-page" aria-label={landing ? undefined : ko.ui.loading}>
      {/* AA: 이 짧은 스크립트는 보이는 내용보다 앞에 둔다. 위 메뉴와 약속 문장 사이에 있으면 스타일을 기다리는 동안 위 메뉴만 먼저 그려져
          약속 문장(가장 큰 글자)이 한 박자 늦게 그려진다 */}
      {landing && <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />}
      {/* 처음 시작하기에는 위 메뉴가 없으니 뼈대에도 두지 않는다(잠깐 비쳤다가 사라지지 않게) */}
      {pathname !== '/input' && (
        <div className="border-b border-line bg-card">
          <div className="mx-auto flex h-16 max-w-[1264px] items-center gap-2 px-4 lg:px-8">
            {LOGO}
            <span className="text-section text-deep">HDH</span>
            {!landing && <Skeleton className="ml-auto h-8 w-24" />}
          </div>
        </div>
      )}
      {landing && (
        <div className="mx-auto w-full max-w-[1264px] px-4 pt-6 lg:px-8 lg:pt-8">
          <LandingBoot />
        </div>
      )}
      {/* D-018: 불러오는 중도 빈 화면·오류 화면과 같은 모양(작은 그림 + 한 문장) */}
      <div className="mx-auto max-w-[420px] px-4 pt-16" data-boot-loading={landing ? '' : undefined}>
        <LoadingState title={ko.ui.loadingText} text={slow ? ko.ui.loadingSlow : undefined} />
        {slow && (
          <p className="mt-2 text-center" data-loading-slow>
            <button type="button" onClick={() => window.location.reload()} className="hdh-press inline-flex min-h-[44px] items-center px-2 text-caption font-bold text-blue underline underline-offset-2">
              {ko.ui.loadingReload}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

/** 전체 체험 상태(교육과정 자료 · 계산)를 담은 묶음. 처음 방문자 화면에서는 받지 않는다(AF-1) */
type FullAppType = ComponentType<{ children: ReactNode; pending: Pending | null }>;
let fullApp: Promise<FullAppType> | null = null;
const loadFullApp = () =>
  (fullApp ??= import('./FullApp')
    .then((m) => m.FullApp)
    .catch((e: unknown) => {
      // 받지 못했으면 다음에 다시 받게 비운다(AF-4: 예전에는 뼈대만 계속 보였다)
      fullApp = null;
      throw e;
    }));

/**
 * 처음 방문자(로그인 전, 저장한 체험 상태 없음)가 첫 화면 · 서비스 소개를 열면 가벼운 상태(LiteProvider)로 그린다.
 * 체험을 시작하거나 다른 화면으로 가면 전체 상태를 불러와 바꾼다. 불러오는 동안은 지금 화면을 그대로 둔다(주소가 이미 바뀌었으면 뼈대).
 */
function Root({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [lite, setLite] = useState(() => startsLite(pathname));
  const [Full, setFull] = useState<FullAppType | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const upgrade = (then?: Pending) => {
    if (then) setPending(() => then);
    setFailed(false);
    setWaiting(true);
    loadFullApp().then(
      (C) => {
        setFull(() => C);
        setLite(false);
        setWaiting(false);
      },
      () => {
        setFailed(true);
        setWaiting(false);
      },
    );
  };
  const upgradeRef = useRef(upgrade);
  useEffect(() => {
    upgradeRef.current = upgrade;
  });
  const needFull = !lite || !isLitePath(pathname);
  useEffect(() => {
    if (!needFull || Full || failed) return;
    upgradeRef.current();
    // 홈은 체험 상태와 함께 받는다. 차례로 받으면 휴대폰에서 홈이 그만큼 늦게 보인다. 실패하면 HomePage가 다시 받으며 알린다
    if (pathname === '/') void loadHomeHub().catch(() => undefined);
  }, [needFull, Full, failed, pathname]);
  // 가벼운 화면에서 주소 끝에 바로가기(#song · #admin 등)를 붙이면 문서가 그대로라 다시 그리지 않는다 → 전체 상태를 불러와 그 바로가기로 연다
  useEffect(() => {
    if (!lite) return;
    const onHash = () => {
      if (hasJump()) upgradeRef.current();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [lite]);
  if (failed) return <LoadFailed retry={() => upgrade()} />;
  if (lite && isLitePath(pathname))
    return (
      <LiteProvider upgrade={upgrade}>
        <Frame>{children}</Frame>
        {waiting && <SlowStrip />}
      </LiteProvider>
    );
  if (!Full) return <Loading />;
  return (
    <Full pending={pending}>
      <Frame>{children}</Frame>
    </Full>
  );
}

export function DemoShell({ children, basis }: { children: ReactNode; basis: SiteBasis }) {
  return (
    <SiteBasisCtx.Provider value={basis}>
      <ClientOnly fallback={<Loading boot />}>
        <Root>{children}</Root>
      </ClientOnly>
    </SiteBasisCtx.Provider>
  );
}
