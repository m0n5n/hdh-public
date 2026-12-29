// 시간표를 키보드로: 스페이스 집기 · 화살표로 옮기기 · 스페이스 놓기 · Esc 취소 · Delete 빼기. 분반이 있는 과목은 화살표가 분반을 바꾼다.
import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { FIRST_START, slotAt, slotsOf, type Day, type PlanEntry } from "@/lib/timetable";
import { t, type DragSource, type KbState, type Spot } from "./grid";
import { whenText, type TimetableCard } from "./viewModel";

export function useKeyboardMove({
  entries,
  days,
  cardOf,
  nameOf,
  say,
  onDrop,
}: {
  entries: readonly PlanEntry[];
  days: readonly Day[];
  cardOf: (code: string) => TimetableCard | undefined;
  nameOf: (code: string) => string;
  say: (text: string) => void;
  onDrop: (src: DragSource, at: Spot | null, toList: boolean) => void;
}) {
  const [kb, setKb] = useState<KbState | null>(null);
  const kbAt = (k: KbState): Spot | null => {
    const card = cardOf(k.src.code);
    if (card?.timed && card.course) {
      const s = card.course.sections[k.idx];
      return s ? { day: s.meetings[0].day, minute: s.meetings[0].start } : null;
    }
    const s = slotsOf(k.day)[k.idx];
    return s ? { day: k.day, minute: s.start } : null;
  };
  const kbText = (k: KbState) => {
    const at = kbAt(k);
    const card = cardOf(k.src.code);
    if (card?.timed && card.course)
      return `${t.sheetSection} ${card.course.sections[k.idx]?.id ?? ""}`;
    return at ? whenText({ day: at.day, start: at.minute }) : "";
  };
  const pickUp = (src: DragSource) => {
    const mine = entries.find((e) => e.code === src.code);
    const m = src.kind === "block" ? mine?.meetings[src.index] : undefined;
    const card = cardOf(src.code);
    const idx =
      card?.timed && card.course
        ? Math.max(
            0,
            card.course.sections.findIndex((s) => s.id === mine?.sectionId),
          )
        : m
          ? Math.max(
              0,
              slotsOf(m.day).findIndex((s) => s.start === m.start),
            )
          : 0;
    const k: KbState = { src, day: (m?.day ?? 0) as Day, idx };
    setKb(k);
    say(`${t.live.picked(nameOf(src.code))} ${kbText(k)}`);
  };
  const onKey = (src: DragSource) => (e: ReactKeyboardEvent) => {
    const card = cardOf(src.code);
    if (!card || card.outsideCap) return;
    if (!kb) {
      if (e.key === " ") {
        e.preventDefault();
        pickUp(src);
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        src.kind === "block"
      ) {
        e.preventDefault();
        onDrop(src, null, true);
      }
      return;
    }
    if (kb.src.code !== src.code) return;
    const timed = card.timed && card.course;
    const n = timed ? card.course!.sections.length : slotsOf(kb.day).length;
    let next: KbState | null = null;
    if (e.key === "Escape") {
      e.preventDefault();
      setKb(null);
      return say(t.live.cancelled);
    }
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const at = kbAt(kb);
      setKb(null);
      return onDrop(kb.src, at, false);
    }
    if (timed && ["ArrowUp", "ArrowLeft"].includes(e.key))
      next = { ...kb, idx: (kb.idx - 1 + n) % n };
    else if (timed && ["ArrowDown", "ArrowRight"].includes(e.key))
      next = { ...kb, idx: (kb.idx + 1) % n };
    else if (e.key === "ArrowUp")
      next = { ...kb, idx: Math.max(0, kb.idx - 1) };
    else if (e.key === "ArrowDown")
      next = { ...kb, idx: Math.min(n - 1, kb.idx + 1) };
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const di = days.indexOf(kb.day) + (e.key === "ArrowLeft" ? -1 : 1);
      const day = days[(di + days.length) % days.length];
      const minute = slotsOf(kb.day)[kb.idx]?.start ?? FIRST_START;
      const near = slotAt(day, minute);
      next = {
        ...kb,
        day,
        idx: Math.max(
          0,
          slotsOf(day).findIndex((s) => s.start === near?.start),
        ),
      };
    }
    if (next) {
      e.preventDefault();
      setKb(next);
      say(kbText(next));
    }
  };
  return { kb, onKey };
}
