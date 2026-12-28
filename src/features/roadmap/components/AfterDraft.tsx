'use client';

// 졸업 후 5년 초안(RM-2, 졸업 후 5년 시트 안). 목표가 있으면 목표와 이어지는 선배·추천 로드맵의 졸업 후 계획(원문 그대로), 목표 패키지의 자격증·가까운 대학원 학과에서
// 연차별 한 줄을 제안한다(lib/career afterDraft). 자료가 없으면 예시 문장 틀(빈칸 채우기)만 준다. 학생이 받아 쓴 줄은 위의 칸에서 고치고 지울 수 있다.
import { useMemo } from 'react';
import { careerGoal } from '@/content/careerGoal';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Button } from '@/components/ui';
import { afterDraft, type AfterDraftLine, type CareerPackage, type GoalLinks, type RoadmapGoal } from '@/lib/career';
import type { Roadmap } from '@/lib/roadmap';
import { useApp } from '@/features/demo/appContext';

const d = ko.roadmapReview.afterDraft;

/** 자료에서 온 줄 사이의 빈 연차: 1년 차(책자의 진출 분야나 직접 정하기)와 5년 차(직접 채울 자리). 문장만 주고 회사 · 연봉은 지어내지 않는다(D-056) */
type Line = AfterDraftLine | { year: number; kind: 'todo'; text: string; from: string };
function withTodo(lines: readonly AfterDraftLine[], goal: string, pkg: CareerPackage): Line[] {
  const t = careerGoal.after;
  const w = pkg.workplaces[0];
  const todo: Line[] = [
    { year: 1, kind: 'todo', text: w ? t.work(w.names) : t.start(goal), from: w ? t.workFrom(w.unitName, w.page) : t.todoFrom },
    { year: 5, kind: 'todo', text: t.review(goal), from: t.todoFrom },
  ];
  return [...lines, ...todo.filter((x) => !lines.some((l) => l.year === x.year))].sort((a, b) => a.year - b.year);
}
const textOf = (l: Line): string => (l.kind === 'todo' ? l.text : l.kind === 'shared' ? l.text : l.kind === 'cert' ? d.cert(l.name) : d.grad(l.name));
const fromOf = (l: Line): string => (l.kind === 'todo' ? l.from : l.kind === 'shared' ? d.from[l.origin] : l.kind === 'cert' ? d.certFrom : d.gradFrom);

export function AfterDraft({ roadmap, goal, pkg, links, onGrad }: { roadmap: Roadmap; goal: RoadmapGoal; pkg: CareerPackage | null; links: GoalLinks | null; /** 대학원 갈까?(학석사연계·대학원 안내)로 */ onGrad: () => void }) {
  const { updateRoadmap, showToast } = useApp();
  const draft = useMemo(() => (goal.kind === 'job' && pkg ? { lines: withTodo(afterDraft(goal.job, pkg, links).lines, goal.job.name, pkg) } : null), [goal, pkg, links]);
  const filled = new Set(roadmap.afterGraduation.filter((a) => a.text.trim()).map((a) => a.year));
  const write = (lines: Line[]) => {
    if (lines.length === 0) return;
    const years = new Set(lines.map((l) => l.year));
    updateRoadmap(roadmap.id, (r) => ({ ...r, afterFor: undefined, afterGraduation: [...r.afterGraduation.filter((a) => !years.has(a.year)), ...lines.map((l) => ({ year: l.year, text: textOf(l) }))].sort((a, b) => a.year - b.year) }));
    showToast(d.used(lines.length));
  };
  const hasGrad = (pkg?.grad.length ?? 0) > 0;
  return (
    <div className="space-y-2 border-t border-line-soft p-4" data-after-draft>
      {draft ? (
        <>
          <p className="text-body font-bold text-deep">{d.title}</p>
          <p className="text-caption text-muted">{careerGoal.after.sub}</p>
          <ul className="space-y-1">
            {draft.lines.map((l) => (
              <li key={l.year} className="flex items-center gap-2 rounded-box bg-tint2 px-2 py-1">
                <span className="min-w-0 flex-1">
                  <span className="block text-caption text-ink">
                    <b className="tabular-nums">{ko.roadmapMap.afterYear(l.year)}</b> {textOf(l)}
                  </span>
                  <span className="block text-small text-muted">{fromOf(l)}</span>
                </span>
                <button type="button" onClick={() => write([l])} className="hdh-press inline-flex min-h-[44px] flex-none items-center gap-1 text-caption font-bold text-blue">
                  <Icon name="plus" size={16} />
                  {d.use}
                </button>
              </li>
            ))}
          </ul>
          {draft.lines.some((l) => !filled.has(l.year)) && (
            <Button kind="secondary" size="sm" onClick={() => write(draft.lines.filter((l) => !filled.has(l.year)))}>
              {d.useAll}
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="text-body font-bold text-deep">{d.templateTitle}</p>
          <p className="text-caption text-muted">{d.templateSub}</p>
          <ul className="space-y-1" data-after-template>
            {d.template.map((t, i) => (
              <li key={t} className="rounded-box bg-tint2 px-2 py-2 text-caption text-ink">
                <b className="tabular-nums">{ko.roadmapMap.afterYear(i + 1)}</b> {t}
              </li>
            ))}
          </ul>
        </>
      )}
      {hasGrad && (
        <button type="button" onClick={onGrad} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
          {d.gradLink}
          <Icon name="chevron-right" size={16} />
        </button>
      )}
    </div>
  );
}
