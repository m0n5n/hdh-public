'use client';

// 첫 장면의 실제 로드맵(AL-5): 체험 학생 한 명의 졸업 시기 · 학기 줄 · 다음 학기 과목. 예전 일러스트와 떠 있는 카드 자리다.
// 값은 빌드 때 센 것(../hero.server.ts)을 받아 그리기만 한다(첫 화면 묶음에 계산 모듈을 넣지 않는다). 학기 점 모양은 한 장 지도와 같다: 마침 = 채운 회색, 수강 중 = 파랑, 계획 = 빈 동그라미.
import type { CSSProperties } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Drum } from '@/components/motion';
import { COURSE_KIND_CHIP } from '@/components/palette';
import type { HeroRoadmap as HeroRoadmapView } from '../viewModel';

const l = ko.landing;
const h = l.heroCard;
const DOT = { done: 'border-muted bg-muted', now: 'border-blue bg-blue', plan: 'border-field bg-card' } as const;

/** 작은 선 그래프(장식): 학기마다 쌓인 학점이 졸업 학점 선(점선)까지 그려진다. 값은 viewModel heroCurve */
function CurveArt({ curve }: { curve: { points: number[]; goal: number } }) {
  const n = curve.points.length;
  if (n < 2) return null;
  const top = Math.max(curve.goal, curve.points[n - 1]);
  const W = 72;
  const H = 28;
  const y = (v: number) => (H - 2 - (v / top) * (H - 4)).toFixed(1);
  const d = curve.points.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (n - 1)) * W).toFixed(1)} ${y(v)}`).join(' ');
  return (
    <svg aria-hidden focusable="false" viewBox={`0 0 ${W} ${H}`} className="ml-auto h-7 w-[72px] flex-none overflow-visible" data-hero-curve>
      <line x1="0" x2={W} y1={y(curve.goal)} y2={y(curve.goal)} className="stroke-line" strokeWidth="1" strokeDasharray="3 3" />
      <path d={d} pathLength={1} className="hdh-ae-curve stroke-blue" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const delay = (ms: number) => ({ '--card-delay': `${ms}ms` }) as CSSProperties;

export function HeroRoadmap({ view }: { view: HeroRoadmapView }) {
  const { hero, terms, who } = view;
  return (
    <section aria-label={h.label} className="contest-preview text-left" data-hero-roadmap>
      <p className="text-small font-semibold text-muted">{who}</p>
      <div className="hdh-hero-card mt-1 flex items-center gap-2" style={delay(200)} data-hero-card="when">
        <p className="min-w-0 font-display text-section text-deep">
          <Drum text={hero.when} play={hero.when} />
        </p>
        <CurveArt curve={hero.curve} />
      </div>
      <ol aria-label={h.terms} className="hdh-hero-card hdh-hero-terms relative mt-4 grid" style={{ ...delay(300), '--n': terms.length } as CSSProperties} data-hero-terms>
        {terms.map((t) => (
          <li key={t.term} className="relative flex min-w-0 flex-col items-center text-center" data-state={t.state}>
            <span aria-hidden className={`relative h-4 w-4 rounded-full border-2 ${DOT[t.state]}`} />
            <span className={`mt-1 text-small font-bold tabular-nums ${t.state === 'now' ? 'text-blue' : 'text-deep'}`}>{t.term > 8 ? h.extra : t.short}</span>
            <span className="text-small tabular-nums text-muted">{t.credits}</span>
            <span className="sr-only">{h.termAria(l.corridor.state[t.state])}</span>
          </li>
        ))}
      </ol>
      {hero.next && (
        <div className="hdh-hero-card mt-4 border-t border-line pt-3" style={delay(400)} data-hero-card="next">
          <p className="flex items-center gap-2 text-caption font-bold text-deep">
            <Icon name="roadmap" size={16} className="flex-none text-blue" />
            {hero.next}
          </p>
          <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {hero.courses.map((c, i) => (
              <li key={`${c.name}-${i}`} className="flex min-w-0 items-center gap-2 text-caption text-ink">
                <span className={`w-10 flex-none rounded-chip text-center text-small font-bold ${COURSE_KIND_CHIP[c.kind]}`}>{c.kindLabel}</span>
                <span className="min-w-0 truncate" data-course-name title={c.name}>
                  {c.name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
