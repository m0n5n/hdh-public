'use client';

// 보드 바로 아래 한 줄(D-054 → AO-2): 졸업 → 목표. 큰 칸 셋이던 것을 한 줄로 줄이고, 졸업 뒤 계획은 적고 싶은 학생만 연다.
// 값은 이미 센 것만 쓴다(목표 준비 goalLinks, 졸업 시기 점검판). 숫자를 새로 만들지 않는다.
import { careerGoal } from '@/content/careerGoal';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import type { CareerPackage, GoalItem, GoalLinks, RoadmapGoal } from '@/lib/career';
import type { Roadmap } from '@/lib/roadmap';

const t = careerGoal.lane;
const KINDS: readonly GoalItem['kind'][] = ['course', 'program', 'cert'];

export function GoalLane({ goal, links, graduation, after, stale, onKeep, fromTracks, marked, onGoal, onAfter }: { goal: RoadmapGoal; links: GoalLinks | null; graduation: string | null; after: Roadmap['afterGraduation']; /** 다른 목표일 때 적은 5년 계획이면 그 목표 */ stale: string | null; onKeep: () => void; fromTracks: CareerPackage['fromTracks']; /** 보드에 목표 표시가 하나라도 있는지 */ marked: boolean; onGoal: () => void; onAfter: () => void }) {
  const name = goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null;
  const lines = after.filter((a) => a.text.trim()).sort((a, b) => a.year - b.year);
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
      {/* 졸업 뒤 계획(OT의 "졸업 후 5년")은 적고 싶은 학생만 한 줄(AO-2). 적은 것이 있으면 첫 줄을 보인다 */}
      <div className="min-w-0 lg:ml-auto lg:text-right" data-goal-step="after">
        {lines.length > 0 && (
          <p className="text-caption text-ink">
            <b className="mr-1 text-muted">{t.after}</b>
            {lines[0].text}
            {lines.length > 1 && <span className="text-muted"> {t.afterMore(lines.length - 1)}</span>}
          </p>
        )}
        {stale && (
          <p className="text-caption font-semibold text-warn" data-after-stale>
            {t.stale(stale)}{' '}
            <button type="button" onClick={onKeep} className="hdh-press inline-flex min-h-[44px] items-center px-1 font-bold text-blue underline">
              {t.staleKeep}
            </button>
          </p>
        )}
        <button type="button" onClick={onAfter} className={link}>
          {lines.length > 0 ? t.afterEdit : t.afterOpen}
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </section>
  );
}
