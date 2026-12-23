'use client';

// 시트(M-4): 휴대폰은 아래에서 올라오는 시트(full이면 전체 화면), PC는 가운데 패널. "왜?"·통합 검색이 쓴다.
// 휴대폰 아래 시트(D-014): 위쪽 손잡이를 아래로 끌면 따라 내려오고, 충분히(SHEET_DRAG_CLOSE) 끌고 놓으면 닫힌다. 덜 끌면 제자리로 돌아간다.
// 열리면 닫기 단추(또는 initialFocus)로 초점을 옮기고, Esc·바깥 누르기로 닫으며, 닫히면 연 단추로 초점을 돌린다.
import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/**
 * 뒤로 가기로 닫는 시트의 열림 상태(D-015). show()가 브라우저 기록에 한 칸을 더하고, 뒤로 가기를 누르면 그 칸이 빠지며 닫힌다.
 * close()는 더한 칸을 되돌려 닫는다. closeThen(fn)은 칸을 되돌린 뒤 fn(다른 화면으로 가기 등)을 해서 기록에 빈 칸이 남지 않게 한다.
 * 기록 상태는 Next.js 라우터의 값을 그대로 두고 표시(hdhSheet)만 더한다(Next.js의 pushState 연동, node_modules/next/dist/docs 링크·이동 문서).
 */
export function useSheetState() {
  const [open, setOpen] = useState(false);
  const key = useId();
  const after = useRef<(() => void) | null>(null);
  const ours = () => (window.history.state as { hdhSheet?: string } | null)?.hdhSheet === key;
  useEffect(() => {
    if (!open) return;
    const onPop = () => {
      if ((window.history.state as { hdhSheet?: string } | null)?.hdhSheet === key) return;
      setOpen(false);
      const fn = after.current;
      after.current = null;
      fn?.();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, key]);
  const show = () => {
    if (!ours()) window.history.pushState({ ...((window.history.state as object | null) ?? {}), hdhSheet: key }, '');
    setOpen(true);
  };
  const closeThen = (fn?: () => void) => {
    if (open && ours()) {
      after.current = fn ?? null;
      window.history.back();
    } else {
      setOpen(false);
      fn?.();
    }
  };
  return { open, show, close: () => closeThen(), closeThen };
}

/** 아래로 끌어 닫는 거리(px, design/tokens.json sheet.dragClose) */
export const SHEET_DRAG_CLOSE = 96;

/** 손잡이·머리를 아래로 끌기. 위로는 움직이지 않는다. 놓을 때 SHEET_DRAG_CLOSE 넘게 내렸으면 닫는다 */
function useDragToClose(onClose: () => void) {
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (start.current === null) return;
    setDy(Math.max(0, e.clientY - start.current));
  };
  const end = () => {
    if (start.current === null) return;
    start.current = null;
    if (dy > SHEET_DRAG_CLOSE) onClose();
    setDy(0);
  };
  return { dy, handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end } };
}

export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
  full = false,
  initialFocus,
  wide = false,
  dock = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  closeLabel: string;
  children: ReactNode;
  /** 휴대폰에서 전체 화면(통합 검색) */
  full?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
  wide?: boolean;
  /** PC에서도 아래에서 올라오는 시트(로드맵 보드의 과목 시트) */
  dock?: boolean;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    (initialFocus?.current ?? closeRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // 시트 위에 시트가 있으면 맨 위의 것만 닫는다
        const all = document.querySelectorAll('[data-sheet]');
        if (all[all.length - 1] !== boxRef.current) return;
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
    // onClose는 그릴 때마다 새로 만들어지므로 열림이 바뀔 때만 다시 건다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const drag = useDragToClose(onClose);
  if (!open) return null;
  const box = full
    ? 'inset-0 max-sm:rounded-none sm:inset-x-0 sm:top-[10vh] sm:bottom-auto sm:mx-auto sm:max-h-[80vh] sm:rounded-card'
    : dock
      ? 'inset-x-0 bottom-0 max-h-[85vh] rounded-t-card sm:mx-auto sm:max-h-[60vh]'
      : 'inset-x-0 bottom-0 max-h-[85vh] rounded-t-card sm:bottom-auto sm:top-[12vh] sm:mx-auto sm:max-h-[76vh] sm:rounded-card';
  // body 바로 아래에 그린다: 화면 본문(main)의 쌓임 맥락에 갇히면 휴대폰 아래 탭 막대가 시트 위를 덮는다
  return createPortal(
    <div className="no-print fixed inset-0 z-50" role="presentation">
      <button type="button" aria-label={closeLabel} tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-ink/40" />
      <section
        ref={boxRef}
        data-sheet
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={drag.dy > 0 ? { transform: `translateY(${drag.dy}px)` } : undefined}
        data-dragging={drag.dy > 0 || undefined}
        className={`hdh-sheet safe-bottom absolute flex flex-col overflow-hidden bg-overlay shadow-e3 ${dock ? 'sm:max-w-[960px]' : wide ? 'sm:max-w-[720px]' : 'sm:max-w-[560px]'} sm:w-[calc(100%-32px)] ${box}`}>
        <div {...drag.handlers} className="relative flex min-h-[56px] flex-none touch-none items-center justify-between gap-2 border-b border-line-soft bg-overlay px-4">
          {/* 끌어당기는 손잡이(휴대폰 아래 시트만). 끌어 닫기는 손가락으로만, 닫기 단추와 Esc는 그대로 */}
          {!full && <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line sm:hidden" />}
          <h2 id={titleId} className="min-w-0 text-section text-deep">
            {title}
          </h2>
          <button ref={closeRef} type="button" onClick={onClose} className="hdh-press inline-flex min-h-[44px] flex-none items-center px-2 text-chip font-bold text-blue">
            {closeLabel}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
