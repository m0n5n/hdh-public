'use client';

// 보드 바로 아래 한 줄(D-054): 졸업 → 졸업 후 5년 → 목표. 4년 계획이 고른 진로로 이어지는 것을 시트를 열지 않고 본다.
// 값은 이미 센 것만 쓴다(목표 준비 goalLinks, 졸업 시기 점검판). 숫자를 새로 만들지 않는다.
import type { ReactNode } from 'react';
import { careerGoal } from '@/content/careerGoal';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import type { CareerPackage, GoalItem, GoalLinks, RoadmapGoal } from '@/lib/career';
import type { Roadmap } from '@/lib/roadmap';

const t = careerGoal.lane;
const KINDS: readonly GoalItem['kind'][] = ['course', 'program', 'cert'];

function Step({ title, children, action, onAction, id }: { title: string; children: ReactNode; action?: string; onAction?: () => void; id: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-card bg-card px-4 py-3" data-goal-step={id}>
      <p className="text-caption font-bold text-muted">{title}</p>
      {children}
      {action && (
        <button type="button" onClick={onAction} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {action}
          <Icon name="chevron-right" size={16} />
        </button>
      )}
    </div>
  );
}
const Arrow = () => <Icon name="chevron-right" size={20} className="flex-none self-center text-muted max-lg:rotate-90" />;

export function GoalLane({ goal, links, graduation, after, stale, onKeep, fromTracks, marked, onGoal, onAfter }: { goal: RoadmapGoal; links: GoalLinks | null; graduation: string | null; after: Roadmap['afterGraduation']; /** 다른 목표일 때 적은 5년 계획이면 그 목표 */ stale: string | null; onKeep: () => void; fromTracks: CareerPackage['fromTracks']; /** 보드에 목표 표시가 하나라도 있는지 */ marked: boolean; onGoal: () => void; onAfter: () => void }) {
  const name = goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null;
  const lines = after.filter((a) => a.text.trim()).sort((a, b) => a.year - b.year);
  const prep = links ? KINDS.flatMap((k) => {
    const all = links.items.filter((i) => i.kind === k);
    return all.length > 0 ? [t.prep(ko.roadmapGoal.kindName[k], all.filter((i) => i.state !== 'missing').length, all.length)] : [];
  }) : [];
  return (
    <section aria-label={t.label} className="mt-3 flex gap-1 max-lg:flex-col" data-goal-lane>
      {graduation && (
        <>
          <div className="rounded-card bg-card px-4 py-3 lg:w-44 lg:flex-none" data-goal-step="graduation">
            <p className="text-caption font-bold text-muted">{t.graduation}</p>
            <p className="text-body font-bold text-deep">{graduation}</p>
          </div>
          <Arrow />
        </>
      )}
      <Step id="after" title={t.after} action={lines.length > 0 ? t.afterEdit : t.afterOpen} onAction={onAfter}>
        {lines.length > 0 ? (
          <ul>
            {lines.map((a) => (
              <li key={a.year} className="text-body text-ink">
                <b className="mr-1 text-caption text-muted">{ko.roadmapMap.afterYear(a.year)}</b>
                {a.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-ink">{t.afterEmpty}</p>
        )}
        {stale && (
          <p className="mt-1 text-caption font-semibold text-warn" data-after-stale>
            {t.stale(stale)}{' '}
            <button type="button" onClick={onKeep} className="hdh-press inline-flex min-h-[44px] items-center px-1 font-bold text-blue underline">
              {t.staleKeep}
            </button>
          </p>
        )}
      </Step>
      <Arrow />
      <Step id="goal" title={t.goal} action={name ? t.goalOpen : t.goalPick} onAction={onGoal}>
        <p className={`text-body [overflow-wrap:anywhere] ${name ? 'font-bold text-deep' : 'text-ink'}`}>{name ?? t.goalNone}</p>
        {goal.kind === 'job' && links && <p className="text-caption tabular-nums text-muted">{prep.length > 0 ? t.prepLead(prep.join(' · ')) : t.prepNone}</p>}
        {fromTracks.length > 0 ? <p className="text-caption text-muted">{careerGoal.fromTracks(fromTracks)}</p> : marked && <p className="text-caption text-muted">{careerGoal.markNote}</p>}
      </Step>
    </section>
  );
}
