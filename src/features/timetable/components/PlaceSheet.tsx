"use client";

import { useState } from "react";
import { Button, FIELD } from "@/components/ui";
import {
  FIRST_START,
  place,
  removeMeeting,
  slotAt,
  slotsOf,
  type Day,
  type PlanEntry,
} from "@/lib/timetable";
import { hhmm, t } from "../grid";
import { whenText, type TimetableCard } from "../viewModel";

/** 짧게 누르기 · 클릭 시트: 요일 · 시간(또는 분반)을 골라 놓기, 놓은 수업 빼기. 끌기를 못 쓰는 사람의 다른 길 */
export function PlaceSheet({
  card,
  entries,
  days,
  onPlace,
}: {
  card: TimetableCard;
  entries: PlanEntry[];
  days: readonly Day[];
  onPlace: (next: PlanEntry[], code: string, index: number | null) => void;
}) {
  const [day, setDay] = useState<Day>(days[0]);
  const [start, setStart] = useState<number>(
    slotsOf(days[0])[0]?.start ?? FIRST_START,
  );
  const [section, setSection] = useState<string>(
    card.course?.sections[0]?.id ?? "",
  );
  const mine = entries.find((e) => e.code === card.code);
  if (card.outsideCap)
    return (
      <p className="text-caption text-muted">
        {t.summary.outside(card.credits)}
      </p>
    );
  return (
    <div className="space-y-4 text-caption" data-tt-sheet>
      <p className="text-muted">
        {card.timed ? card.sub : `${t.noTime} · ${card.sub}`}
      </p>
      {card.timed && card.course ? (
        <label className="block">
          <span className="mb-1 block font-bold text-muted">
            {t.sheetSection}
          </span>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className={`w-full ${FIELD}`}
          >
            {card.course.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} · {s.meetings.map((m) => whenText(m)).join(", ")}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block font-bold text-muted">
              {t.sheetDay}
            </span>
            <select
              value={day}
              onChange={(e) => {
                const d = Number(e.target.value) as Day;
                setDay(d);
                setStart(slotAt(d, start)?.start ?? FIRST_START);
              }}
              className={`w-full ${FIELD}`}
              data-tt-sheet-day
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {t.days[d]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-bold text-muted">
              {t.sheetTime}
            </span>
            <select
              value={start}
              onChange={(e) => setStart(Number(e.target.value))}
              className={`w-full ${FIELD}`}
              data-tt-sheet-time
            >
              {slotsOf(day).map((s) => (
                <option key={s.start} value={s.start}>
                  {whenText(s)} ({hhmm(s.start)}~{hhmm(s.end)})
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <Button
        kind="primary"
        onClick={() => {
          if (card.timed && card.course) {
            const s = card.course.sections.find((x) => x.id === section);
            if (s)
              onPlace(place(entries, card, { section: s }), card.code, null);
            return;
          }
          const slot = slotsOf(day).find((s) => s.start === start);
          if (!slot) return;
          const next = place(entries, card, { slot });
          onPlace(
            next,
            card.code,
            (next.find((e) => e.code === card.code)?.meetings.length ?? 1) - 1,
          );
        }}
        data-tt-sheet-place
      >
        {t.sheetPlace}
      </Button>
      {mine && mine.meetings.length > 0 && (
        <ul className="space-y-1">
          {mine.meetings.map((m, i) => (
            <li
              key={`${m.day}-${m.start}`}
              className="flex items-center justify-between gap-2"
            >
              <span>{whenText(m)}</span>
              <Button
                kind="ghost"
                size="sm"
                onClick={() =>
                  onPlace(
                    removeMeeting(
                      entries,
                      card.code,
                      mine.sectionId === null ? i : null,
                    ),
                    card.code,
                    null,
                  )
                }
              >
                {t.sheetRemove}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
