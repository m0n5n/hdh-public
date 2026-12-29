'use client';

// "졸업하고 뭘 할까요?" 시트(D-062). 취업 · 대학원을 바꿔 가며 보고, 하나를 고르면 졸업 전에 할 일이 로드맵에 들어간다. 적는 칸은 없다.
// 졸업 전 학기에서 졸업 뒤 5년까지 한 줄로 이어 그린다. 계산은 ../afterRoad.ts.
import { useMemo } from 'react';
import { afterRoad as t } from '@/content/afterRoad';
import { Icon } from '@/components/icons';
import { Button, Segmented } from '@/components/ui';
import type { CareerPackage, PackageData } from '@/lib/career';
import type { Roadmap } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { gradEligibility } from '@/features/grad/viewModel';
import { buildRoad, takeRoad, type RoadStep } from '../afterRoad';
import { shortTerm } from '../map';
import { ROADS, type RoadId } from '../roads';

const FACE: Record<RoadStep['state'], string> = { done: 'text-success', have: 'text-success', new: 'text-blue' };

function Line({ when, text, note, right, strong = false, last = false }: { when: string; text: string; note: string; right?: React.ReactNode; strong?: boolean; last?: boolean }) {
  return (
    <li className="flex gap-3">
      <span className="w-12 flex-none pt-0.5 text-right text-caption font-bold tabular-nums text-muted">{when}</span>
      <span aria-hidden className="flex w-3 flex-none flex-col items-center">
        <span className={`mt-1.5 h-3 w-3 flex-none rounded-full border-2 ${strong ? 'border-blue bg-blue' : 'border-blue bg-card'}`} />
        {!last && <span className="w-0.5 flex-1 bg-line" />}
      </span>
      <span className="min-w-0 flex-1 pb-3">
        <span className={`block text-body [overflow-wrap:anywhere] ${strong ? 'font-bold text-deep' : 'text-ink'}`}>{text}</span>
        <span className="block text-caption text-muted">{note}</span>
      </span>
      {right}
    </li>
  );
}

export function AfterRoadBody({ roadmap, road, onRoad, goal, pkg, data, degree, onGoal, onGrad, onTaken }: { roadmap: Roadmap; road: RoadId; onRoad: (id: RoadId) => void; goal: string | null; pkg: CareerPackage | null; data: PackageData | null; /** 예상 졸업 시기 */ degree: string | null; onGoal: () => void; onGrad: () => void; onTaken: () => void }) {
  const { student, assessment, updateRoadmap, showToast } = useApp();
  const tracks = useMemo(() => gradEligibility({ student, report: assessment.report, roadmap, cur }), [student, assessment, roadmap]);
  const view = useMemo(() => (data ? buildRoad(road, { student, roadmap, goal, pkg, data, tracks }) : null), [road, student, roadmap, goal, pkg, data, tracks]);
  const take = () => {
    if (!view) return;
    updateRoadmap(roadmap.id, (r) => takeRoad(r, view));
    showToast(t.toast(t.name[road], view.fresh));
    onTaken();
  };
  return (
    <div className="space-y-3 p-4" data-after-road={road}>
      <Segmented label={t.choose} value={road} onChange={onRoad} options={ROADS.map((id) => ({ id, label: t.name[id] }))} />
      {!goal && road === 'job' && (
        <p className="flex flex-wrap items-center gap-x-3 text-caption text-ink">
          {t.noGoal}
          <button type="button" onClick={onGoal} className="hdh-press inline-flex min-h-[44px] items-center gap-1 font-bold text-blue">
            {t.goalPick}
            <Icon name="chevron-right" size={16} />
          </button>
        </p>
      )}
      {view?.why && <p className="text-caption text-ink">{view.why}</p>}
      {view && (
        <>
          <div className="grid gap-x-8 md:grid-cols-2">
            <section>
              <h3 className="mb-2 text-body font-bold text-deep">{t.before}</h3>
              <ol data-road-steps>
                {view.steps.map((s, i) => (
                  <Line
                    key={`${s.term}:${s.name}:${i}`}
                    when={shortTerm(s.term)}
                    text={s.name}
                    note={s.note}
                    right={
                      <span data-road-state={s.state} className={`inline-flex h-6 flex-none items-center gap-1 text-small font-bold ${FACE[s.state]}`}>
                        <Icon name={s.state === 'new' ? 'plus' : 'check'} size={16} />
                        {t.state[s.state]}
                      </span>
                    }
                  />
                ))}
                <Line when="" text={t.graduate(degree)} note="" strong last />
              </ol>
            </section>
            <section>
              <h3 className="mb-2 text-body font-bold text-deep">{t.later}</h3>
              <ol data-road-lines>
                {view.lines.map((l, i) => (
                  <Line key={l.year} when={t.year(l.year)} text={l.text} note={l.from} strong={l.year === 5} last={i === view.lines.length - 1} />
                ))}
              </ol>
              {road === 'grad' && (
                <button type="button" onClick={onGrad} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
                  {t.gradOpen}
                  <Icon name="chevron-right" size={16} />
                </button>
              )}
            </section>
          </div>
          {view.drops.length > 0 && <p className="text-caption text-ink">{t.drops(view.drops.map((d) => d.name))}</p>}
          {view.chosen ? (
            <p className="flex min-h-[44px] items-center gap-2 text-body font-bold text-success" data-road-taken>
              <Icon name="check" size={20} />
              {t.taken}
            </p>
          ) : (
            <div className="sticky bottom-0 -mx-4 -mb-4 border-t border-line-soft bg-overlay px-4 py-3">
              <Button onClick={take} guide="road-take" full>
                {t.take(view.fresh)}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
