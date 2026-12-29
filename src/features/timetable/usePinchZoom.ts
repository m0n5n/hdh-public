// 시간표 격자 확대: 두 손가락 벌리기와 단추(20%씩). 60%~160%.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export function usePinchZoom(cancelPress: () => void) {
  const [zoom, setZoom] = useState(1);
  const step = (by: number) =>
    setZoom((z) =>
      Math.min(1.6, Math.max(0.6, Math.round((z + by) * 10) / 10)),
    );
  const pinch = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ d: number; zoom: number } | null>(null);
  const gridPointers = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType !== "touch") return;
      pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current.size === 2) {
        const [a, b] = [...pinch.current.values()];
        pinchStart.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom };
        cancelPress();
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
  return { zoom, step, gridPointers };
}
