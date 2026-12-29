'use client';

// 보드 바로 아래 한 줄(D-054 → AO-2 → D-062): 졸업 → 목표 → 졸업하고 뭘 할까요?
// 값은 이미 센 것만 쓴다(목표 준비 goalLinks, 졸업 시기 점검판). 숫자를 새로 만들지 않는다.
import { afterRoad as r } from '@/content/afterRoad';
import { careerGoal } from '@/content/careerGoal';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import type { CareerPackage, GoalItem, GoalLinks, RoadmapGoal } from '@/lib/career';
import type { Roadmap } from '@/lib/roadmap';
import { ROADS, type RoadId } from '../roads';

const t = careerGoal.lane;
const KINDS: readonly GoalItem['kind'][] = ['course', 'program', 'cert'];

export function GoalLane({ goal, links, graduation, roadmap, stale, onKeep, fromTracks, marked, onGoal, onRoad }: { goal: RoadmapGoal; links: GoalLinks | null; graduation: string | null; roadmap: Pick<Roadmap, 'afterGraduation' | 'afterRoad'>; /** 다른 목표일 때 고른 길이면 그 목표 이름 */ stale: string | null; onKeep: () => void; fromTracks: CareerPackage['fromTracks']; /** 보드에 과녁 표시가 하나라도 있는지 */ marked: boolean; onGoal: () => void; onRoad: (id: RoadId) => void }) {
  const name = goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null;
  const first = roadmap.afterGraduation.find((a) => a.text.trim());
  const road = roadmap.afterRoad;
  const prep = links ? KINDS.flatMap((k) => {
    const all = links.items.filter((i) => i.kind === k);
    return all.length > 0 ? [t.prep(ko.roadmapGoal.kindName[k], all.filter((i) => i.state !== 'missing').length, all.length)] : [];
  }) : [];
  const link = 'hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue';
  return (
    <section aria-label={t.label} className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-card bg-card px-4 py-2" data-goal-lane>
      {graduation && (
        <p className="flex items-center gap-2 text-body font-bold text-deep" data-goal-step="graduation">
          <span className="text-caption text-muted">{t.graduation}</span>
          {graduation}
          <Icon name="chevron-right" size={16} className="text-muted" />
        </p>
      )}
      <div className="min-w-0" data-goal-step="goal">
        <p className={`text-body [overflow-wrap:anywhere] ${name ? 'font-bold text-deep' : 'text-ink'}`}>
          <span className="mr-2 text-caption font-bold text-muted">{t.goal}</span>
          {name ?? t.goalNone}
        </p>
        {goal.kind === 'job' && links && <p className="text-caption tabular-nums text-muted">{prep.length > 0 ? t.prepLead(prep.join(' · ')) : t.prepNone}</p>}
        {fromTracks.length > 0 ? <p className="text-caption text-muted">{careerGoal.fromTracks(fromTracks)}</p> : marked && <p className="text-caption text-muted">{careerGoal.markNote}</p>}
      </div>
      <button type="button" onClick={onGoal} className={link}>
        {name ? t.goalOpen : t.goalPick}
        <Icon name="chevron-right" size={16} />
      </button>
      {/* 졸업 뒤 길(OT의 "졸업 후 5년"): 적는 칸 대신 취업 · 대학원 가운데 하나를 고른다(D-062) */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 lg:ml-auto" data-goal-step="after">
        {road ? (
          <>
            <p className="min-w-0 text-body text-ink [overflow-wrap:anywhere]">
              <span className="mr-2 text-caption font-bold text-muted">{r.lane.after}</span>
              <b className="text-deep">{r.name[road]}</b>
              {first && <span className="block text-caption text-muted">{r.year(first.year)} {first.text}</span>}
            </p>
            <button type="button" onClick={() => onRoad(road)} className={link}>
              {r.lane.open}
              <Icon name="chevron-right" size={16} />
            </button>
          </>
        ) : (
          <>
            <p className="text-body font-bold text-deep">{r.title}</p>
            <span className="flex gap-2">
              {ROADS.map((id) => (
                <button key={id} type="button" data-road={id} onClick={() => onRoad(id)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box bg-tint px-4 text-body font-bold text-blue">
                  {r.name[id]}
                  <Icon name="chevron-right" size={16} />
                </button>
              ))}
            </span>
          </>
        )}
        {stale && (
          <p className="w-full text-caption font-semibold text-warn" data-after-stale>
            {r.lane.stale(stale)}{' '}
            <button type="button" onClick={onKeep} className="hdh-press inline-flex min-h-[44px] items-center px-1 font-bold text-blue underline">
              {r.lane.keep}
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
