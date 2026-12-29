// 시간표 끌기(AF-6): Pointer Events로 카드와 놓인 수업을 집어 옮긴다. 마우스는 4px 움직이면, 휴대폰은 길게 누르면(300ms) 시작한다.
// 놓을 자리는 lib/timetable pointToTime이 정하고, 놓은 다음의 일은 onDrop(부르는 쪽)이 한다. 화면 가장자리에서는 저절로 스크롤한다.
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { pointToTime, type GridBox } from "@/lib/timetable";
import { t, type DragSource, type DragState, type Spot } from "./grid";

const LONG_PRESS = 300;
const EDGE = 48;

export function useTimetableDrag({
  box,
  list,
  canDrag,
  nameOf,
  say,
  onStart,
  onDrop,
}: {
  /** 지금 격자의 자리(화면 좌표) */
  box: () => GridBox | null;
  /** 넣을 과목 목록: 여기에 놓으면 뺀다 */
  list: RefObject<HTMLDivElement | null>;
  canDrag: (code: string) => boolean;
  nameOf: (code: string) => string;
  /** 화면 낭독기에 알리는 말 */
  say: (text: string) => void;
  onStart: () => void;
  onDrop: (src: DragSource, at: Spot | null, toList: boolean) => void;
}) {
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
    onStart();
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
    say(t.live.picked(nameOf(p.src.code)));
  };
  const onPointerDown =
    (src: DragSource) => (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 || !canDrag(src.code)) return;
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
      const lr = list.current?.getBoundingClientRect();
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
      if (e.type === "pointercancel") return say(t.live.cancelled);
      if (d)
        onDrop(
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

  /** 두 번째 손가락이 닿으면(확대) 집으려던 것을 놓는다 */
  const cancelPress = () => {
    if (pressRef.current?.timer) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };
  /** 끌기를 마친 뒤 따라온 click이면 true(한 번만) */
  const clickAfterDrag = () => {
    const after = suppressClick.current;
    suppressClick.current = false;
    return after;
  };
  return { drag, onPointerDown, clickAfterDrag, cancelPress };
}
