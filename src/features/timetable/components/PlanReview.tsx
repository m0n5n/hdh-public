"use client";

// 판 비교와 로드맵에 반영(D-044): 놓은 과목이 있거나 방금 반영했을 때만 보인다.
import { ko } from "@/content/ko";
import { Section } from "@/components/page";
import { Button } from "@/components/ui";
import { t } from "../grid";
import type { compareView } from "../viewModel";

type Row = ReturnType<typeof compareView>[number];
const COLUMNS = ["plan", "credits", "daysOff", "longest", "first", "evening", "conflicts", "only"] as const;

export function PlanReview({
  rows,
  active,
  empty,
  reflected,
  onReflect,
  onRoadmap,
}: {
  /** 보이는 판(판이 하나면 표를 그리지 않는다) */
  rows: readonly Row[];
  active: Row;
  /** 지금 판에 놓은 과목이 없는지 */
  empty: boolean;
  reflected: boolean;
  onReflect: () => void;
  onRoadmap: () => void;
}) {
  return (
    <div className="contest-timetable-review">
      <h2 className="text-section font-bold text-deep">{ko.contestDesign.plan}</h2>
      <p className="mb-2 text-body font-bold text-ink">
        {t.planNow(active.id, active.credits)}
      </p>
      {/* AL-5: 모든 판이 비었으면 비교할 것이 없어 표를 두지 않는다 */}
      {rows.length > 1 && (
      <Section
        title={t.compare}
        collapsible
        summary={t.planName(active.id)}
        className="contest-timetable-comparison"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-caption" data-tt-compare>
            <caption className="sr-only">{t.compare}</caption>
            <thead>
              <tr className="text-left text-muted">
                {COLUMNS.map((k) => (
                  <th key={k} scope="col" className="px-2 py-1 font-bold">
                    {t.compareCols[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className={`border-t border-line-soft ${r.id === active.id ? "font-bold" : ""}`}
                >
                  <th scope="row" className="px-2 py-1 text-left">
                    {r.name}
                  </th>
                  <td className="px-2 py-1 tabular-nums">{r.credits}</td>
                  <td className="px-2 py-1">{r.daysOff}</td>
                  <td className="px-2 py-1">{r.longest}</td>
                  <td className="px-2 py-1 tabular-nums">{r.first}</td>
                  <td className="px-2 py-1 tabular-nums">{r.evening}</td>
                  <td className="px-2 py-1 tabular-nums">{r.conflicts}</td>
                  <td className="px-2 py-1 break-keep">{r.only}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      )}

      <div className="contest-timetable-apply">
        <Button kind="primary" icon="check" onClick={onReflect} disabled={empty}>
          {t.reflect}
        </Button>
        {reflected && <Button kind="secondary" icon="roadmap" onClick={onRoadmap}>{ko.contestDesign.reflected}</Button>}
      </div>
    </div>
  );
}
