"use client";

// 시간표 내보내기: 되돌리기 · 그림 · 캘린더 · 비우기 · 수강신청 때 적을 과목 목록. 놓은 과목이 있을 때만 보인다(D-044).
import { Section } from "@/components/page";
import { Button } from "@/components/ui";
import type { PlanEntry } from "@/lib/timetable";
import { t } from "../grid";

export function ExportSection({
  entries,
  lines,
  label,
  hasDates,
  reflected,
  onUndo,
  onPng,
  onIcs,
  onClear,
  onCopy,
  onRoadmap,
}: {
  entries: readonly PlanEntry[];
  /** 수강신청 때 적을 과목코드와 분반 */
  lines: readonly string[];
  label: string;
  /** 학사일정에 그 학기 개강 · 종강이 있는지(캘린더 파일을 만들 수 있는지) */
  hasDates: boolean;
  reflected: boolean;
  onUndo: () => void;
  onPng: () => void;
  onIcs: () => void;
  onClear: () => void;
  onCopy: () => void;
  onRoadmap: () => void;
}) {
  return (
    <Section title={t.export} className="mt-6">
      <div className="flex flex-wrap gap-2">
        {reflected && (
          <Button
            kind="secondary"
            icon="undo"
            onClick={onUndo}
          >
            {t.undo}
          </Button>
        )}
        <Button
          kind="secondary"
          icon="download"
          onClick={onPng}
          disabled={entries.length === 0}
        >
          {t.png}
        </Button>
        <Button
          kind="secondary"
          icon="calendar"
          onClick={onIcs}
          disabled={!hasDates || entries.every((e) => e.meetings.length === 0)}
        >
          {t.ics}
        </Button>
        <Button
          kind="ghost"
          onClick={onClear}
        >
          {t.clear}
        </Button>
      </div>
      <p className="mt-2 text-caption text-muted">{t.pngNote}</p>
      {!hasDates && (
        <p className="mt-1 text-caption text-warn" data-tt-ics-blocked>
          {t.icsBlocked(label)}
        </p>
      )}
      <h3 className="mt-4 text-body font-bold text-ink">{t.list}</h3>
      {lines.length === 0 ? (
        <p className="text-caption text-muted">{t.icsEmpty}</p>
      ) : (
        <>
          <ul
            className="mt-1 space-y-0.5 text-caption tabular-nums"
            data-tt-reglist
          >
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <div className="mt-1">
            <Button kind="ghost" size="sm" onClick={onCopy}>
              {t.listCopy}
            </Button>
          </div>
        </>
      )}
      <p className="mt-4 text-caption">
        <button
          type="button"
          className="min-h-[44px] font-bold text-blue underline underline-offset-4"
          onClick={onRoadmap}
        >
          {t.toRoadmap}
        </button>
      </p>
    </Section>
  );
}
