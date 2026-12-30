'use client';

// 예전 첫 화면의 아래 구역들(AN-4에서 옮김): 소개(/about)가 Trust · Faq를 쓴다. 사용법이 쓰던 화면 조각과 기능 묶음은 지웠다(결정 73, #53).
import { useState } from 'react';
import { Icon } from '@/components/icons';
import { useRailFocus } from '@/components/rail';
import { ArrowButton, Reveal, Scene, StatBand } from '@/components/site';
import { Collapse } from '@/components/ui';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import type { LandingStats } from '../stats';

const l = ko.landing;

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
