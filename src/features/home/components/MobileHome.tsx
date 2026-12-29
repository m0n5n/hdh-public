'use client';

// AF-2 휴대폰 전용(768px 미만, 디자인 예외 결정 49): 졸업 카드가 위로 지나가면 머리 아래 붙는 한 줄, 이번 학기 체크 줄을 밀어 완료.
// 값은 ../viewModel.ts(miniBarOf · swipeDone)가 만든다. PC에서는 그리지 않는다(md:hidden · 손가락 입력만).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { miniBarOf, swipeDone } from '../viewModel';

const h = ko.hub;
/** 붙어 있는 머리의 높이(px). 카드가 이 위로 올라가면 다 지나간 것 */
const HEADER = 64;

/** 졸업 카드([data-plan-summary])가 머리 위로 지나가면 보이는 한 줄(바닥이 보이면 숨음). 누르면 맨 위로 */
export function MiniBar({ when }: { when: { degree: string; lateTerms: number } }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // 스크롤할 때마다 지금 화면의 카드와 바닥을 다시 찾는다. 한 번 찾아 둔 요소를 지켜보면, 로그인 화면에서 넘어올 때 사라진 이전 바닥을 보고 있어 띠가 안 나오는 일이 있었다(D-058)
    let frame = 0;
    const measure = () => {
      frame = 0;
      const band = document.querySelector('[data-plan-summary]')?.getBoundingClientRect();
      const footer = document.querySelector('footer')?.getBoundingClientRect();
      // 바닥이 보이면 숨긴다: 더 내릴 수 없는 곳에서 홈의 마지막 버튼을 가리지 않게
      setShow(!!band && band.height > 0 && band.bottom <= HEADER && !(footer && footer.top < window.innerHeight));
    };
    const later = () => {
      frame ||= requestAnimationFrame(measure);
    };
    later();
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later);
      window.removeEventListener('resize', later);
    };
  }, []);
  if (!show || typeof document === 'undefined') return null;
  const v = miniBarOf(when);
  return createPortal(
    <div className="no-print fixed inset-x-0 top-[calc(var(--header-height)+1px)] z-20 border-b border-line bg-card/95 px-4 backdrop-blur md:hidden" data-mini-bar>
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label={h.mobile.miniTop} className="hdh-press flex min-h-[44px] w-full items-center gap-2 text-left">
        <span className="text-body font-bold tabular-nums text-deep">{v.text}</span>
        {v.late && <span className="rounded-chip bg-warn-bg px-2 py-0.5 text-small font-bold text-warn">{v.late}</span>}
        <Icon name="chevron-down" size={16} className="ml-auto rotate-180 text-muted" />
      </button>
    </div>,
    document.body,
  );
}

/** 손가락으로 왼쪽으로 밀면 완료(체크 줄만). 키보드 · 화면 낭독기는 체크 목록(할 일 전체)에서 같은 일을 한다 */
export function SwipeRow({ enabled, onDone, children }: { enabled: boolean; onDone: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  if (!enabled) return <>{children}</>;
  return (
    <div className="relative overflow-hidden rounded-card" data-swipe-row>
      <span aria-hidden className="absolute inset-y-0 right-0 flex items-center gap-1 px-4 text-caption font-bold text-success">
        <Icon name="check" size={16} />
        {h.mobile.swipeHint}
      </span>
      <div
        ref={ref}
        className="relative touch-pan-y bg-page"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dragging ? 'none' : 'transform 160ms ease-out' }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch') return;
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || s.id !== e.pointerId) return;
          const x = e.clientX - s.x;
          if (Math.abs(e.clientY - s.y) > Math.abs(x)) return;
          setDx(Math.min(0, x));
        }}
        onPointerUp={() => {
          const w = ref.current?.offsetWidth ?? 0;
          const done = swipeDone(dx, w);
          start.current = null;
          setDragging(false);
          setDx(0);
          if (done) onDone();
        }}
        onPointerCancel={() => {
          start.current = null;
          setDragging(false);
          setDx(0);
        }}
        onClickCapture={(e) => {
          // 밀다가 놓은 것은 누름으로 보지 않는다
          if (dx < -8) e.stopPropagation();
        }}
      >
        {children}
      </div>
    </div>
  );
}
