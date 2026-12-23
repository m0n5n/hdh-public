'use client';

// 첫 장면의 실제 로드맵(AL-5): 체험 학생 한 명의 졸업 시기 · 학기 줄 · 다음 학기 과목. 예전 일러스트와 떠 있는 카드 자리다.
// 값은 빌드 때 센 것(../hero.server.ts)을 받아 그리기만 한다(첫 화면 묶음에 계산 모듈을 넣지 않는다). 
// 모양은 로드맵의 짜는 보드(D-045)와 같다(AM-4): 학년이 열, 1 · 2학기가 행. 막대 한 줄 = 과목 하나, 마침 = 회색, 지금 학기 = 파란 테두리, 계획 = 옅은 파랑.
import type { CSSProperties } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Drum } from '@/components/motion';
import { COURSE_KIND_CHIP } from '@/components/palette';
import type { HeroRoadmap as HeroRoadmapView } from '../viewModel';

const l = ko.landing;
const h = l.heroCard;
const CELL = { done: 'border-transparent bg-tint2', now: 'border-blue bg-card', plan: 'border-line bg-card' } as const;
const BAR = { done: 'bg-field', now: 'bg-blue', plan: 'bg-blue-soft' } as const;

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
  const years = Math.max(...terms.map((t) => Math.ceil(t.term / 2)));
  return (
    <section aria-label={h.label} className="contest-preview text-left" data-hero-roadmap>
      <p className="text-small font-semibold text-muted">{who}</p>
      <div className="hdh-hero-card mt-1 flex items-center gap-2" style={delay(200)} data-hero-card="when">
        <p className="min-w-0 font-display text-section text-deep">
          <Drum text={hero.when} play={hero.when} />
        </p>
        <CurveArt curve={hero.curve} />
      </div>
      <ol aria-label={h.terms} className="hdh-hero-card hdh-hero-board mt-4 grid gap-1" style={{ ...delay(300), '--n': years } as CSSProperties} data-hero-terms>
        {terms.map((t) => (
          <li key={t.term} style={{ gridColumn: Math.ceil(t.term / 2), gridRow: t.term % 2 === 1 ? 1 : 2 }} className={`min-w-0 rounded-chip border p-2 ${CELL[t.state]}`} data-state={t.state}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-1">
              <span className={`text-small font-bold tabular-nums ${t.state === 'now' ? 'text-blue' : 'text-deep'}`}>{t.term > 8 ? h.extra : t.short}</span>{' '}
              <span className="text-small tabular-nums text-muted">{t.credits}</span>
            </span>
            <span className="sr-only">{h.termAria(l.corridor.state[t.state])}</span>
            <span aria-hidden className="mt-1 grid gap-1">
              {Array.from({ length: t.courses }, (_, i) => (
                <span key={i} className={`h-1 rounded-pill ${BAR[t.state]}`} />
              ))}
            </span>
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
