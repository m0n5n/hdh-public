'use client';

// 입체 움직임 공통 부품(D-013 L-2). 한 화면에 크게 움직이는 것은 하나만 둔다.
// - Tilt: 마우스를 따라 3~4도 기울어지는 카드 + 포인터를 따라 움직이는 옅은 빛 반사. PC의 정밀 포인터에서만(휴대폰은 누를 때 눌림만)
// - Morph: 화면을 옮길 때 같은 이름의 두 요소가 이어지게(React ViewTransition, Next 라우팅 안에서 동작)
// - morphUpdate: 같은 화면 안에서 누른 요소가 열린 상자로 이어지게(브라우저 View Transitions API를 직접 부른다)
// 모두 transform·opacity만 바꾸고, 포인터 이벤트는 requestAnimationFrame으로 묶는다.
// 움직임 줄이기(운영체제·더보기 설정)면 모두 끄고, 저사양(hardwareConcurrency 4 이하)이면 기울기를 끈다.
// View Transitions API를 쓸 수 없는 브라우저에서는 지금의 화면 전환(아래에서 올라오며 나타나기) 그대로다.
import { useEffect, useRef, useState, useSyncExternalStore, ViewTransition, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { isLowEnd, isReducedMotion, useReducedMotion } from './motion';

const FINE = '(hover: hover) and (pointer: fine)';

/** view-transition-name으로 쓸 수 있는 이름(글자·숫자·-만) */
export const morphName = (name: string): string => `hdh-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

/** 마우스(정밀 포인터)로 호버할 수 있고 저사양이 아닌지. 바뀌면 다시 그린다 */
function useFinePointer(): boolean {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    const update = () => setFine(!!mq?.matches && !isLowEnd());
    try {
      mq = window.matchMedia(FINE);
      mq.addEventListener('change', update);
    } catch {
      mq = null;
    }
    update();
    return () => mq?.removeEventListener('change', update);
  }, []);
  return fine;
}

/** 토큰 값(px·deg 숫자). 읽지 못하면 대신 값 */
export function tokenNumber(name: string, fallback: number): number {
  try {
    const n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * 마우스를 따라 기울어지는 카드(졸업 내비 첫 카드, 졸업장 미리보기 종이, Wrapped 카드에만 쓴다).
 * 포인터 위치(-0.5~0.5)로 면의 transform(최대 --tilt-max)과 빛 반사 층의 translate만 바꾼다.
 * CSS 변수로 넘기면 카드 안 모든 요소의 스타일을 다시 계산하므로, 두 요소의 transform을 바로 적는다.
 * 포인터가 나가면 transform을 지워 스프링(--ease-spring)으로 제자리에 돌아온다. 여백(mb-*)은 className으로 이 틀에 준다.
 */
export function Tilt({ children, className = '', disabled = false }: { children: ReactNode; className?: string; /** 끄는 동안(예: 카드를 넘기는 중) */ disabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const fine = useFinePointer();
  const on = fine && !reduced && !disabled;
  useEffect(() => {
    const el = ref.current;
    const f = face.current;
    if (!el || !f || !on) return;
    const max = tokenNumber('--tilt-max', 3.5);
    let rect: DOMRect | null = null;
    let frame = 0;
    let px = 0;
    let py = 0;
    const apply = () => {
      frame = 0;
      rect ??= el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = Math.min(1, Math.max(0, (px - rect.left) / rect.width)) - 0.5;
      const y = Math.min(1, Math.max(0, (py - rect.top) / rect.height)) - 0.5;
      // 아주 긴 면(졸업장 종이)은 위아래 끝이 크게 들려 보이지 않게 높이 480px 기준으로 위아래 기울기를 줄인다(빛 반사는 포인터 그대로)
      const ky = Math.min(1, 480 / rect.height);
      f.style.transform = `rotateX(${(-y * ky * 2 * max).toFixed(2)}deg) rotateY(${(x * 2 * max).toFixed(2)}deg)`;
      if (sheen.current) sheen.current.style.transform = `translate(${((x + 0.5) * 100).toFixed(1)}%, ${((y + 0.5) * 100).toFixed(1)}%)`;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      el.dataset.tilt = 'on';
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      rect = null;
      delete el.dataset.tilt;
      f.style.transform = '';
    };
    const forget = () => {
      rect = null;
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', reset, { passive: true });
    window.addEventListener('scroll', forget, { passive: true });
    window.addEventListener('resize', forget, { passive: true });
    return () => {
      reset();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', reset);
      window.removeEventListener('scroll', forget);
      window.removeEventListener('resize', forget);
    };
  }, [on]);
  return (
    <div ref={ref} className={`hdh-tilt ${className}`} data-tilt-ready={on ? '' : undefined}>
      <div ref={face} className="hdh-tilt-face">
        {children}
        {on && (
          <span aria-hidden className="hdh-sheen">
            <span ref={sheen} />
          </span>
        )}
      </div>
    </div>
  );
}

/** 화면 폭 조건(media query)이 맞는지. 서버·첫 그리기에서는 맞는다고 본다 */
export function useMedia(query: string | undefined): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (!query) return () => {};
      try {
        const mq = window.matchMedia(query);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
      } catch {
        return () => {};
      }
    },
    () => {
      try {
        return !query || window.matchMedia(query).matches;
      } catch {
        return true;
      }
    },
    () => true,
  );
}

/** 졸업 내비 띠·요약이 어느 폭에서 보이는지(같은 이름 nav-hero가 한 폭에 하나만 붙게) */
export const MORPH_MEDIA = { phone: '(max-width: 767.98px)', tablet: '(min-width: 768px) and (max-width: 1023.98px)', pc: '(min-width: 1024px)' } as const;

/**
 * 화면 사이 이어지는 전환: 떠나는 화면과 새 화면에 같은 name을 주면 브라우저가 한 요소가 옮겨 가는 것처럼 잇는다.
 * Next 라우팅(router.push)은 React 전환이라 따로 부를 것이 없다. 짝이 없으면 아무 일도 없다(default="none").
 * 같은 name은 한 화면에 하나만 둔다. 폭에 따라 숨겨 두는 사본이 있으면 media로 보이는 폭에서만 이름을 붙인다. 움직임 줄이기면 붙이지 않는다.
 */
export function Morph({ name, media, children }: { name: string; /** 이 폭에서만 이름을 붙인다(MORPH_MEDIA) */ media?: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const fits = useMedia(media);
  if (reduced || !fits) return <>{children}</>;
  return (
    <ViewTransition name={morphName(name)} share="hdh-morph" enter="none" exit="none" update="none" default="none">
      {children}
    </ViewTransition>
  );
}

type StartViewTransition = (update: () => void) => { finished: Promise<void> };

/**
 * 같은 화면 안에서 누른 요소(from)가 열리는 상자(data-morph={name}인 요소)로 이어지게 상태를 바꾼다.
 * 이름은 전환하는 동안에만 붙였다가 뗀다(다른 전환에 끼어들지 않게). 쓸 수 없거나 움직임 줄이기면 바로 바꾼다.
 */
export function morphUpdate(from: HTMLElement | null, name: string, update: () => void): void {
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition?.bind(document);
  if (!from || !start || isReducedMotion()) {
    update();
    return;
  }
  const n = morphName(name);
  const html = document.documentElement;
  let to: HTMLElement | null = null;
  from.style.viewTransitionName = n;
  html.dataset.morphing = '';
  try {
    const t = start(() => {
      from.style.viewTransitionName = '';
      flushSync(update);
      to = document.querySelector<HTMLElement>(`[data-morph="${CSS.escape(name)}"]`);
      if (to) to.style.viewTransitionName = n;
    });
    t.finished.finally(() => {
      if (to) to.style.viewTransitionName = '';
      delete html.dataset.morphing;
    });
  } catch {
    from.style.viewTransitionName = '';
    delete html.dataset.morphing;
    update();
  }
}

/**
 * 자석 단추(AE-3): 마우스가 단추 위에 있으면 단추가 포인터 쪽으로 조금(최대 3px) 끌려온다. 나가면 제자리.
 * 노트북의 정밀 포인터에서만, 움직임 줄이기·저사양이면 끈다. transform만 바꾸고 rAF로 묶는다. 감싼 틀만 움직인다(단추 글자·크기 그대로)
 */
export function Magnet({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const fine = useFinePointer();
  const on = fine && !reduced;
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const pull = 3;
    let frame = 0;
    let px = 0;
    let py = 0;
    const apply = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const x = Math.min(1, Math.max(-1, (px - (r.left + r.width / 2)) / (r.width / 2)));
      const y = Math.min(1, Math.max(-1, (py - (r.top + r.height / 2)) / (r.height / 2)));
      el.style.transform = `translate(${(x * pull).toFixed(2)}px, ${(y * pull).toFixed(2)}px)`;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      el.style.transform = '';
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', reset, { passive: true });
    return () => {
      reset();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', reset);
    };
  }, [on]);
  return (
    <span ref={ref} className={`hdh-ae-magnet ${className}`} data-magnet={on ? '' : undefined}>
      {children}
    </span>
  );
}
