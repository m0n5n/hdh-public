'use client';

// 첫 화면의 첫 장면 아래(D-086): 네 단계 → 완성한 4년 로드맵 → 믿을 수 있는 이유 → 자주 묻는 질문 → 시작하기.
// 글과 그림은 사용법 · 소개가 쓰는 것을 그대로 쓴다. 첫 장면 뒤에 따로 불러온다(처음 받는 JS 예산, 결정 48)
import Link from 'next/link';
import { useRailFocus } from '@/components/rail';
import { ArrowButton, CallToAction, Reveal, Scene } from '@/components/site';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { pathOf, useApp } from '@/features/demo/appContext';
import { HOW_TO_STEPS } from '@/features/howto/steps';
import type { LandingStats } from '../stats';
import { Faq, Trust } from './Sections';
import { LANDING_MAIN } from './shape';

const l = ko.landing;
const h = ko.howTo;

export function Below({ stats }: { stats?: LandingStats }) {
  const { go } = useApp();
  const rail = useRailFocus();
  return (
    <>
      <Scene title={l.steps.title} lead={l.steps.lead} split={false} bleed width="wide" headingId="landing-steps" data-landing-steps="">
        <ol className="hdh-m-rail grid gap-6 sm:grid-cols-2 lg:grid-cols-4" {...rail} data-m-rail="steps">
          {HOW_TO_STEPS.map((s, i) => (
            <Reveal as="li" key={s.id} delay={i * 80}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 미리 찍어 둔 작은 그림(최적화 서버 없이 그대로) */}
              <img src={s.shot} alt={h.steps[s.id].alt} width={720} height={450} loading="lazy" className="aspect-[16/10] w-full rounded-card border border-line bg-card object-cover object-top" />
              <h3 className="mt-4 flex items-baseline gap-2 text-section text-deep">
                <span className="tabular-nums text-blue">{i + 1}</span>
                {h.steps[s.id].title}
              </h3>
              <p className="mt-1 text-body text-ink">{h.steps[s.id].line1}</p>
            </Reveal>
          ))}
        </ol>
      </Scene>

      <Scene title={l.result.title} lead={l.result.lead} tone="band" bleed width="wide" headingId="landing-result" data-landing-result="">
        <figure>
          <picture>
            <source media="(min-width: 768px)" srcSet="/landing/roadmap-pc.jpg" width={1600} height={720} />
            <img src="/landing/roadmap-phone.jpg" alt={l.result.alt} width={780} height={900} loading="lazy" className="h-auto w-full rounded-card border border-line bg-card shadow-e2" />
          </picture>
          <figcaption className="mt-3 text-caption text-muted">{l.result.note}</figcaption>
        </figure>
      </Scene>

      <Trust stats={stats} />

      <div className="mx-auto max-w-wide py-12 lg:py-16">
        <Faq />
        <CallToAction
          className="mt-12"
          title={l.start.title}
          line={l.start.line}
          headingId="landing-start"
          data-landing-start=""
          action={
            <Link href="/input" className={LANDING_MAIN}>
              {l.findPair}
              <Icon name="chevron-right" size={20} />
            </Link>
          }
          secondary={
            <ArrowButton
              href={pathOf('login')}
              onClick={(e) => {
                e.preventDefault();
                go('login');
              }}
            >
              {ko.contestDesign.demo}
            </ArrowButton>
          }
        />
      </div>
    </>
  );
}
