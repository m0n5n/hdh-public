'use client';

// 로그인 전 첫 화면(/, T-2 → W-2 웹사이트형 D-022). 처음 온 사람이 30초 안에 "무엇을 대신 해 주는지" 알게 한다.
// 장면 순서(AD-1에서 줄임): ① 첫 장면(두 톤 큰 문장 + 알약 버튼 + 등각 로드맵 그림과 떠 있는 화면 카드, 움직이는 바탕) → 믿음 띠(글자 칩)
// → ② 학기 복도(한 화면 안의 한 줄: 세 단계 1 넣기 → 2 배치 → 3 졸업 시기, 체험 학생의 학기 카드와 졸업 문) → ③ 핵심 기능 5개(한 구역 안 격자, 실제 화면 조각)
// → ④ 믿을 수 있는 이유(숫자 띠와 합침, 짙은 남색 면) → ⑤ 다른 점 세 가지 → 더 있어요(크기가 다른 카드 묶음)
// → ⑥ 자주 묻는 질문 → ⑦ 마지막 장면. 큰 바닥은 전체 틀(SiteFooter). 기준(학번·갱신일)은 바닥 맨 아래 한 줄에 한 번만.
// 화면 조각·첫 장면 카드·학기 복도(./Fragments.tsx)는 계산 모듈을 쓰므로 따로 불러온다(next/dynamic, node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md). 값은 ../viewModel.ts.
import { useRailFocus } from '@/components/rail';
import dynamic from 'next/dynamic';
import { startTransition, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ko } from '@/content/ko';
import { Icon, type IconName } from '@/components/icons';
import { Collapse, Skeleton } from '@/components/ui';
import { Magnet, Tilt } from '@/components/depth';
import { useInViewOnce } from '@/components/motion';
import { ArrowButton, AuroraBackdrop, CallToAction, Panel, PillButton, Reveal, Scene, StatBand } from '@/components/site';
import { useApp } from '@/features/demo/appContext';
import { useSiteBasis } from '@/features/demo/siteBasis';
import { startTour } from '@/features/guide/coach/store';
import { GuideLink } from '@/features/guide/components/GuideLink';
import { chapterOfFeature } from '@/features/guide/features';
import { CORE_FEATURES, moreFolded, type CoreId } from '../features';
import type { LandingStats } from '../stats';
import { RoadmapArt } from './RoadmapArt';
import { Illustration, type IllustrationName } from '@/components/illustrations/Isometric';

const l = ko.landing;

/** 조각 자리 높이(불러오는 동안 자리가 밀리지 않게) */
const FRAGMENT_MIN = 'min-h-[280px]';

function FragmentSkeleton() {
  return (
    <div className={`${FRAGMENT_MIN} space-y-3 rounded-card bg-card p-4 lg:p-6`} role="status" aria-label={l.loading}>
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-6 w-64 max-w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

const Fragment = dynamic(() => import('./Fragments'), { ssr: false, loading: () => <FragmentSkeleton /> });
const HeroCards = dynamic(() => import('./Fragments').then((m) => m.HeroCards), { ssr: false });
const Corridor = dynamic(() => import('./Fragments').then((m) => m.Corridor), { ssr: false, loading: () => <div className="min-h-[60vh]" role="status" aria-label={l.corridor.loading} /> });

/** 화면에 들어온 뒤에만 조각을 불러온다(첫 화면 무게) */
function FragmentSlot({ id }: { id: CoreId }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInViewOnce(ref);
  return (
    <div ref={ref} className={FRAGMENT_MIN} data-fragment-slot={id}>
      {seen ? <Fragment id={id} fallback={<FragmentSkeleton />} /> : <FragmentSkeleton />}
    </div>
  );
}

/** 처음 건드릴 때(마우스·터치·스크롤·키)까지 기다린다: 첫 장면 카드의 값 계산이 첫 그리기를 막지 않게 */
function useFirstTouch(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on) return;
    const go = () => setOn(true);
    const events = ['pointermove', 'pointerdown', 'touchstart', 'scroll', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, go, { once: true, passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, go);
    };
  }, [on]);
  return on;
}

/** ① 첫 장면: 두 톤 큰 문장 + 버튼, 오른쪽(PC)·아래(휴대폰)에 등각 로드맵 그림과 떠 있는 화면 카드 */
/** 두 톤 제목의 뒷부분: 핵심 낱말 하나(accent)만 주색, 나머지는 기본 글자색 */
export function Hero({ stats }: { stats?: LandingStats }) {
  const { go, me, signIn } = useApp();
  // 교육과정 기준(갱신일 · 가장 이른 학번)은 빌드 때 센 값(AF-1: 첫 화면은 교육과정 자료를 받지 않는다)
  const basis = useSiteBasis();
  const [, bm, bd] = basis.updatedAt.split('-').map(Number);
  const fromYear = basis.fromYear;
  const touched = useFirstTouch();
  return (
    <section aria-labelledby="landing-promise" data-landing-hero data-contest-hero data-tour="landing-hero" className="hdh-bleed relative -mt-6 overflow-hidden bg-wash-to lg:-mt-8 lg:flex lg:min-h-[calc(100svh-72px)] lg:items-center">
      <AuroraBackdrop />
      {/* AD-1: 노트북 첫 화면은 첫 장면 한 장(머리 72px을 뺀 높이)만. 아래 구역이 첫 화면에 걸치면 첫 화면 글자 수가 는다.
          그보다 긴 빈 높이(장면 고정 연출용)는 두지 않는다 */}
      <div className="relative mx-auto grid w-full max-w-wide items-center gap-6 pb-12 pt-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-8 lg:py-16">
        <div className="min-w-0 text-center lg:text-left">
          {/* 두 톤 제목: 앞부분은 회색, 핵심은 진하게(이어 읽으면 약속 한 문장 그대로) */}
          {/* 알약 배지 한 줄(D-026): 실제 값만(가장 이른 학번, 규칙 갱신일) */}
          <p className="mb-4 inline-flex min-h-8 items-center gap-2 rounded-pill bg-card/80 px-4 py-1 text-caption font-semibold tabular-nums text-ink" data-hero-badge>
            <span aria-hidden className="h-2 w-2 flex-none rounded-full bg-blue" />
            {l.badge(fromYear, bm, bd)}
          </p>
          {/* 두 톤 제목(D-026): 핵심 낱말 하나만 주색, 나머지는 기본 글자색(이어 읽으면 약속 한 문장 그대로) */}
          <h1 id="landing-promise" className="font-display text-scene">
            {ko.contestDesign.title} <span className="text-blue">HDH</span>
          </h1>
          <p className="mx-auto mt-5 max-w-read text-lead text-ink lg:mx-0">{ko.contestDesign.intro}</p>
          <div className="mt-8 flex flex-col items-center gap-x-6 gap-y-2 sm:flex-row sm:justify-center lg:justify-start">
            {/* AE-3: 노트북에서 마우스를 올리면 포인터 쪽으로 2~3px 끌린다 */}
            <Magnet className="flex w-full sm:inline-flex sm:w-auto">
              <button type="button" onClick={() => go('login')} className="hdh-press hdh-pill hdh-btn-primary inline-flex min-h-[56px] w-full items-center justify-center gap-1 px-8 text-body font-bold text-on-blue sm:w-auto">
                {ko.contestDesign.demo}
                <Icon name="chevron-right" size={20} />
              </button>
            </Magnet>
            {/* AF-4: 체험해 보기 옆 "3분 둘러보기"(시연 투어 13단계, tests/tour.test.ts가 재생 시간 3분 안을 확인) */}
            <button type="button" onClick={startTour} data-tour-start className="hdh-press hdh-pill inline-flex min-h-[56px] w-full items-center justify-center gap-1 border border-line bg-card px-8 text-body font-bold text-deep sm:w-auto">
              <Icon name="compass" size={20} />
              {l.tour}
            </button>
            <button type="button" onClick={() => (me ? signIn('me') : go('input'))} className="hdh-press inline-flex min-h-[48px] items-center gap-1 text-body font-bold text-deep underline-offset-4 hover:underline">
              {me ? l.resume : l.mine}
              <Icon name="arrow-right" size={20} />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 lg:justify-start">
            {me && (
              <button type="button" onClick={() => go('input')} className="hdh-press inline-flex min-h-[44px] items-center text-caption font-semibold text-muted underline underline-offset-4">
                {ko.entry.reenter}
              </button>
            )}
          </div>
          {/* 믿음 한 줄(D-026): 빌드 때 센 실제 숫자만 */}
          {stats && (
            <p className="mt-1 text-caption tabular-nums text-muted" data-hero-proof>
              {l.proof(stats.tests, stats.sources)}
            </p>
          )}
        </div>
        <div className="relative mx-auto w-full max-w-[560px]" data-hero-art>
          <div className="contest-preview">
            <div className="contest-preview-heading">
              <Icon name="roadmap" size={24} />
              <div><strong>{ko.contestDesign.preview}</strong><p>{ko.contestDesign.previewBody}</p></div>
            </div>
            <RoadmapArt animate label={l.artLabel} />
          </div>
          {touched && <HeroCards />}
        </div>
      </div>
    </section>
  );
}

/** 믿음 띠: 로고 줄 대신 글자 칩 한 줄(학교 로고는 쓰지 않는다) */
function TrustChips() {
  const rail = useRailFocus();
  return (
    <section aria-label={l.trustChips.label} className="hdh-bleed bg-page py-4 md:py-6" data-trust-chips>
      <ul {...rail} className="hdh-m-chips mx-auto flex max-w-wide flex-wrap items-center justify-center gap-2">
        {l.trustChips.items.map((t) => (
          <li key={t} className="rounded-pill bg-band px-4 py-2 text-caption font-semibold text-ink">
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** ② 학기 복도(AD-1): 위 한 줄 제목, 작은 세 단계, 카드 한 줄, 아래 한 줄 설명. 노트북 화면 한 장 안 */
function CorridorScene() {
  const c = l.corridor;
  // AE-3: 세 단계가 화면에 들어오면 1 → 2 → 3 차례로 한 번 켜진다
  const steps = useRef<HTMLOListElement>(null);
  const stepsLit = useInViewOnce(steps);
  return (
    <section aria-labelledby="landing-corridor" className="hdh-bleed hdh-wash hdh-scene" data-scene="corridor">
      <div className="mx-auto max-w-wide">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <h2 id="landing-corridor" className="font-display text-heading text-deep">
            {c.title}
          </h2>
          {/* "어떻게 시작해요"(예전 구역)는 이 세 단계로 합쳤다 */}
          <ol ref={steps} aria-label={c.stepsLabel} className="hdh-ae-steps flex flex-wrap items-center gap-x-2 gap-y-1 text-caption font-semibold text-ink" data-corridor-steps data-how data-lit={stepsLit ? '' : undefined}>
            {c.steps.map((s, i) => (
              <li key={s} className="inline-flex items-center gap-2" style={{ '--i': i } as CSSProperties}>
                {i > 0 && <Icon name="chevron-right" size={16} className="flex-none text-muted" />}
                <span aria-hidden className="hdh-ae-step flex h-6 w-6 flex-none items-center justify-center rounded-pill bg-card text-small font-bold tabular-nums text-blue">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        {/* 화면에 들어오기 전에도 그린다(키보드로 내려갈 때 카드를 건너뛰지 않게). 켜짐 연출은 Corridor가 스스로 본다 */}
        <div className="mt-6">
          <Corridor />
        </div>
        <p className="mt-4 text-caption text-muted">{c.lead}</p>
      </div>
    </section>
  );
}

/** ③ 핵심 기능 5개(AD-1): 한 구역 안 격자(PC 위 3칸 · 아래 2칸). 칸마다 이름·한 줄·실제 화면 조각 */
function Core() {
  const rail = useRailFocus();
  return (
    <section aria-labelledby="landing-core" className="hdh-bleed hdh-scene bg-page" data-scene="core">
      <div className="mx-auto max-w-wide">
        <h2 id="landing-core" className="font-display text-heading text-deep">
          {l.coreTitle}
        </h2>
        <ol className="hdh-m-rail mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-6" {...rail} data-m-rail="core">
          {CORE_FEATURES.map((c, i) => {
            const t = l.core[c.id];
            const span = i < 3 ? 'lg:col-span-2' : 'lg:col-span-3';
            return (
              <li key={c.id} data-core={c.id} className={`flex min-w-0 flex-col ${span} ${i === CORE_FEATURES.length - 1 ? 'sm:col-span-2' : ''}`}>
                <Reveal delay={(i % 3) * 80} className="flex h-full min-w-0 flex-col">
                  {/* AD-1: 번호·기능 이름 머리글은 뺐다(제목과 겹치고, 순서는 목록 번호가 낸다) */}
                  <h3 className="flex items-start gap-2 font-display text-section text-deep">
                    <Icon name={c.icon} size={20} className="mt-0.5 flex-none text-blue" />
                    {t.title}
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-body text-ink">
                    {t.line}
                    {/* G-3: 이 기능을 쓰는 법을 1분 가이드로 */}
                    <GuideLink chapter={chapterOfFeature(c.feature)} label={ko.manual.watchShort} />
                  </p>
                  {/* 실제 화면 조각(누르면 그 화면 체험으로). 옅은 면 위 카드 하나 */}
                  <div className={`mt-2 flex-1 rounded-panel p-2 sm:p-3 ${i % 2 === 1 ? 'bg-tint' : 'hdh-wash'}`}>
                    <FragmentSlot id={c.id} />
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/**
 * ④ 믿을 수 있는 이유(AD-1: "숫자로 보면"과 합친 한 구역, 짙은 남색 면). 숫자 띠는 빌드 때 센 실제 값(정의는 docs/measure/numbers.md),
 * 테스트 실행 결과가 없으면 그 칸은 숨긴다. 그 아래 이유 세 가지 + 개인정보 한 줄 + 자료 신뢰로 가는 글자 버튼
 */
function Trust({ stats }: { stats?: LandingStats }) {
  const { go } = useApp();
  const rail = useRailFocus();
  const s = l.stats;
  const items = stats
    ? [
        { key: 'sources', value: stats.sources.toLocaleString(), unit: s.sources.unit, label: s.sources.label },
        { key: 'rules', value: stats.rules.toLocaleString(), unit: s.rules.unit, label: s.rules.label },
        ...(stats.tests !== null ? [{ key: 'tests', value: stats.tests.toLocaleString(), unit: s.tests.unit, label: s.tests.label }] : []),
        { key: 'students', value: stats.students.toLocaleString(), unit: s.students.unit, label: s.students.label },
      ]
    : [];
  return (
    <Scene name={l.trustName} title={l.trustHeading} lead={stats ? l.trustNote : undefined} tone="night" bleed split={false} headingId="landing-trust" data-cv="" width="wide">
      {stats && <StatBand items={items} tone="night" label={l.trustTitle} data-trust="" />}
      <ul className="hdh-m-rail mt-6 grid gap-6 border-t border-on-night/15 pt-6 sm:grid-cols-3" {...rail} data-m-rail="trust">
        {l.trustPoints.map((p, i) => (
          <Reveal as="li" key={p.title} delay={i * 80}>
            <h3 className="text-section text-on-night">{p.title}</h3>
            <p className="mt-1 text-body text-on-night-muted">{p.line}</p>
          </Reveal>
        ))}
      </ul>
      <p className="mt-6 flex items-start gap-2 text-body font-semibold text-on-night" data-privacy>
        <Icon name="check" size={20} className="mt-0.5 flex-none text-needle" />
        {l.privacy}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6">
        <ArrowButton tone="night" onClick={() => go('sources')}>
          {l.trustLink}
        </ArrowButton>
        {stats?.tests !== null && stats !== undefined && (
          // AC-3: 테스트 수 풀이는 "자세히" 안으로(처음부터 보이는 설명문 없음)
          <details className="text-caption text-on-night-muted" data-tests-note>
            <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-bold">{ko.ui.more}</summary>
            <p>{l.testsNote}</p>
          </details>
        )}
      </div>
    </Scene>
  );
}

/** ⑤ 다른 곳과 다른 점 세 가지: 큰 둥근 카드 3장 */
function Differ() {
  const rail = useRailFocus();
  return (
    <Scene name={l.differName} title={l.differTitle} tone="page" bleed split={false} headingId="landing-differ" data-cv="" width="wide">
      <ul className="hdh-m-rail grid gap-6 lg:grid-cols-3" {...rail} data-m-rail="differ">
        {l.differ.map((d, i) => (
          <Reveal as="li" key={d.title} delay={i * 100}>
            <Tilt className="h-full">
              <Panel tone={i === 1 ? 'tint' : 'band'} className="h-full">
                {/* 아이콘은 제목과 한 줄(아이콘 타일 위 제목 세 칸 반복을 피한다) */}
                {/* 그림 하나(직접 그린 등각 일러스트) + 제목 + 한 줄 */}
                <div className="mb-4 flex justify-center rounded-card bg-card py-1">
                  <Illustration name={d.art as IllustrationName} size={80} />
                </div>
                <h3 className="flex items-center gap-3 font-display text-section text-deep">
                  <Icon name={d.icon as IconName} size={24} className="flex-none text-blue" />
                  {d.title}
                </h3>
                <p className="mt-3 text-lead text-ink">{d.line}</p>
              </Panel>
            </Tilt>
          </Reveal>
        ))}
      </ul>
    </Scene>
  );
}

/** 작은 살아 있는 조각(장식): 묶음마다 하나 */
function MiniPiece({ id }: { id: string }) {
  if (id === 'plan')
    return (
      <span aria-hidden className="flex items-end gap-1">
        {[40, 64, 52, 72].map((h, i) => (
          <i key={i} className="block w-3 rounded-chip bg-blue-soft" style={{ height: `${h / 2}px` }} />
        ))}
      </span>
    );
  if (id === 'check')
    return (
      <svg aria-hidden viewBox="0 0 40 40" width="40" height="40">
        <circle cx="20" cy="20" r="15" fill="none" strokeWidth="6" className="stroke-card" />
        <circle cx="20" cy="20" r="15" fill="none" strokeWidth="6" strokeDasharray="60 100" strokeLinecap="round" transform="rotate(-90 20 20)" className="stroke-blue" />
      </svg>
    );
  // AD-2: 예전 "D-7"은 계산하지 않은 숫자라 달력 그림으로
  if (id === 'act') return <Icon name="calendar" size={24} className="text-warn" />;
  return <Icon name="search" size={24} className="text-blue" />;
}

/**
 * 더 있어요(AA: 접기): 핵심 5개를 뺀 기능을 묶음마다 대표 2개만 보이고, "그 밖에 n개 기능 모두 보기"를 누르면 나머지를 편다.
 * 제목은 숫자를 앞세우지 않고, 개수는 펼침 버튼에만 둔다
 */
function More() {
  const { groups, restCount } = moreFolded();
  const rail = useRailFocus();
  const [open, setOpen] = useState(false);
  return (
    // AD-1: 앞 구역(다른 점)과 같은 흰 면이라 위 여백을 겹쳐 두지 않는다(구역 사이 112px 한 번). PC는 묶음 넷을 한 줄로
    <Scene name={l.moreName} title={l.moreTitle} tone="page" bleed split={false} headingId="landing-more" data-cv="" width="wide" className="hdh-scene-join">
      <div className="hdh-m-rail grid gap-6 sm:grid-cols-2 lg:grid-cols-4" id="landing-more-groups" {...rail} data-m-rail="more">
        {groups.map((g, i) => (
          <Reveal key={g.id} delay={i * 80}>
            <Panel as="section" tone={i % 3 === 0 ? 'band' : 'tint'} className="h-full" aria-labelledby={`more-${g.id}`}>
              <div className="flex items-center justify-between gap-4">
                <h3 id={`more-${g.id}`} className="font-display text-section text-deep">
                  {g.title}
                </h3>
                <MiniPiece id={g.id} />
              </div>
              <ul className="mt-6 grid gap-y-4" data-more-group={g.id}>
                {g.top.map((f) => (
                  <li key={f.key}>
                    <span className="block text-body font-bold text-ink">{f.name}</span>
                    <span className="mt-1 block text-caption text-muted">{f.desc}</span>
                  </li>
                ))}
              </ul>
              {open && g.rest.length > 0 && (
                <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-6" data-more-rest={g.id}>
                  {g.rest.map((f) => (
                    <li key={f.key} className="text-body font-bold text-ink">
                      {f.name}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </Reveal>
        ))}
      </div>
      {restCount > 0 && (
        <div className="mt-6 flex justify-center">
          <button type="button" aria-expanded={open} aria-controls="landing-more-groups" onClick={() => setOpen(!open)} className="hdh-press inline-flex min-h-[48px] items-center gap-1 rounded-pill border border-line bg-card px-6 text-body font-bold text-deep" data-more-toggle>
            {open ? l.moreFold : l.moreAll(restCount)}
            <Icon name="chevron-down" size={20} className="hdh-chevron flex-none text-muted" />
          </button>
        </div>
      )}
    </Scene>
  );
}

/** ⑥ 자주 묻는 질문 5개(펼침) */
function Faq() {
  // AD-1: 처음에는 모두 닫아 둔다(첫 화면 길이). 질문 다섯 줄이 한눈에 보인다
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Scene name={l.faqName} title={l.faqTitle} tone="page" bleed headingId="landing-faq" data-cv="" width="wide" className="hdh-scene-join">
      <ul className="divide-y divide-line" data-faq>
        {l.faq.map((f, i) => (
          <li key={f.q}>
            <h3>
              <button type="button" aria-expanded={open === i} aria-controls={`landing-faq-${i}`} onClick={() => setOpen(open === i ? null : i)} className="hdh-press flex min-h-[56px] w-full items-center justify-between gap-4 text-left text-section text-deep">
                {f.q}
                <Icon name="chevron-down" size={20} className="hdh-chevron flex-none text-muted" />
              </button>
            </h3>
            <Collapse open={open === i} id={`landing-faq-${i}`} className="pb-6">
              <p className="max-w-read text-lead text-ink">{f.a}</p>
            </Collapse>
          </li>
        ))}
      </ul>
    </Scene>
  );
}

/** ⑦ 마지막 장면(D-026): 행동 유도 구역 하나. 짙은 남색 큰 카드 안에 한 문장 + 한 줄 + 알약 버튼 하나, 옆에 다 켜진 로드맵 그림. 그 아래가 바닥(마지막 장면) */
function Final() {
  const { go } = useApp();
  return (
    <section aria-labelledby="landing-final" className="hdh-bleed bg-page pb-6 md:pb-12" data-scene="final" data-cv="">
      <Reveal className="mx-auto w-full max-w-wide">
        <CallToAction
          tone="night"
          headingId="landing-final"
          title={
            <>
              <span className="text-on-night-muted">{l.finalTitle.soft}</span> {l.finalTitle.strong}
            </>
          }
          line={l.finalLine}
          action={
            // 링크(첫 장면의 같은 이름 버튼과 역할이 다르다): 자바스크립트 없이도 간다
            <PillButton
              tone="night"
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                go('login');
              }}
              data-final-cta=""
            >
              {l.demo}
            </PillButton>
          }
          aside={
            <div aria-hidden className="pointer-events-none mx-auto hidden w-full max-w-[300px] opacity-80 md:block">
              <RoadmapArt />
            </div>
          }
        />
      </Reveal>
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

export function Landing({ stats }: { stats?: LandingStats }) {
  const rest = useWhenIdle();
  return (
    <div data-landing>
      <Hero stats={stats} />
      <ul className="contest-feature-grid" aria-label={ko.contestDesign.preview}>
        {ko.contestDesign.features.map((feature, i) => (
          <li key={feature.title}>
            <span className="contest-feature-icon"><Icon name={(['check', 'roadmap', 'calendar', 'compass'] as const)[i]} size={24} /></span>
            <h2>{feature.title}</h2>
            <p>{feature.body}</p>
          </li>
        ))}
      </ul>
      <TrustChips />
      {rest ? (
        <>
          <CorridorScene />
          <Core />
          <Trust stats={stats} />
          <Differ />
          <More />
          <Faq />
          <Final />
        </>
      ) : (
        // 아래 구역이 그려질 자리(바닥이 첫 장면 바로 아래에 비쳤다가 밀려나지 않게)
        <div aria-hidden className="min-h-[200vh]" data-landing-rest-slot />
      )}
    </div>
  );
}
