"use client";

// 주간 격자(월~금, 토요일 수업이 있으면 토요일까지): 교시 칸, 분반 자리, 추천 미리보기, 놓인 수업, 끌고 있는 조각.
import {
  type HTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui";
import {
  FIRST_START,
  LAST_END,
  lanes,
  nearestSection,
  slotAt,
  slotsOf,
  type Day,
  type Meeting,
  type PlanEntry,
  type Slot,
} from "@/lib/timetable";
import { conflictedCodes, hhmm, hours, posOf, t, type DragSource, type DragState, type KbState } from "../grid";
import { whenText, type TimetableCard } from "../viewModel";

export function TimetableGrid({
  ref,
  entries,
  days,
  ppm,
  zoom,
  onZoom,
  gridPointers,
  drag,
  kb,
  preview,
  cardOf,
  nameOf,
  onPointerDown,
  onKey,
  onOpen,
}: {
  ref: Ref<HTMLDivElement>;
  entries: readonly PlanEntry[];
  days: readonly Day[];
  /** 1분의 높이(px) */
  ppm: number;
  zoom: number;
  onZoom: (by: number) => void;
  gridPointers: Pick<HTMLAttributes<HTMLDivElement>, "onPointerDown" | "onPointerMove" | "onPointerUp">;
  drag: DragState | null;
  kb: KbState | null;
  /** 누르기 전의 추천 시간표 */
  preview: readonly PlanEntry[] | undefined;
  cardOf: (code: string) => TimetableCard | undefined;
  nameOf: (code: string) => string;
  onPointerDown: (src: DragSource) => (e: ReactPointerEvent<HTMLElement>) => void;
  onKey: (src: DragSource) => (e: ReactKeyboardEvent) => void;
  onOpen: (code: string) => void;
}) {
  const dragCard = drag ? cardOf(drag.src.code) : null;
  const ghostSections =
    dragCard?.timed && dragCard.course
      ? dragCard.course.sections
      : kb && cardOf(kb.src.code)?.timed
        ? (cardOf(kb.src.code)?.course?.sections ?? [])
        : [];
  const nearSection =
    drag?.at && dragCard?.course
      ? nearestSection(dragCard.course, drag.at)
      : kb && cardOf(kb.src.code)?.timed
        ? (cardOf(kb.src.code)?.course?.sections[kb.idx] ?? null)
        : null;
  const targetSlot: Slot | null =
    drag?.at && dragCard && !dragCard.timed
      ? slotAt(drag.at.day, drag.at.minute)
      : kb && !cardOf(kb.src.code)?.timed
        ? (slotsOf(kb.day)[kb.idx] ?? null)
        : null;
  const laneMap = lanes(
    entries.flatMap((e) =>
      e.meetings.map((m, i) => ({ key: `${e.code}-${i}`, meeting: m })),
    ),
  );
  const conflicted = new Set(conflictedCodes(entries));
  const gridH = (LAST_END - FIRST_START) * ppm;
  const pos = (m: Pick<Meeting, "start" | "end">) => posOf(m, ppm);
  return (
    <>
      <div className="mb-2 flex items-center justify-end gap-1">
        <span className="mr-auto text-caption text-muted">
          {t.zoom} {Math.round(zoom * 100)}%
        </span>
        <Button
          kind="ghost"
          size="sm"
          onClick={() => onZoom(-0.2)}
          aria-label={t.zoomOut}
        >
          −
        </Button>
        <Button
          kind="ghost"
          size="sm"
          onClick={() => onZoom(0.2)}
          aria-label={t.zoomIn}
        >
          +
        </Button>
      </div>
      <div
        className="flex border-b border-line pl-10 text-center text-caption font-bold text-muted"
        aria-hidden="true"
      >
        {days.map((d) => (
          <span key={d} className="flex-1">
            {t.days[d]}
          </span>
        ))}
      </div>
      <div
        ref={ref}
        data-label-width="40"
        data-tt-grid
        data-guide="timetable-grid"
        className="relative touch-pan-y select-none"
        style={{ height: gridH }}
        {...gridPointers}
      >
        {hours.map((m) => (
          <div
            key={m}
            className="absolute left-0 right-0 border-t border-line-soft"
            style={{ top: (m - FIRST_START) * ppm }}
            aria-hidden="true"
          >
            <span className="absolute -top-2 left-0 w-9 text-right text-[11px] tabular-nums text-muted">
              {hhmm(m)}
            </span>
          </div>
        ))}
        <div className="absolute inset-y-0 left-10 right-0 flex">
          {days.map((d) => (
            <div
              key={d}
              className="relative flex-1 border-l border-line-soft"
              data-tt-day={d}
            >
              {slotsOf(d).map((s) => (
                <div
                  key={s.start}
                  className="absolute inset-x-0.5 rounded-sm bg-band/60"
                  style={pos(s)}
                  aria-hidden="true"
                >
                  {s.period && ppm >= 0.8 && (
                    <span className="absolute right-1 top-0.5 text-[10px] text-muted">
                      {s.period}
                    </span>
                  )}
                </div>
              ))}
              {ghostSections.flatMap((s) =>
                s.meetings
                  .filter((m) => m.day === d)
                  .map((m) => (
                    <div
                      key={`${s.id}-${m.start}`}
                      data-tt-ghost
                      className={`absolute inset-x-1 rounded-box border-2 border-dashed ${nearSection?.id === s.id ? "border-blue bg-blue/10" : "border-line"}`}
                      style={pos(m)}
                      aria-hidden="true"
                    />
                  )),
              )}
              {/* 추천 미리보기: 누를 수 없는 연한 칸(문장은 위 "추천 시간표 미리보기"가 읽힌다) */}
              {preview?.flatMap((e) =>
                e.meetings
                  .filter((m) => m.day === d)
                  .map((m) => (
                    <div
                      key={`preview-${e.code}-${m.start}`}
                      data-tt-preview={e.code}
                      className="pointer-events-none absolute inset-x-0.5 overflow-hidden rounded-box border-2 border-dashed border-line bg-tint px-1 py-0.5 text-left text-[12px] leading-tight"
                      style={pos(m)}
                      aria-hidden="true"
                    >
                      <span className="block break-keep font-semibold text-muted">
                        {nameOf(e.code)}
                      </span>
                    </div>
                  )),
              )}
              {targetSlot && targetSlot.day === d && (
                <div
                  data-tt-target
                  className="absolute inset-x-1 rounded-box border-2 border-dashed border-blue bg-blue/10"
                  style={pos(targetSlot)}
                  aria-hidden="true"
                />
              )}
              {entries.flatMap((e) =>
                e.meetings.map((m, i) => {
                  if (m.day !== d) return null;
                  const l = laneMap.get(`${e.code}-${i}`) ?? {
                    col: 0,
                    cols: 1,
                  };
                  const dragging =
                    drag?.src.kind === "block" &&
                    drag.src.code === e.code &&
                    drag.src.index === i;
                  const bad = conflicted.has(e.code);
                  const src: DragSource = {
                    kind: "block",
                    code: e.code,
                    index: i,
                  };
                  return (
                    <button
                      key={`${e.code}-${i}`}
                      type="button"
                      data-tt-block={e.code}
                      data-conflict={bad || undefined}
                      aria-label={t.blockAria(nameOf(e.code), whenText(m))}
                      aria-describedby="tt-kb-help"
                      onPointerDown={onPointerDown(src)}
                      onKeyDown={onKey(src)}
                      onClick={() => onOpen(e.code)}
                      className={`absolute overflow-hidden rounded-box border-2 px-1 py-0.5 text-left text-[12px] leading-tight motion-safe:transition-[top,left] ${bad ? "border-danger bg-danger-bg" : "border-blue/40 bg-blue-soft"} ${dragging ? "opacity-40" : ""} ${kb?.src.code === e.code ? "ring-2 ring-blue" : ""}`}
                      style={{
                        ...pos(m),
                        left: `calc(${(100 / l.cols) * l.col}% + 2px)`,
                        width: `calc(${100 / l.cols}% - 4px)`,
                      }}
                    >
                      <span className="block break-keep font-bold text-ink">
                        {nameOf(e.code)}
                      </span>
                    </button>
                  );
                }),
              )}
            </div>
          ))}
        </div>
      </div>
      {drag &&
          dragCard &&
          createPortal(
            <div
              aria-hidden="true"
              data-tt-dragging
              className="pointer-events-none fixed left-0 top-0 z-50 rounded-box border-2 border-blue bg-surface px-2 py-1 text-caption font-bold text-ink shadow-lg"
              style={{
                width: drag.w,
                transform: `translate3d(${drag.x - drag.dx}px, ${drag.y - drag.dy}px, 0)`,
              }}
            >
              {dragCard.name}
              {drag.at && (
                <span className="block font-normal text-muted">
                  {dragCard.timed && nearSection
                    ? `${t.sheetSection} ${nearSection.id}`
                    : targetSlot
                      ? whenText(targetSlot)
                      : ""}
                </span>
              )}
            </div>,
            document.body,
          )}
    </>
  );
}
