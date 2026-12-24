'use client';

// 예전 첫 화면의 아래 구역들(AN-4에서 옮김): 사용법(/how-to-use)은 Core · More, 소개(/about)는 Trust · Faq를 쓴다.
// 화면 조각(./Fragments.tsx)은 계산 모듈을 쓰므로 보일 때 따로 불러온다(next/dynamic). 값은 ../viewModel.ts.
import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { useInViewOnce } from '@/components/motion';
import { useRailFocus } from '@/components/rail';
import { ArrowButton, Panel, Reveal, Scene, StatBand } from '@/components/site';
import { Collapse, Skeleton } from '@/components/ui';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { CORE_FEATURES, moreFolded, type CoreId } from '../features';
import type { LandingStats } from '../stats';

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

/** 핵심 기능 5개(사용법 화면): 한 구역 안 격자(PC 위 3칸 · 아래 2칸). 칸마다 이름·한 줄·실제 화면 조각 */
export function Core() {
  const rail = useRailFocus();
  return (
    <section aria-labelledby="landing-core" className="mt-10" data-scene="core">
      <div>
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
                  <p className="mt-1 text-body text-ink">{t.line}</p>
                  {/* 실제 화면 조각(누르면 그 화면 체험으로). 옅은 면 위 카드 하나 */}
                  <div className={`mt-2 flex-1 rounded-panel p-2 ${i % 2 === 1 ? 'bg-tint' : 'hdh-wash'}`}>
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
 * 믿을 수 있는 이유(소개 화면)(AD-1: "숫자로 보면"과 합친 한 구역, 짙은 남색 면). 숫자 띠는 빌드 때 센 실제 값(정의는 docs/measure/numbers.md),
 * 테스트 실행 결과가 없으면 그 칸은 숨긴다. 그 아래 이유 세 가지 + 개인정보 한 줄 + 자료 신뢰로 가는 글자 버튼
 */
export function Trust({ stats }: { stats?: LandingStats }) {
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
      {/* 계산에 쓰는 자료(AL-5: 첫 장면 아래 띠에서 옮김): 로고 줄 대신 글자 칩. 학교 로고는 쓰지 않는다 */}
      <ul aria-label={l.trustChips.label} className="mt-6 flex flex-wrap gap-2" data-trust-chips>
        {l.trustChips.items.map((t) => (
          <li key={t} className="rounded-pill bg-on-night/10 px-4 py-1 text-caption font-semibold text-on-night">
            {t}
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-start gap-2 text-body font-semibold text-on-night" data-privacy>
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

/** 다른 점 세 가지(AL-5: 따로 있던 구역을 "더 있어요" 맨 위 세 줄로 합쳤다) */
function Differ() {
  return (
    <div>
      <h3 id="landing-differ" className="text-body font-bold text-muted">
        {l.differTitle}
      </h3>
      <ul className="mt-2 grid gap-x-6 gap-y-2 lg:grid-cols-3" data-differ>
        {l.differ.map((d) => (
          <li key={d.title} className="flex items-start gap-3 border-t border-line py-3">
            <Icon name={d.icon as IconName} size={24} className="mt-0.5 flex-none text-blue" />
            <span className="min-w-0">
              <span className="block text-body font-bold text-deep">{d.title}</span>
              <span className="block text-caption text-ink">{d.line}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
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
export function More() {
  const { groups, restCount } = moreFolded();
  const rail = useRailFocus();
  const [open, setOpen] = useState(false);
  return (
    <Scene name={l.moreName} title={l.moreTitle} tone="page" bleed split={false} headingId="landing-more" data-cv="" width="wide">
      <Differ />
      <div className="hdh-m-rail mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" id="landing-more-groups" {...rail} data-m-rail="more">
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

/** 자주 묻는 질문 5개(펼침, 소개 화면) */
export function Faq() {
  // AD-1: 처음에는 모두 닫아 둔다(첫 화면 길이). 질문 다섯 줄이 한눈에 보인다
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section aria-labelledby="landing-faq" data-scene="faq">
      <h2 id="landing-faq" className="font-display text-heading text-deep">
        {l.faqTitle}
      </h2>
      <ul className="mt-4 divide-y divide-line" data-faq>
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
    </section>
  );
}
