'use client';

// 로드맵 과목 집어 올리기(D-013 L-2). 마우스·펜으로 과목 칸을 끌면 손을 따라다니는 사본(hdh-lifted: 1.03배, e3, 1도 기울기)이 뜨고,
// 학기 칸마다 놓을 수 있는지(data-drop: ok·same·no)와 이유(data-drop-note)를 표시한다. 놓으면 그 칸으로 옮기고, 옮긴 과목이 놓은 자리에서 제자리로 스프링.
// - 위치는 requestAnimationFrame마다 사본의 transform에만 적는다. 화면 끝에 가까우면 천천히 스크롤한다
// - 끄는 동안 화면 전체에 투명한 층(hdh-grab-layer)을 덮어 커서 grabbing을 보이고 다른 카드의 호버 떠오름을 막는다.
//   <html data-dragging>이면 등장·떠 있는 그림 같은 움직임도 멈춘다(globals.css). 모든 요소에 커서를 거는 규칙은 스타일 다시 계산이 커서 쓰지 않는다
// - 손가락(터치)은 화면 스크롤과 겹치므로 끌지 않는다. 터치·키보드는 칸마다 있는 "옮기기" 고르기 칸을 쓴다
// - Esc를 누르면 취소. 움직임 줄이기면 사본은 뜨지만 움직임(나타나기·스프링)은 없다
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

/** 학기 칸마다 놓을 수 있는지와 그 한마디(이유 또는 누구와 자리를 바꾸는지) */
export interface DropHint {
  state: 'ok' | 'same' | 'no';
  note: string;
}

/** 학기 칸(section)에 붙이는 표시: data-drop-term={학기} */
export const DROP_ATTR = 'data-drop-term';
/** 과목 칸(li)에 붙이는 표시: data-pick={학기:순번} */
export const PICK_ATTR = 'data-pick';
const EDGE = 64;
const STEP = 12;

export interface Dropped {
  from: number;
  index: number;
  to: number;
  /** 놓을 때 사본의 왼쪽 위(화면 좌표). 옮긴 과목이 여기서 제자리로 돌아온다 */
  at: { x: number; y: number };
}

export function usePickUp({ hints, onDrop }: { hints: (from: number, index: number) => Record<number, DropHint>; onDrop: (d: Dropped) => void }) {
  const live = useRef({ hints, onDrop });
  useEffect(() => {
    live.current = { hints, onDrop };
  });
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  return (e: ReactPointerEvent<HTMLElement>, from: number, index: number) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const el = e.currentTarget;
    // 과목 칸 자체가 단추다. 칸 안의 다른 단추 · 입력칸에서 시작하면 끌지 않는다
    const hit = (e.target as HTMLElement).closest('button, a, input, select, label, textarea');
    if (hit && hit !== el) return;
    const html = document.documentElement;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let px = x0;
    let py = y0;
    let clone: HTMLElement | null = null;
    let layer: HTMLElement | null = null;
    let frame = 0;
    let over: HTMLElement | null = null;
    const sections = () => Array.from(document.querySelectorAll<HTMLElement>(`[${DROP_ATTR}]`));
    const targetAt = (x: number, y: number) => {
      for (const n of document.elementsFromPoint(x, y)) {
        if (n === layer) continue;
        return n.closest<HTMLElement>(`[${DROP_ATTR}]`);
      }
      return null;
    };

    const paint = () => {
      frame = 0;
      if (!clone) return;
      // 화면 끝에 가까우면 조금씩 스크롤하고(사본은 화면에 붙어 있다), 그동안은 다음 프레임에도 이어 간다
      const dy = py < EDGE ? -STEP : py > window.innerHeight - EDGE ? STEP : 0;
      if (dy !== 0) window.scrollBy(0, dy);
      clone.style.transform = `translate3d(${px - x0}px, ${py - y0}px, 0) rotate(var(--pick-rotate)) scale(var(--pick-scale))`;
      const target = targetAt(px, py);
      if (target !== over) {
        over?.removeAttribute('data-over');
        target?.setAttribute('data-over', '');
        over = target;
      }
      if (dy !== 0) frame = requestAnimationFrame(paint);
    };
    const lift = () => {
      const rect = el.getBoundingClientRect();
      clone = el.cloneNode(true) as HTMLElement;
      clone.removeAttribute(PICK_ATTR);
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      clone.classList.remove('hdh-item-in', 'hdh-settle');
      clone.classList.add('hdh-lifted');
      clone.setAttribute('aria-hidden', 'true');
      clone.setAttribute('inert', '');
      clone.style.left = `${rect.left}px`;
      clone.style.top = `${rect.top}px`;
      clone.style.width = `${rect.width}px`;
      document.body.appendChild(clone);
      layer = document.createElement('div');
      layer.className = 'hdh-grab-layer';
      document.body.appendChild(layer);
      el.setAttribute('data-picked', '');
      html.dataset.dragging = '';
      const h = live.current.hints(from, index);
      for (const s of sections()) {
        const x = h[Number(s.getAttribute(DROP_ATTR))];
        s.dataset.drop = x?.state ?? 'no';
        if (x?.note) s.dataset.dropNote = x.note;
      }
    };
    const cleanup = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
      clone?.remove();
      layer?.remove();
      el.removeAttribute('data-picked');
      delete html.dataset.dragging;
      for (const s of sections()) {
        delete s.dataset.drop;
        delete s.dataset.dropNote;
        s.removeAttribute('data-over');
      }
      stop.current = () => {};
    };
    const move = (ev: PointerEvent) => {
      px = ev.clientX;
      py = ev.clientY;
      if (!clone) {
        if (Math.hypot(px - x0, py - y0) < 6) return;
        lift();
      }
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const up = (ev: PointerEvent) => {
      if (!clone) return cleanup();
      const box = clone.getBoundingClientRect();
      const target = targetAt(ev.clientX, ev.clientY);
      cleanup();
      const to = target ? Number(target.getAttribute(DROP_ATTR)) : NaN;
      if (Number.isFinite(to) && to !== from) live.current.onDrop({ from, index, to, at: { x: box.left, y: box.top } });
    };
    const cancel = () => cleanup();
    const key = (ev: KeyboardEvent) => ev.key === 'Escape' && cleanup();
    stop.current = cleanup;
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
  };
}
