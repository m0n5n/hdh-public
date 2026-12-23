'use client';

// 한 장 지도와 졸업 후 5년 시트(여는 곳은 AM-2부터 로드맵 ⋯). 지도 그림은 내보내기 · 포트폴리오와 같은 값(map.ts)이다.
import { useMemo } from 'react';
import { ko } from '@/content/ko';
import type { CareerPackage, GoalLinks, RoadmapGoal } from '@/lib/career';
import { loadCertCatalog } from '@/lib/certifications';
import type { CriticalPath, Roadmap } from '@/lib/roadmap';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import type { CheckPanelView, ItemPlace } from '../checkPanel';
import { buildRoadmapMap } from '../map';
import { AfterDraft } from './AfterDraft';
import { AfterGraduation } from './AfterGraduation';
import { MapStrip } from './MapStrip';

export function AfterSheetBody({ roadmap, panel, places, path, goal, pkg, links, onGrad }: { roadmap: Roadmap; panel: CheckPanelView; places: Record<string, ItemPlace>; path: CriticalPath | null; goal: RoadmapGoal; pkg: CareerPackage | null; links: GoalLinks | null; onGrad: () => void }) {
  const { student } = useApp();
  const map = useMemo(
    () =>
      panel.check.combinationError
        ? null
        : buildRoadmapMap({ student, roadmap, cur, check: panel.check, places, path, goal: { name: goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null, pkg }, certNames: loadCertCatalog().certifications.map((c) => c.name) }),
    [student, roadmap, panel.check, places, path, goal, pkg],
  );
  return (
    <>
      {map && (
        <div className="p-4 pb-0" data-roadmap-map>
          <MapStrip view={map} caption={ko.roadmapBoard.mapTitle} detail after />
        </div>
      )}
      <AfterGraduation roadmap={roadmap} />
      <AfterDraft roadmap={roadmap} goal={goal} pkg={pkg} links={links} onGrad={onGrad} />
    </>
  );
}
