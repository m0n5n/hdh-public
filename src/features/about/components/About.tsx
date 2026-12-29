'use client';

// 서비스 소개(/about, W-2 D-022). 맨 위 큰 영어 한 줄 + 한글 한 줄(움직이는 바탕), 그 아래 2단 편집 배치 구역들:
// 왜 만들었나 / 무엇부터 만들었나(학교 신문 조사 → 만든 것, D-060) / 어떻게 계산하나 / 지키는 것 / 지금까지(연표) / 만든 사람들(팀 이름과 역할만, 실명·학번·사진 없음).
// 글은 ko.about(문서에 있는 사실만), 연표는 ../viewModel.ts.
import { evidenceText as e } from '@/content/evidence';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { AuroraBackdrop, ArrowButton, CallToAction, Panel, PillButton, Reveal, Scene } from '@/components/site';
import { useApp } from '@/features/demo/appContext';
import { aboutTimeline } from '../viewModel';
import { Illustration, type IllustrationName } from '@/components/illustrations/Isometric';
import { RoadmapArt } from '@/features/landing/components/RoadmapArt';
import type { LandingStats } from '@/features/landing/stats';
import dynamic from 'next/dynamic';

// AK-1: 소개 = 서비스 소개 + 자료 신뢰(#sources) + 개인정보(#privacy). 아래 두 구역은 처음 그리기 뒤에 불러온다(첫 화면 성능, 결정 48)
const Sources = dynamic(() => import('@/features/sources/components/Sources').then((m) => m.Sources), { ssr: false });
const Privacy = dynamic(() => import('@/features/mydata/components/Privacy').then((m) => m.Privacy), { ssr: false });

// AN-4: 첫 화면에 있던 믿을 수 있는 이유(숫자 띠)와 자주 묻는 질문
const Trust = dynamic(() => import('@/features/landing/components/Sections').then((m) => m.Trust), { ssr: false });
const Faq = dynamic(() => import('@/features/landing/components/Sections').then((m) => m.Faq), { ssr: false });

const a = ko.about;

export function About({ stats }: { stats?: LandingStats }) {
  const { go, signedIn } = useApp();
  const timeline = aboutTimeline();
  return (
    <div data-about>
      <header className="hdh-bleed relative -mt-6 overflow-hidden bg-wash-to lg:-mt-8">
        <AuroraBackdrop />
        <div className="relative mx-auto grid max-w-wide items-center gap-8 py-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:py-24">
          <div>
            {/* 큰 영어 한 줄(이름 풀이)은 장식이 아니라 서비스 이름이라 제목 안에 둔다 */}
            <h1 className="font-display">
              <span lang="en" className="block text-screen text-deep lg:text-scene">
                {a.name}
              </span>
              <span className="mt-4 block text-heading text-muted">{a.tagline}</span>
            </h1>
            <p className="mt-6 max-w-read text-lead text-ink">{a.lead}</p>
          </div>
          <div className="mx-auto w-full max-w-[480px]">
            <RoadmapArt />
          </div>
        </div>
      </header>

      <Scene name={a.why.name} title={a.why.title} tone="page" bleed headingId="about-why" width="wide">
        <div className="space-y-6">
          {a.why.body.map((p, i) => (
            <Reveal as="p" key={p} delay={i * 80} className="max-w-read text-lead text-ink">
              {p}
            </Reveal>
          ))}
        </div>
      </Scene>

      <Scene name={e.name} title={e.title} lead={e.lead} tone="wash" bleed headingId="about-evidence" width="wide">
        <ul className="grid gap-4 md:grid-cols-2" data-about-evidence>
          {e.items.map((x, i) => (
            <Reveal as="li" key={x.why} delay={i * 80}>
              <Panel tone="card" className="flex h-full flex-col">
                <p className="font-display text-heading tabular-nums text-deep">{x.percent}</p>
                <p className="mt-2 text-lead font-semibold text-ink">{x.why}</p>
                <p className="text-caption text-muted">{x.who}</p>
                <p className="mt-4 flex-1 border-t border-line pt-4 text-body text-ink">
                  <span className="mr-2 font-bold text-blue">{e.so}</span>
                  {x.so}
                </p>
                <a href={e.articles[x.article].url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-[44px] items-center gap-1 self-start text-caption font-semibold text-blue underline underline-offset-4">
                  {e.articles[x.article].label}
                  <Icon name="external" size={16} />
                </a>
              </Panel>
            </Reveal>
          ))}
        </ul>
        <p className="mt-4 text-caption text-muted">{e.basis}</p>
      </Scene>

      <Scene name={a.how.name} title={a.how.title} tone="band" bleed headingId="about-how" width="wide">
        {/* 간단한 그림: 학교 공개 자료 → 규칙 데이터 → 브라우저 계산 */}
        <ol className="grid gap-4 lg:grid-cols-3" data-about-flow>
          {a.how.steps.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 100} className="relative">
              <Panel tone="card" className="h-full">
                <div className="flex items-start justify-between gap-2">
                  <span aria-hidden className="flex h-12 w-12 flex-none items-center justify-center rounded-pill bg-deep font-display text-section tabular-nums text-on-blue">
                    {i + 1}
                  </span>
                  <Illustration name={s.art as IllustrationName} size={120} />
                </div>
                <h3 className="mt-2 font-display text-section text-deep">{s.title}</h3>
                <p className="mt-2 text-body text-ink">{s.line}</p>
              </Panel>
              {i < a.how.steps.length - 1 && <Icon name="arrow-right" size={24} className="absolute -right-4 top-1/2 z-10 hidden -translate-y-1/2 text-blue lg:block" />}
            </Reveal>
          ))}
        </ol>
        <ul className="mt-8 space-y-3">
          {a.how.rules.map((r) => (
            <li key={r} className="flex items-start gap-2 text-lead text-ink">
              <Icon name="check" size={20} className="mt-1.5 flex-none text-success" />
              {r}
            </li>
          ))}
        </ul>
      </Scene>

      <Scene name={a.keep.name} title={a.keep.title} tone="page" bleed headingId="about-keep" width="wide">
        <ul className="divide-y divide-line">
          {a.keep.items.map((k, i) => (
            <Reveal as="li" key={k.title} delay={i * 80} className="py-6 first:pt-0">
              <h3 className="text-section text-deep">{k.title}</h3>
              <p className="mt-2 max-w-read text-lead text-ink">{k.line}</p>
            </Reveal>
          ))}
        </ul>
        <ArrowButton onClick={() => go('privacy')} className="mt-2">
          {a.keep.link}
        </ArrowButton>
      </Scene>

      <Scene name={a.history.name} title={a.history.title} tone="wash" bleed headingId="about-history" width="wide">
        <ol className="space-y-0" data-about-timeline>
          {timeline.map((t, i) => (
            <Reveal as="li" key={t.ref} delay={i * 60} className="grid grid-cols-[88px_1fr] gap-4 border-l-2 border-blue-soft py-4 pl-6 sm:grid-cols-[120px_1fr]">
              <span className="text-caption font-bold tabular-nums text-blue">{t.date}</span>
              <span className="text-lead font-semibold text-deep">{t.title}</span>
            </Reveal>
          ))}
        </ol>
      </Scene>

      <Scene name={a.team.name} title={a.team.title} lead={a.team.lead} tone="page" bleed headingId="about-team" width="wide">
        <ul className="grid gap-4 sm:grid-cols-3" data-about-team>
          {a.team.roles.map((r, i) => (
            <Reveal as="li" key={r.title} delay={i * 80}>
              <Panel tone={i === 1 ? 'tint' : 'band'} className="h-full">
                <div className="mb-2 flex justify-center">
                  <Illustration name={r.art as IllustrationName} size={132} />
                </div>
                <h3 className="font-display text-section text-deep">{r.title}</h3>
                <p className="mt-2 text-body text-ink">{r.line}</p>
              </Panel>
            </Reveal>
          ))}
        </ul>
        <p className="mt-6 text-caption text-muted">{a.team.contest}</p>
      </Scene>

      <Trust stats={stats} />
      <div className="hdh-bleed hdh-scene bg-page">
        <div className="mx-auto max-w-wide">
          <Faq />
        </div>
      </div>

      {/* AK-1: 자료 신뢰 · 개인정보를 소개 한 페이지의 구역으로(바닥 링크 "소개" 하나). 옛 주소 /sources · /privacy도 그대로 열린다 */}
      <div id="sources" className="scroll-mt-24" data-about-sources>
        <Scene name={ko.trust.title} title={ko.trust.sub} tone="page" bleed headingId="about-sources" width="wide">
          <Sources embedded />
        </Scene>
      </div>
      <div id="privacy" className="scroll-mt-24" data-about-privacy>
        <Scene name={ko.privacy.title} title={ko.privacy.sub} tone="page" bleed headingId="about-privacy" width="wide">
          <Privacy embedded />
        </Scene>
      </div>

      {/* 행동 유도 구역(D-026): 한 화면에 하나. 그 아래가 바닥 */}
      {!signedIn && (
        <section aria-labelledby="about-final" className="hdh-bleed bg-page pb-12 lg:pb-20">
          <div className="mx-auto w-full max-w-wide">
            <CallToAction tone="wash" headingId="about-final" title={a.final} line={a.finalLine} action={<PillButton onClick={() => go('login')}>{ko.site.tryDemo}</PillButton>} />
          </div>
        </section>
      )}
    </div>
  );
}
