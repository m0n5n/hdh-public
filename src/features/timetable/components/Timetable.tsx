"use client";

// 시간표 짜 보기(/timetable, AF-6): 넣을 과목 카드를 주간 격자(월~금, 1교시 ~ 저녁)로 끌어 놓는다.
// 끌기는 Pointer Events만 쓴다(라이브러리 없음): 끄는 동안은 transform으로 따라 움직이고, 놓을 자리는 격자 계산(lib/timetable pointToTime · slotAt · nearestSection)으로 정한다.
// 휴대폰: 길게 누르기(300ms, 진동) → 끌기, 짧게 누르기 → 시트(요일 · 시간 고르기), 두 손가락 벌리기 → 격자 확대. 키보드: 스페이스 집기 · 화살표 · 스페이스 놓기 · Esc 취소.
// 움직임 줄이기면 놓을 때 바로 옮긴다(애니메이션 없음). 계산과 문장은 lib/timetable · ../viewModel.ts. 교수 이름은 자료에 없다.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { ko } from "@/content/ko";
import { Button, FIELD, Tag } from "@/components/ui";
import { PageHeader, Section } from "@/components/page";
import { PageInfoPortal } from "@/components/pageInfo";
import { Sheet } from "@/components/sheet";
import { useApp } from "@/features/demo/appContext";
import { cur } from "@/features/demo/data";
import { guessArea } from "@/features/entry/viewModel";
import { goalCourseCodes } from "@/lib/career/goalCourses";
import { loadCalendar } from "@/lib/calendar";
import { calendarOf, checkRoadmap, criticalPath, isAttending } from "@/lib/roadmap";
import {
  FIRST_START,
  LAST_END,
  PLAN_IDS,
  WEEKDAYS,
  alternativeSections,
  freeSlotNear,
  lanes,
  moveMeeting,
  nearestSection,
  place,
  pointToTime,
  removeMeeting,
  slotAt,
  slotsOf,
  timetableData,
  type Day,
  type GridBox,
  type Meeting,
  type PlanEntry,
  type Section as TtSection,
  type Slot,
} from "@/lib/timetable";
import { semesterRange, timetableIcs } from "@/lib/timetable/ics";
import { reflectPlan } from "@/lib/timetable/reflect";
import { boardActions, boardKey, useBoard } from "../store";
import {
  basisView,
  compareView,
  conflictText,
  fillView,
  limitOf,
  previewView,
  registrationLines,
  summaryView,
  timetableCards,
  whenText,
  withOutside,
  type TimetableCard,
} from "../viewModel";

const t = ko.timetable;
const calendar = loadCalendar();
const LONG_PRESS = 300;
const EDGE = 48;
const hours = Array.from(
  { length: Math.ceil((LAST_END - FIRST_START) / 60) + 1 },
  (_, i) => FIRST_START + i * 60,
).filter((m) => m <= LAST_END);
const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

type DragSource =
  | { kind: "card"; code: string }
  | { kind: "block"; code: string; index: number };
interface DragState {
  src: DragSource;
  x: number;
  y: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
  at: { day: Day; minute: number } | null;
  overList: boolean;
}
interface KbState {
  src: DragSource;
  day: Day;
  /** 시간 칸 순번(시간 정보 없는 과목) 또는 분반 순번(분반이 있는 과목) */
  idx: number;
}
interface Notice {
  code: string;
  text: string;
  alt:
    | { kind: "section"; section: TtSection; label: string }
    | { kind: "slot"; slot: Slot; index: number; label: string }
    | null;
}

export function Timetable() {
  const {
    studentId,
    student,
    representative,
    updateRoadmap,
    showToast,
    undo,
    log,
    go,
  } = useApp();
  const term = useMemo(() => {
    const q =
      typeof window !== "undefined"
        ? Number(new URLSearchParams(window.location.search).get("term"))
        : NaN;
    // 기본은 이번 학기의 다음 학기(AK-2): 이번 학기를 다니는 중이면 그다음, 아니면 다음에 다닐 학기
    return Number.isInteger(q) && q > student.completedTerms
      ? q
      : student.completedTerms + (isAttending(student, representative) ? 2 : 1);
  }, [student, representative]);
  // 계획하는 학기(예: 2027-1)의 시간은 지난해 같은 학기(2026-1) 시간표로 어림한다
  const cal = calendarOf(student, term);
  const data = useMemo(() => timetableData(cal.semester), [cal.semester]);
  const check = useMemo(
    () => checkRoadmap(student, representative, cur),
    [student, representative],
  );
  const path = useMemo(
    () => criticalPath(student, representative, cur, { check }),
    [student, representative, check],
  );
  const goalCodes = useMemo(
    () => goalCourseCodes(student, representative, cur),
    [student, representative],
  );
  const key = boardKey(studentId, term);
  const board = useBoard(key);
  const entries = board.plans[board.active];
  const cards = useMemo(
    () =>
      timetableCards({
        roadmap: representative,
        term,
        cur,
        data,
        path,
        goalCodes,
        extra: board.extra,
        entries,
      }),
    [representative, term, data, path, goalCodes, board.extra, entries],
  );
  const cardOf = useCallback(
    (code: string) => cards.find((c) => c.code === code),
    [cards],
  );
  const nameOf = useCallback(
    (code: string) =>
      cardOf(code)?.name ??
      cur.catalog.get(code)?.name ??
      data.courses.find((c) => c.code === code)?.name ??
      code,
    [cardOf, data],
  );
  const limit = limitOf(check, term);
  const all = useMemo(() => withOutside(entries, cards), [entries, cards]);
  const summary = useMemo(() => summaryView(all, limit), [all, limit]);
  const basis = basisView(data, `${cal.year}-${cal.semester}`);
  const label = check.terms.find((x) => x.term === term)?.label ?? `${term}`;
  const range = semesterRange(calendar, cal.year, cal.semester);
  const days: readonly Day[] = entries.some((e) =>
    e.meetings.some((m) => m.day === 5),
  )
    ? [...WEEKDAYS, 5]
    : WEEKDAYS;

  const setEntries = useCallback(
    (fn: (e: PlanEntry[]) => PlanEntry[]) =>
      boardActions.set(key, (b) => ({
        ...b,
        plans: { ...b.plans, [b.active]: fn(b.plans[b.active]) },
      })),
    [key],
  );

  // ── 격자 모양 ──
  const gridRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767.98px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const ppm = (narrow ? 0.8 : 1) * zoom;
  const box = (): GridBox | null => {
    const el = gridRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const labelW = Number(el.dataset.labelWidth ?? 40);
    return {
      left: r.left + labelW,
      top: r.top,
      dayWidth: (r.width - labelW) / days.length,
      pxPerMin: ppm,
      startMin: FIRST_START,
      days,
    };
  };

  // ── 알림(화면 낭독기) · 겹침 안내 ──
  const [live, setLive] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const afterPlace = (
    next: PlanEntry[],
    code: string,
    index: number | null,
  ) => {
    const text = conflictText(next, code, nameOf);
    if (!text) return setNotice(null);
    const card = cardOf(code);
    const mine = next.find((e) => e.code === code);
    let alt: Notice["alt"] = null;
    if (card?.course && card.timed) {
      const s = alternativeSections(
        card.course,
        next,
        mine?.sectionId ?? null,
      )[0];
      if (s) alt = { kind: "section", section: s, label: t.altSection(s.id) };
    } else if (mine && index !== null) {
      const m = mine.meetings[index];
      const others = next.map((e) =>
        e.code === code
          ? { ...e, meetings: e.meetings.filter((_, i) => i !== index) }
          : e,
      );
      const s = m
        ? freeSlotNear(others, code, { day: m.day, minute: m.start }, days)
        : null;
      if (s)
        alt = { kind: "slot", slot: s, index, label: t.altSlot(whenText(s)) };
    }
    setNotice({ code, text: `${text}. ${t.halfOverlap}`, alt });
  };

  const drop = (
    src: DragSource,
    at: { day: Day; minute: number } | null,
    toList: boolean,
  ) => {
    const card = cardOf(src.code);
    if (!card || card.outsideCap) return;
    if (toList || !at) {
      if (src.kind === "block") {
        const next = removeMeeting(entries, src.code, src.index);
        setEntries(() => next);
        setNotice(null);
        setLive(t.live.removed(card.name));
        log("timetable_remove");
      } else setLive(t.live.cancelled);
      return;
    }
    let next: PlanEntry[];
    let index: number | null = null;
    if (card.timed && card.course) {
      const s = nearestSection(card.course, at) ?? card.course.sections[0];
      next = place(entries, card, { section: s });
    } else {
      const slot = slotAt(at.day, at.minute);
      if (!slot) return;
      if (src.kind === "block") {
        next = moveMeeting(entries, src.code, src.index, slot);
        index = src.index;
      } else {
        next = place(entries, card, { slot });
        index =
          (next.find((e) => e.code === card.code)?.meetings.length ?? 1) - 1;
      }
    }
    setEntries(() => next);
    const m = next.find((e) => e.code === card.code)?.meetings[index ?? 0];
    setLive(t.live.dropped(card.name, m ? whenText(m) : ""));
    afterPlace(next, card.code, index);
    log("timetable_place", { timed: card.timed });
  };

  // ── 끌기(Pointer Events) ──
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pressRef = useRef<{
    id: number;
    x: number;
    y: number;
    timer: number | null;
    src: DragSource;
    el: HTMLElement;
    touch: boolean;
    started: boolean;
  } | null>(null);
  const scrollRaf = useRef<number | null>(null);
  const [drawer, setDrawer] = useState(false);
  /** 끌기를 마친 뒤 따라오는 click은 시트를 열지 않는다 */
  const suppressClick = useRef(false);
  const update = (d: DragState | null) => {
    dragRef.current = d;
    setDrag(d);
  };

  const begin = (
    p: NonNullable<typeof pressRef.current>,
    x: number,
    y: number,
  ) => {
    const r = p.el.getBoundingClientRect();
    p.started = true;
    if (p.touch) navigator.vibrate?.(10);
    // 휴대폰 서랍(넣을 과목)에서 집으면 서랍을 닫아 격자가 보이게 한다
    setDrawer(false);
    update({
      src: p.src,
      x,
      y,
      dx: x - r.left,
      dy: y - r.top,
      w: Math.min(r.width, 200),
      h: Math.min(r.height, 72),
      at: null,
      overList: false,
    });
    setLive(t.live.picked(nameOf(p.src.code)));
  };
  const onPointerDown =
    (src: DragSource) => (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 || cardOf(src.code)?.outsideCap) return;
      suppressClick.current = false;
      const touch = e.pointerType !== "mouse";
      const p = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        timer: null as number | null,
        src,
        el: e.currentTarget,
        touch,
        started: false,
      };
      pressRef.current = p;
      if (touch)
        p.timer = window.setTimeout(
          () => pressRef.current === p && begin(p, p.x, p.y),
          LONG_PRESS,
        );
    };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = pressRef.current;
      if (!p || e.pointerId !== p.id) return;
      if (!p.started) {
        const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
        if (p.touch) {
          if (far > 8 && p.timer) {
            window.clearTimeout(p.timer);
            pressRef.current = null;
          }
          p.x = e.clientX;
          p.y = e.clientY;
          return;
        }
        if (far < 4) return;
        begin(p, e.clientX, e.clientY);
      }
      const g = box();
      const lr = listRef.current?.getBoundingClientRect();
      const overList =
        !!lr &&
        e.clientX >= lr.left &&
        e.clientX <= lr.right &&
        e.clientY >= lr.top &&
        e.clientY <= lr.bottom;
      const prev = dragRef.current;
      if (!prev) return;
      update({
        ...prev,
        x: e.clientX,
        y: e.clientY,
        at: g && !overList ? pointToTime(e.clientX, e.clientY, g) : null,
        overList,
      });
      // 가장자리 자동 스크롤
      const vy =
        e.clientY < EDGE ? -12 : e.clientY > window.innerHeight - EDGE ? 12 : 0;
      if (scrollRaf.current) cancelAnimationFrame(scrollRaf.current);
      if (vy !== 0) {
        const step = () => {
          window.scrollBy(0, vy);
          scrollRaf.current = requestAnimationFrame(step);
        };
        scrollRaf.current = requestAnimationFrame(step);
      }
    };
    const up = (e: PointerEvent) => {
      const p = pressRef.current;
      if (!p || e.pointerId !== p.id) return;
      if (p.timer) window.clearTimeout(p.timer);
      if (scrollRaf.current) cancelAnimationFrame(scrollRaf.current);
      pressRef.current = null;
      const d = dragRef.current;
      update(null);
      if (!p.started) {
        // 짧게 누르기: 휴대폰은 시트, 마우스 누르기는 버튼 click이 시트를 연다
        return;
      }
      suppressClick.current = true;
      if (e.type === "pointercancel") return setLive(t.live.cancelled);
      if (d)
        drop(
          d.src,
          d.at,
          d.overList || (d.at === null && d.src.kind === "block"),
        );
    };
    const block = (e: TouchEvent) => {
      if (pressRef.current?.started) e.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.removeEventListener("touchmove", block);
    };
  });

  // ── 두 손가락 확대(격자) ──
  const pinch = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ d: number; zoom: number } | null>(null);
  const gridPointers = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType !== "touch") return;
      pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current.size === 2) {
        const [a, b] = [...pinch.current.values()];
        pinchStart.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom };
        if (pressRef.current?.timer)
          window.clearTimeout(pressRef.current.timer);
        pressRef.current = null;
      }
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (!pinch.current.has(e.pointerId)) return;
      pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current.size === 2 && pinchStart.current) {
        const [a, b] = [...pinch.current.values()];
        const z =
          pinchStart.current.zoom *
          (Math.hypot(a.x - b.x, a.y - b.y) /
            Math.max(1, pinchStart.current.d));
        setZoom(Math.min(1.6, Math.max(0.6, Math.round(z * 20) / 20)));
      }
    },
    onPointerUp: (e: ReactPointerEvent) => {
      pinch.current.delete(e.pointerId);
      if (pinch.current.size < 2) pinchStart.current = null;
    },
  };

  // ── 키보드로 옮기기 ──
  const [kb, setKb] = useState<KbState | null>(null);
  const kbAt = (k: KbState): { day: Day; minute: number } | null => {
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
    setLive(`${t.live.picked(nameOf(src.code))} ${kbText(k)}`);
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
        drop(src, null, true);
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
      return setLive(t.live.cancelled);
    }
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const at = kbAt(kb);
      setKb(null);
      return drop(kb.src, at, false);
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
      setLive(kbText(next));
    }
  };

  // ── 시트(짧게 누르기 · 클릭) ──
  const [sheet, setSheet] = useState<string | null>(null);
  const openSheet = (code: string) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (kb) return;
    setSheet(code);
  };

  // ── 판 · 반영 · 내보내기 ──
  const [reflected, setReflected] = useState(false);
  const reflect = () => {
    const r = reflectPlan(representative, term, entries, (code) =>
      guessArea(cur, student, code),
    );
    if (r.added.length + r.moved.length === 0)
      return showToast(t.reflectedNone);
    updateRoadmap(representative.id, () => r.roadmap);
    setReflected(true);
    log("timetable_reflect", { added: r.added.length, moved: r.moved.length });
    showToast(t.reflected(r.added.length, r.moved.length));
  };
  const plans = PLAN_IDS.map((id) => ({ id, entries: board.plans[id] }));
  const comparison = compareView(plans, limit, nameOf);
  // AN-4: 판 B · C는 두 번째 판을 만들었을 때만 보인다(과목이 있거나 지금 보고 있는 판)
  const shownPlans = comparison.filter((r) => r.id === PLAN_IDS[0] || !r.empty || r.id === board.active);
  const copyTargets = PLAN_IDS.filter((id) => id !== board.active);
  // 놓은 과목이 있는 판이 하나라도 있거나 방금 반영했을 때만 비교·반영·내보내기를 보인다(D-044)
  const hasReview = reflected || comparison.some((r) => !r.empty);
  /** 추천으로 채우기 바로 전의 판(되돌리기)과 결과 한 줄. 그 뒤 손으로 고치면 사라진다 */
  const [beforeFill, setBeforeFill] = useState<{ entries: PlanEntry[]; after: PlanEntry[]; text: string } | null>(null);
  const justFilled = beforeFill?.after === entries ? beforeFill : null;
  // AL-5: 처음 열면 추천 시간표를 연한 미리보기로. "이대로 쓰기"를 눌러야 판에 저장된다
  const [ownPlan, setOwnPlan] = useState(false);
  const preview = ownPlan || drag || kb ? null : previewView(plans, cards, limit);
  const canFill = cards.some((c) => c.timed && !c.outsideCap && c.placed === 0);
  const fill = () => {
    const r = fillView(entries, cards, limit);
    setNotice(null);
    if (r.added === 0) return showToast(r.text);
    setBeforeFill({ entries, after: r.entries, text: r.text });
    setEntries(() => r.entries);
    log("timetable_fill", { added: r.added });
  };
  const lines = registrationLines(entries, nameOf);
  const download = (name: string, blob: Blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const savePng = () => {
    const canvas = document.createElement("canvas");
    const W = 900;
    const left = 56;
    const top = 40;
    const scale = 0.9;
    const H = top + (LAST_END - FIRST_START) * scale + 16;
    canvas.width = W * 2;
    canvas.height = H * 2;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.scale(2, 2);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, W, H);
    const dw = (W - left - 8) / days.length;
    g.font = "600 13px sans-serif";
    g.fillStyle = "#1f2933";
    days.forEach((d, i) =>
      g.fillText(t.days[d], left + i * dw + dw / 2 - 6, 24),
    );
    g.strokeStyle = "#d9dee5";
    hours.forEach((m) => {
      const y = top + (m - FIRST_START) * scale;
      g.beginPath();
      g.moveTo(left, y);
      g.lineTo(W - 8, y);
      g.stroke();
      g.fillStyle = "#5b6672";
      g.font = "12px sans-serif";
      g.fillText(hhmm(m), 8, y + 4);
    });
    const ls = lanes(
      entries.flatMap((e) =>
        e.meetings.map((m, i) => ({ key: `${e.code}-${i}`, meeting: m })),
      ),
    );
    for (const e of entries)
      e.meetings.forEach((m, i) => {
        const l = ls.get(`${e.code}-${i}`) ?? { col: 0, cols: 1 };
        const x = left + days.indexOf(m.day) * dw + (dw / l.cols) * l.col + 2;
        const y = top + (m.start - FIRST_START) * scale + 1;
        g.fillStyle = "#e8f0fe";
        g.fillRect(x, y, dw / l.cols - 4, (m.end - m.start) * scale - 2);
        g.fillStyle = "#123a75";
        g.font = "600 12px sans-serif";
        g.fillText(nameOf(e.code).slice(0, 10), x + 4, y + 16);
      });
    canvas.toBlob(
      (b) => b && download(`시간표-${label}-${board.active}.png`, b),
    );
    log("timetable_png");
  };
  const saveIcs = () => {
    if (!range) return;
    download(
      `시간표-${label}-${board.active}.ics`,
      new Blob(
        [
          timetableIcs(entries, nameOf, range, {
            name: t.termLabel(label),
            stamp: range.start,
          }),
        ],
        { type: "text/calendar" },
      ),
    );
    log("timetable_ics");
  };
  const copyList = async () => {
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showToast(t.listCopied);
    } catch {
      showToast(lines.join(" / "));
    }
  };

  // ── 그리기 ──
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
  const conflicted = new Set(summaryConflicts(entries));
  const gridH = (LAST_END - FIRST_START) * ppm;
  const pos = (m: Pick<Meeting, "start" | "end">) => ({
    top: (m.start - FIRST_START) * ppm,
    height: Math.max(18, (m.end - m.start) * ppm),
  });

  const cardButton = (c: TimetableCard) => (
    <li key={c.code}>
      <button
        type="button"
        data-tt-card={c.code}
        aria-disabled={c.outsideCap || undefined}
        aria-describedby="tt-kb-help"
        onPointerDown={onPointerDown({ kind: "card", code: c.code })}
        onKeyDown={onKey({ kind: "card", code: c.code })}
        onClick={() => openSheet(c.code)}
        className={`hdh-press flex min-h-[56px] w-full touch-pan-y select-none flex-col items-start gap-1 rounded-box border px-3 py-2 text-left ${kb?.src.code === c.code ? "border-blue ring-2 ring-blue" : "border-line"} ${c.outsideCap ? "opacity-70" : "cursor-grab bg-surface"}`}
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
          {c.placed > 0 && ` · ${t.placedTimes(c.placed)}`}
        </span>
      </button>
    </li>
  );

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
  const list = (
    <div ref={listRef} data-tt-list className="space-y-3">
      <p className="text-caption text-muted">{t.listHint}</p>
      {cards.length === 0 && (
        <p className="text-caption text-muted">{t.listEmpty}</p>
      )}
      <ul className="space-y-2">{cards.map(cardButton)}</ul>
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
                  boardActions.set(key, (b) => ({
                    ...b,
                    extra: [
                      ...b.extra.filter((x) => x !== c.code),
                      c.code,
                    ].slice(-30),
                  }));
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

  const sheetCard = sheet ? cardOf(sheet) : null;

  return (
    <div data-timetable>
      <PageHeader title={t.title} crumb={t.crumb} sub={t.termLabel(label)} />
      {/* AL-5: 안내는 한 줄. 예상 시간의 풀이와 놓는 법은 ⓘ 안 */}
      <p className="mb-3 flex flex-wrap items-center gap-x-1.5 text-caption text-muted">
        <span className="font-bold text-ink" data-tt-basis>
          {basis.line}
        </span>
        <span>{t.basisShort}</span>
        <a
          href={basis.link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-blue underline underline-offset-2"
          data-tt-source
        >
          {basis.link.label}
        </a>
      </p>
      <PageInfoPortal>
        <p>{basis.detail}</p>
        <p>{t.fillHint}</p>
        <p>{t.keyboardHelp}</p>
      </PageInfoPortal>

      <div
        className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line bg-canvas/95 px-4 py-2 backdrop-blur md:mx-0 md:rounded-box md:border"
        data-tt-summary
        data-guide="timetable-summary"
        aria-label={t.summary.label}
        role="group"
      >
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-caption">
          {summary.items.map((i) => (
            <li
              key={i.id}
              data-tt-sum={i.id}
              className={i.warn ? "font-bold text-danger" : "text-ink"}
            >
              {i.text}
            </li>
          ))}
        </ul>
      </div>

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-box border border-danger-line bg-danger-bg p-3 text-caption"
          data-tt-conflict
        >
          <p className="font-bold text-danger">{notice.text}</p>
          {notice.alt && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span>{notice.alt.label}</span>
              <Button
                kind="secondary"
                size="sm"
                onClick={() => {
                  const a = notice.alt!;
                  const card = cardOf(notice.code);
                  if (!card) return;
                  const next =
                    a.kind === "section"
                      ? place(entries, card, { section: a.section })
                      : moveMeeting(entries, notice.code, a.index, a.slot);
                  setEntries(() => next);
                  afterPlace(
                    next,
                    notice.code,
                    a.kind === "slot" ? a.index : null,
                  );
                }}
              >
                {t.useAlt}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 판 고르기는 여기 한 곳(판마다 학점 · 공강). 비교 표와 로드맵 반영은 오른쪽(휴대폰은 격자 아래) */}
      <div className="mb-4" data-guide="timetable-plans" data-contest-plans>
        {shownPlans.length > 1 && (
        <div role="group" aria-label={t.plans} className="contest-plan-cards">
          {shownPlans.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={r.id === board.active}
              onClick={() => {
                boardActions.set(key, (b) => ({ ...b, active: r.id }));
                setNotice(null);
                setBeforeFill(null);
              }}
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
                {preview.text}
              </p>
              <Button size="sm" onClick={fill} guide="timetable-fill">
                {t.previewUse}
              </Button>
              <Button kind="secondary" size="sm" onClick={() => setOwnPlan(true)}>
                {t.previewSkip}
              </Button>
            </>
          ) : (
            canFill && (
              <Button kind="secondary" size="sm" onClick={fill} guide="timetable-fill">
                {t.fill}
              </Button>
            )
          )}
          {justFilled && (
            <Button
              kind="secondary"
              size="sm"
              icon="undo"
              onClick={() => {
                setEntries(() => justFilled.entries);
                setBeforeFill(null);
                setNotice(null);
              }}
            >
              {t.fillUndo}
            </Button>
          )}
          {!preview && shownPlans.length === 1 && entries.length > 0 && (
            <Button
              kind="ghost"
              size="sm"
              onClick={() => {
                const next = PLAN_IDS[1];
                boardActions.set(key, (b) => ({ ...b, active: next, plans: { ...b.plans, [next]: b.plans[b.active] } }));
                showToast(t.secondMade);
              }}
            >
              {t.makeSecond}
            </Button>
          )}
          {!preview && shownPlans.length > 1 && copyTargets.map((id) => (
            <Button
              key={id}
              kind="ghost"
              size="sm"
              onClick={() => {
                boardActions.set(key, (b) => ({
                  ...b,
                  plans: { ...b.plans, [id]: b.plans[b.active] },
                }));
                showToast(t.copied(id));
              }}
            >
              {t.copyTo(id)}
            </Button>
          ))}
        </div>
        <p role="status" className="text-caption font-bold text-ink" data-tt-filled>
          {justFilled?.text}
        </p>
      </div>

      <div className="contest-timetable-layout" data-review={hasReview ? "" : undefined}>
        <aside className="hidden lg:block" aria-label={t.listTitle}>
          <h2 className="mb-2 text-section font-bold text-ink">
            {t.listTitle}
          </h2>
          {!narrow && list}
        </aside>

        <div>
          <div className="mb-3 lg:hidden" data-tt-drawer-open>
            <Button
              kind="secondary"
              icon="list"
              full
              onClick={() => setDrawer(true)}
            >
              {t.listOpen(cards.length)}
            </Button>
          </div>
          <div className="mb-2 flex items-center justify-end gap-1">
            <span className="mr-auto text-caption text-muted">
              {t.zoom} {Math.round(zoom * 100)}%
            </span>
            <Button
              kind="ghost"
              size="sm"
              onClick={() =>
                setZoom((z) => Math.max(0.6, Math.round((z - 0.2) * 10) / 10))
              }
              aria-label={t.zoomOut}
            >
              −
            </Button>
            <Button
              kind="ghost"
              size="sm"
              onClick={() =>
                setZoom((z) => Math.min(1.6, Math.round((z + 0.2) * 10) / 10))
              }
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
            ref={gridRef}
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
                  {preview?.entries.flatMap((e) =>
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
                          onClick={() => openSheet(e.code)}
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
        </div>
        {/* D-044: 아무것도 놓지 않았으면 비교하거나 반영할 것이 없어 이 칸을 그리지 않는다 */}
        {hasReview && (
        <div className="contest-timetable-review">
          <h2 className="text-section font-bold text-deep">{ko.contestDesign.plan}</h2>
          <p className="mb-2 text-body font-bold text-ink">
            {t.planNow(board.active, comparison.find((r) => r.id === board.active)!.credits)}
          </p>
          {/* AL-5: 모든 판이 비었으면 비교할 것이 없어 표를 두지 않는다 */}
          {shownPlans.length > 1 && (
          <Section
            title={t.compare}
            collapsible
            summary={t.planName(board.active)}
            className="contest-timetable-comparison"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-caption" data-tt-compare>
                <caption className="sr-only">{t.compare}</caption>
                <thead>
                  <tr className="text-left text-muted">
                    {(
                      [
                        "plan",
                        "credits",
                        "daysOff",
                        "longest",
                        "first",
                        "evening",
                        "conflicts",
                        "only",
                      ] as const
                    ).map((k) => (
                      <th key={k} scope="col" className="px-2 py-1 font-bold">
                        {t.compareCols[k]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownPlans.map((r) => (
                    <tr
                      key={r.id}
                      className={`border-t border-line-soft ${r.id === board.active ? "font-bold" : ""}`}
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
            <Button kind="primary" icon="check" onClick={reflect} disabled={entries.length === 0}>
              {t.reflect}
            </Button>
            {reflected && <Button kind="secondary" icon="roadmap" onClick={() => go('roadmap')}>{ko.contestDesign.reflected}</Button>}
          </div>
        </div>
        )}

      </div>

      {narrow && (
        <Sheet
          open={drawer}
          onClose={() => setDrawer(false)}
          title={t.listTitle}
          closeLabel={t.close}
        >
          {list}
        </Sheet>
      )}

      <p id="tt-kb-help" className="sr-only">
        {t.keyboardHelp}
      </p>
      <div aria-live="polite" className="sr-only" data-tt-live>
        {live}
      </div>

      {hasReview && (
      <Section title={t.export} className="mt-6">
        <div className="flex flex-wrap gap-2">
          {reflected && (
            <Button
              kind="secondary"
              icon="undo"
              onClick={() => {
                if (undo()) {
                  setReflected(false);
                  showToast(t.undone);
                }
              }}
            >
              {t.undo}
            </Button>
          )}
          <Button
            kind="secondary"
            icon="download"
            onClick={savePng}
            disabled={entries.length === 0}
          >
            {t.png}
          </Button>
          <Button
            kind="secondary"
            icon="calendar"
            onClick={saveIcs}
            disabled={!range || entries.every((e) => e.meetings.length === 0)}
          >
            {t.ics}
          </Button>
          <Button
            kind="ghost"
            onClick={() => {
              boardActions.set(key, (b) => ({
                ...b,
                plans: { ...b.plans, [b.active]: [] },
              }));
              setNotice(null);
              showToast(t.cleared);
            }}
          >
            {t.clear}
          </Button>
        </div>
        <p className="mt-2 text-caption text-muted">{t.pngNote}</p>
        {!range && (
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
              <Button kind="ghost" size="sm" onClick={copyList}>
                {t.listCopy}
              </Button>
            </div>
          </>
        )}
        <p className="mt-4 text-caption">
          <button
            type="button"
            className="min-h-[44px] font-bold text-blue underline underline-offset-4"
            onClick={() => go("roadmap")}
          >
            {t.toRoadmap}
          </button>
        </p>
      </Section>
      )}

      <Sheet
        open={!!sheetCard}
        onClose={() => setSheet(null)}
        title={sheetCard?.name ?? ""}
        closeLabel={t.close}
      >
        {sheetCard && (
          <PlaceSheet
            card={sheetCard}
            entries={entries}
            days={days}
            onPlace={(next, code, index) => (
              setEntries(() => next),
              afterPlace(next, code, index),
              setSheet(null)
            )}
          />
        )}
      </Sheet>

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
    </div>
  );
}

/** 겹친 과목 코드 */
function summaryConflicts(entries: readonly PlanEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries)
    if (conflictText(entries, e.code, (c) => c)) out.push(e.code);
  return out;
}

/** 짧게 누르기 · 클릭 시트: 요일 · 시간(또는 분반)을 골라 놓기, 놓은 수업 빼기. 끌기를 못 쓰는 사람의 다른 길 */
function PlaceSheet({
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
