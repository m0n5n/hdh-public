"use client";

// 판(A · B · C) 고르기와 추천으로 채우기. 판이 하나면 고르는 줄을 그리지 않는다(AN-4). 추천은 "이대로 쓰기"를 눌러야 판에 저장된다(AL-5).
import { Button } from "@/components/ui";
import { PLAN_IDS } from "@/lib/timetable";
import { t } from "../grid";
import type { compareView } from "../viewModel";

type Row = ReturnType<typeof compareView>[number];

export function PlanPicker({
  rows,
  active,
  hasCourses,
  canFill,
  preview,
  filled,
  onPick,
  onFill,
  onSkipPreview,
  onUndoFill,
  onSecond,
  onCopyTo,
}: {
  rows: readonly Row[];
  active: Row["id"];
  /** 지금 판에 놓은 과목이 있는지 */
  hasCourses: boolean;
  canFill: boolean;
  /** 추천 미리보기 한 줄. 미리보기가 아니면 없다 */
  preview: string | undefined;
  /** 방금 추천으로 채운 결과 한 줄 */
  filled: string | undefined;
  onPick: (id: Row["id"]) => void;
  onFill: () => void;
  onSkipPreview: () => void;
  onUndoFill: () => void;
  onSecond: () => void;
  onCopyTo: (id: Row["id"]) => void;
}) {
  return (
    <div className="mb-4" data-guide="timetable-plans" data-contest-plans>
      {rows.length > 1 && (
      <div role="group" aria-label={t.plans} className="contest-plan-cards">
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={r.id === active}
            onClick={() => onPick(r.id)}
          >
            <strong>{r.name}</strong>{" "}
            <span className="grid">
              {r.empty ? (
                <small>{t.planEmpty}</small>
              ) : (
                <>
                  <span>{r.credits}</span>{" "}
                  <small>{t.planOff(r.daysOff)}</small>
                </>
              )}
            </span>
          </button>
        ))}
      </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {preview ? (
          <>
            <p className="w-full text-body font-bold text-deep sm:mr-2 sm:w-auto" data-tt-preview-note>
              {preview}
            </p>
            <Button size="sm" onClick={onFill} guide="timetable-fill">
              {t.previewUse}
            </Button>
            <Button kind="secondary" size="sm" onClick={onSkipPreview}>
              {t.previewSkip}
            </Button>
          </>
        ) : (
          canFill && (
            <Button kind="secondary" size="sm" onClick={onFill} guide="timetable-fill">
              {t.fill}
            </Button>
          )
        )}
        {filled && (
          <Button
            kind="secondary"
            size="sm"
            icon="undo"
            onClick={onUndoFill}
          >
            {t.fillUndo}
          </Button>
        )}
        {!preview && rows.length === 1 && hasCourses && (
          <Button
            kind="ghost"
            size="sm"
            onClick={onSecond}
          >
            {t.makeSecond}
          </Button>
        )}
        {!preview && rows.length > 1 && PLAN_IDS.filter((id) => id !== active).map((id) => (
          <Button
            key={id}
            kind="ghost"
            size="sm"
            onClick={() => onCopyTo(id)}
          >
            {t.copyTo(id)}
          </Button>
        ))}
      </div>
      <p role="status" className="text-caption font-bold text-ink" data-tt-filled>
        {filled}
      </p>
    </div>
  );
}
