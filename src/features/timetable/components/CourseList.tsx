"use client";

// 넣을 과목 목록: 로드맵의 그 학기 과목 카드와 과목 찾기. 카드는 끌거나 눌러서 넣는다.
import {
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import { Button, FIELD, Tag } from "@/components/ui";
import { courseRows } from "@/content/courseRows";
import type { BoardTone } from "@/features/roadmap/board";
import { RemainingList } from "@/features/roadmap/components/RemainingList";
import type { RemainingUnitView } from "@/features/roadmap/remaining";
import { classHoursOf } from "@/lib/curriculum/class-hours";
import { timetableData } from "@/lib/timetable";
import { t, type DragSource } from "../grid";
import type { TimetableCard } from "../viewModel";

export function CourseList({
  ref,
  cards,
  data,
  picked,
  onPointerDown,
  onKey,
  onOpen,
  onAdd,
  remaining,
  tones,
}: {
  ref: Ref<HTMLDivElement>;
  cards: readonly TimetableCard[];
  data: ReturnType<typeof timetableData>;
  /** 키보드로 집고 있는 과목 */
  picked: string | undefined;
  onPointerDown: (src: DragSource) => (e: ReactPointerEvent<HTMLElement>) => void;
  onKey: (src: DragSource) => (e: ReactKeyboardEvent) => void;
  onOpen: (code: string) => void;
  /** 찾은 과목을 목록에 더한다 */
  onAdd: (code: string) => void;
  /** 이 학기에 열리는 내 트랙의 남은 과목(목록에 이미 있는 것은 뺀다) */
  remaining: readonly RemainingUnitView[];
  tones: Record<string, BoardTone>;
}) {
  const [query, setQuery] = useState("");
  const found =
    query.trim().length >= 2
      ? data.courses
          .filter(
            (c) =>
              (c.name.includes(query.trim()) ||
                c.code.includes(query.trim().toUpperCase())) &&
              !cards.some((x) => x.code === c.code),
          )
          .slice(0, 6)
      : [];
  const cardButton = (c: TimetableCard) => (
    <li key={c.code}>
      <button
        type="button"
        data-tt-card={c.code}
        aria-disabled={c.outsideCap || undefined}
        aria-describedby="tt-kb-help"
        onPointerDown={onPointerDown({ kind: "card", code: c.code })}
        onKeyDown={onKey({ kind: "card", code: c.code })}
        onClick={() => onOpen(c.code)}
        className={`hdh-press flex min-h-[56px] w-full touch-pan-y select-none flex-col items-start gap-1 rounded-box border px-3 py-2 text-left ${picked === c.code ? "border-blue ring-2 ring-blue" : "border-line"} ${c.outsideCap ? "opacity-70" : "cursor-grab bg-surface"}`}
      >
        <span className="flex w-full items-start justify-between gap-2">
          <span className="break-keep font-bold text-ink">{c.name}</span>
          <span className="shrink-0 tabular-nums text-caption text-muted">
            {c.credits}학점
          </span>
        </span>
        {c.badges.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {c.badges.map((b) => (
              <Tag
                key={b}
                tone={
                  b === "late" ? "warn" : b === "required" ? "strong" : "gray"
                }
              >
                {t.badge[b]}
              </Tag>
            ))}
          </span>
        )}
        <span
          className={`text-caption ${c.timed || c.outsideCap ? "text-muted" : "text-warn"}`}
          data-tt-time={c.timed ? "yes" : "no"}
        >
          {!c.timed && !c.outsideCap && (
            <span className="font-bold">{t.noTime} · </span>
          )}
          {c.sub}
          {!c.outsideCap && courseRows.hours(classHoursOf(c.code)) && ` · ${courseRows.hours(classHoursOf(c.code))}`}
          {c.placed > 0 && ` · ${t.placedTimes(c.placed)}`}
        </span>
      </button>
    </li>
  );

  return (
    <div ref={ref} data-tt-list className="space-y-3">
      <p className="text-caption text-muted">{t.listHint}</p>
      {cards.length === 0 && (
        <p className="text-caption text-muted">{t.listEmpty}</p>
      )}
      <ul className="space-y-2">{cards.map(cardButton)}</ul>
      {remaining.length > 0 && (
        <details data-tt-remaining className="rounded-box border border-line px-3">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-caption font-bold text-blue">{courseRows.remaining.inTerm}</summary>
          <p className="mb-2 text-caption text-muted">{courseRows.remaining.inTermHint}</p>
          <RemainingList units={remaining} tones={tones} onAdd={(r) => onAdd(r.code)} addLabel={courseRows.remaining.toList} />
        </details>
      )}
      <label className="block text-caption">
        <span className="mb-1 block font-bold text-muted">{t.search}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className={`w-full ${FIELD}`}
        />
      </label>
      {found.length > 0 && (
        <ul className="space-y-1">
          {found.map((c) => (
            <li key={c.code}>
              <Button
                kind="ghost"
                size="sm"
                icon="plus"
                onClick={() => {
                  onAdd(c.code);
                  setQuery("");
                }}
              >
                {t.searchAdd(c.name)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
