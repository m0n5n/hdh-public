'use client';

// 비교과 "지금 계획 vs 최적 조합" 카드. 값은 optimizeViewModel에서만 받는다. 바꾸기는 대표 로드맵의 계획함 비교과만 바꾸고, 되돌리기로 바로 앞 계획을 돌려놓는다.
import { useMemo, useState } from 'react';
import { Bar, Button, Card, Chip, Details, SectionTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { competencyHue } from '@/components/palette';
import { ko } from '@/content/ko';
import { calendar } from '@/features/consult/useConsult';
import { useCalendarToday } from '@/features/calendar/store';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import type { OptimizeGoal } from '@/lib/extracurricular';
import type { Roadmap } from '@/lib/roadmap';
import { DEFAULT_GOALS, buildOptimizeViewModel } from '../optimizeViewModel';

const o = ko.optimize;

export function OptimizeCard() {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  const today = useCalendarToday();
  const [goals, setGoals] = useState<OptimizeGoal[]>([...DEFAULT_GOALS]);
  const [undo, setUndo] = useState<Roadmap | null>(null);
  const vm = useMemo(() => buildOptimizeViewModel({ student, roadmap: representative, cur, goals: new Set(goals), today, cal: calendar }), [student, representative, goals, today]);

  const toggle = (id: OptimizeGoal) => setGoals((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));
  const apply = () => {
    if (!vm.result) return;
    const next = vm.result.roadmap;
    setUndo(representative);
    updateRoadmap(representative.id, () => next);
    log('activities_optimize', { goals: goals.join(',') });
    showToast(o.applied);
  };
  const revert = () => {
    if (!undo) return;
    const prev = undo;
    updateRoadmap(prev.id, () => prev);
    setUndo(null);
    log('activities_optimize_undo');
    showToast(o.undone);
  };

  return (
    <Card>
      <SectionTitle className="mb-1">{o.title}</SectionTitle>
      <p className="text-caption text-muted">{o.lead}</p>
      <fieldset className="mt-2">
        <legend className="text-caption font-semibold text-ink">{o.goalsLabel}</legend>
        <div className="mt-1 flex flex-wrap gap-1">
          {vm.goals.map((g) => (
            <Chip key={g.id} on={g.on} onClick={() => toggle(g.id)}>
              {g.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      {vm.rows.length > 0 && (
        <table className="mt-4 w-full text-body">
          <thead>
            <tr className="text-caption text-muted">
              <th scope="col" className="py-1 text-left font-semibold" />
              <th scope="col" className="py-1 text-right font-semibold">
                {o.colNow}
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                {o.colBest}
              </th>
            </tr>
          </thead>
          <tbody>
            {vm.rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <th scope="row" className="py-2 text-left font-normal text-ink">
                  {r.label}
                </th>
                <td className="py-2 text-right tabular-nums text-muted">{r.now}</td>
                <td className={`py-2 text-right font-bold tabular-nums ${r.better ? 'text-deep' : 'text-ink'}`}>
                  <span className="inline-flex items-center gap-1">
                    {r.better && <Icon name="check" size={16} />}
                    {r.best}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {vm.notes.map((n) => (
        <p key={n} className="mt-2">
          <Tag tone="info" icon="info">
            {n}
          </Tag>
        </p>
      ))}

      {vm.result && (
        <>
          <h3 className="mt-4 text-body font-bold text-ink">{o.picksTitle}</h3>
          {vm.picks.length === 0 ? (
            <p className="mt-1 text-caption text-muted">{o.picksEmpty}</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {vm.picks.map((p) => (
                <li key={p.key} className="rounded-box border border-line px-4 py-2">
                  <p className="text-body font-bold text-ink">{p.name}</p>
                  <p className="text-caption text-muted">{p.meta}</p>
                  <p className="text-caption text-ink">{p.reason}</p>
                  {(p.examOverlap || p.sessionsUnknown) && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {p.examOverlap && (
                        <Tag tone="warn" icon="alert">
                          {o.examOverlap}
                        </Tag>
                      )}
                      {p.sessionsUnknown && <Tag tone="gray">{o.sessionsUnknown}</Tag>}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {vm.competencies.length > 0 && (
            <>
              <h3 className="mt-4 text-body font-bold text-ink">{o.competencyTitle}</h3>
              <div className="mt-1 space-y-1">
                {vm.competencies.map((c) => (
                  <div key={c.id} className="text-caption">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-ink">
                        <span aria-hidden className={`h-2 w-2 rounded-full ${competencyHue(c.id).solid}`} />
                        {c.name}
                      </span>
                      <span className="tabular-nums text-muted">
                        {c.now} → <b className="text-ink">{c.best}</b>
                      </span>
                    </div>
                    <Bar value={c.best} max={vm.competencyMax} label={`${c.name} ${c.now} → ${c.best}`} hue={competencyHue(c.id)} />
                  </div>
                ))}
              </div>
              <p className="mt-1 text-caption text-muted">{o.competencyNote}</p>
            </>
          )}
        </>
      )}

      <div className="mt-4 flex flex-col gap-1">
        {vm.canApply && (
          <Button full onClick={apply}>
            {o.apply}
          </Button>
        )}
        {undo && (
          <Chip tone="action" onClick={revert}>
            {o.undo}
          </Chip>
        )}
      </div>
      <Details className="mt-1">
        {vm.basis.map((b) => (
          <p key={b}>{b}</p>
        ))}
      </Details>
    </Card>
  );
}
