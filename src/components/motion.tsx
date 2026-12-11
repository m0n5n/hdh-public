'use client';

// 움직임 공통 부품(D-011). 화면마다 같은 방식으로 쓴다.
// - 움직임은 transform과 opacity만 바꾸고(고리는 선 길이만), 시간·곡선은 tokens.css의 토큰(--duration-*, --ease-*)만 쓴다.
// - 운영체제의 "동작 줄이기"(prefers-reduced-motion)나 더보기의 "움직임 줄이기"를 켜면 모두 끈다.
//   CSS 움직임은 globals.css가 끄고, 숫자는 useCountUp이 바로 최종값을 보여 준다.
// - 설정은 브라우저 저장소(localStorage)에 둔다. 저장이 막혀 있어도 화면은 그대로 동작한다.
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { store } from '@/components/storage';

const STORAGE_KEY = 'hdh-motion';
const CHANGE_EVENT = 'hdh-motion-change';
const QUERY = '(prefers-reduced-motion: reduce)';
/** 카드가 차례로 나타나는 최대 개수(design/tokens.json motion.staggerMax). 그다음 카드는 한꺼번에 */
export const STAGGER_MAX = 6;

function readSetting(): boolean {
  try {
    return store.getItem(STORAGE_KEY) === 'reduce';
  } catch {
    return false;
  }
}
function readOs(): boolean {
  try {
    return window.matchMedia(QUERY).matches;
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  let mq: MediaQueryList | null = null;
  try {
    mq = window.matchMedia(QUERY);
    mq.addEventListener('change', onChange);
  } catch {
    mq = null;
  }
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    mq?.removeEventListener('change', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** os: 운영체제 설정, setting: 더보기의 "움직임 줄이기", reduced: 둘 중 하나라도 켜짐 */
export function useMotionPreference(): { reduced: boolean; os: boolean; setting: boolean; setSetting: (on: boolean) => void } {
  const snap = useSyncExternalStore(
    subscribe,
    () => `${readOs() ? 1 : 0}${readSetting() ? 1 : 0}`,
    () => '00',
  );
  const os = snap[0] === '1';
  const setting = snap[1] === '1';
  const setSetting = (on: boolean) => {
    try {
      if (on) store.setItem(STORAGE_KEY, 'reduce');
      else store.removeItem(STORAGE_KEY);
    } catch {
      // 저장이 막힌 브라우저: 이번 화면에서만 적용한다
    }
    applyMotionAttribute(on);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  return { reduced: os || setting, os, setting, setSetting };
}

export const useReducedMotion = (): boolean => useMotionPreference().reduced;

/** 지금 움직임 줄이기가 켜져 있는지(운영체제 설정 또는 더보기 설정). 이벤트 처리처럼 훅을 못 쓰는 곳에서 쓴다 */
export const isReducedMotion = (): boolean => readOs() || readSetting();

function applyMotionAttribute(on: boolean) {
  if (on) document.documentElement.dataset.motion = 'reduce';
  else delete document.documentElement.dataset.motion;
}

/** 누를 수 있는 것(globals.css의 hdh-press·hdh-lift) */
const PRESSABLE = '.hdh-press, .hdh-lift';

/**
 * 놓을 때의 스프링(D-013): 눌렀다 뗀 요소에 spring-release 시간 동안 data-release를 붙인다.
 * globals.css가 이 표시가 있는 동안만 돌아오는 곡선을 스프링(--ease-spring)으로 바꾼다. 움직임 줄이기면 붙이지 않는다.
 */
function useReleaseSpring(reduced: boolean) {
  useEffect(() => {
    if (reduced) return;
    const timers = new Map<Element, number>();
    const release = (target: EventTarget | null) => {
      const el = target instanceof Element ? target.closest(PRESSABLE) : null;
      if (!el) return;
      el.setAttribute('data-release', '');
      window.clearTimeout(timers.get(el));
      timers.set(
        el,
        window.setTimeout(() => {
          el.removeAttribute('data-release');
          timers.delete(el);
        }, motionMs('spring-release')),
      );
    };
    const onPointer = (e: PointerEvent) => release(e.target);
    const onKey = (e: KeyboardEvent) => (e.key === ' ' || e.key === 'Enter') && release(e.target);
    document.addEventListener('pointerup', onPointer, { passive: true });
    document.addEventListener('pointercancel', onPointer, { passive: true });
    document.addEventListener('keyup', onKey);
    return () => {
      document.removeEventListener('pointerup', onPointer);
      document.removeEventListener('pointercancel', onPointer);
      document.removeEventListener('keyup', onKey);
      for (const [el, id] of timers) {
        window.clearTimeout(id);
        el.removeAttribute('data-release');
      }
    };
  }, [reduced]);
}

/** 저사양으로 볼 코어 수(design/tokens.json motion.depth3d.lowEndCores). 이 수 이하면 기울기·흐림 효과를 끈다(D-013 L-2) */
export const LOW_END_CORES = 4;

/** 저사양으로 볼 기기 메모리(GB). 이 값 이하면 저사양(AA). navigator.deviceMemory는 크롬 계열만 알려 준다 */
export const LOW_END_MEMORY = 4;

/** 코어 수·기기 메모리 → 저사양인지. 값을 알 수 없으면(undefined·0) 그 항목은 저사양이 아니라고 본다 */
export function lowEndOf(cores: unknown, memory: unknown): boolean {
  const low = (v: unknown, max: number) => typeof v === 'number' && v > 0 && v <= max;
  return low(cores, LOW_END_CORES) || low(memory, LOW_END_MEMORY);
}

/** 저사양 기기인지(navigator.hardwareConcurrency 4 이하 또는 deviceMemory 4 이하) */
export function isLowEnd(): boolean {
  try {
    return lowEndOf(navigator.hardwareConcurrency, (navigator as Navigator & { deviceMemory?: number }).deviceMemory);
  } catch {
    return false;
  }
}

/** 전체 틀에 한 번 둔다: 저장해 둔 "움직임 줄이기"를 <html data-motion>에 옮기고, 놓을 때의 스프링을 켠다. 저사양이면 <html data-lowend> */
export function MotionRoot() {
  const { setting, reduced } = useMotionPreference();
  useEffect(() => applyMotionAttribute(setting), [setting]);
  useEffect(() => {
    if (isLowEnd()) document.documentElement.dataset.lowend = '';
    // 스크립트가 돌고 있다는 표시(U-2): 넘긴 카드처럼 스크립트가 있어야 다시 보이는 것은 이 표시 아래에서만 숨긴다
    document.documentElement.dataset.js = '';
    // 스크롤바를 뺀 화면 폭(D-022): 화면 폭을 다 쓰는 장면(.hdh-bleed)이 가로로 넘치지 않게 CSS 변수로 적어 둔다
    const root = document.documentElement;
    // 폭 읽기는 배치를 한 번 강제한다. 첫 그리기 직후 프레임에서 읽는다(AF-1: 휴대폰에서 첫 스크립트 안의 강제 배치 0.1초)
    const setWidth = () => root.style.setProperty('--site-w', `${root.clientWidth}px`);
    const first = requestAnimationFrame(setWidth);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(setWidth);
    ro?.observe(root);
    // AE-3: 탭이 숨겨지면 <html data-hidden> — 연출(hdh-ae-*)이 그동안 멈춘다
    const onVisibility = () => {
      if (document.hidden) root.dataset.hidden = '';
      else delete root.dataset.hidden;
    };
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(first);
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  useReleaseSpring(reduced);
  return null;
}

/** 움직임 토큰의 시간(ms). 움직임 줄이기면 0. 지우기처럼 움직임이 끝난 뒤에 할 일을 기다릴 때 쓴다 */
export function motionMs(name: 'fast' | 'base' | 'slow' | 'count' | 'spring-release' | 'morph'): number {
  try {
    if (readOs() || readSetting()) return 0;
    const v = getComputedStyle(document.documentElement).getPropertyValue(`--duration-${name}`).trim();
    const n = parseFloat(v);
    return Number.isFinite(n) ? (v.endsWith('ms') ? n : n * 1000) : 0;
  } catch {
    return 0;
  }
}

/** 첫 그리기가 끝난 다음 true. 막대·고리를 0에서 채우거나, 처음부터 있던 것과 새로 더한 것을 가를 때 쓴다 */
export function useAfterFirstPaint(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return ready;
}

/** 요소가 화면에 한 번이라도 들어왔는지. IntersectionObserver가 없으면 바로 true */
export function useInViewOnce<T extends Element>(ref: RefObject<T | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setSeen(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

/**
 * 숫자를 0에서 목표값까지 올린다(--duration-count). 값이 바뀌면 지금 보이는 값에서 새 값까지만 움직인다.
 * start가 false인 동안은 0에 머문다(화면에 들어오면 시작). 움직임 줄이기면 바로 최종값.
 */
export function useCountUp(target: number, start = true): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced || !start) return;
    const a = from.current;
    const duration = motionMs('count');
    const t0 = performance.now();
    let id = 0;
    const step = (t: number) => {
      const k = duration > 0 ? Math.min(1, (t - t0) / duration) : 1;
      const eased = 1 - (1 - k) ** 3;
      const v = a + (target - a) * eased;
      from.current = v;
      setShown(Math.round(v));
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    // 탭이 가려져 그리기(requestAnimationFrame)가 멈춰도 끝 값에서 멈추게 한다(D-016 P-2: 고리 가운데 55%가 범례 58%와 다르게 남던 것)
    const settle = window.setTimeout(() => {
      cancelAnimationFrame(id);
      from.current = target;
      setShown(target);
    }, duration + 100);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(settle);
    };
  }, [target, reduced, start]);
  return reduced ? target : shown;
}

/** 올라가는 숫자(이수 현황의 핵심 숫자). 자리 수만큼 폭을 미리 잡아 글자가 밀리지 않게 한다(tabular-nums) */
export function CountUp({ value, className = '' }: { value: number; className?: string }) {
  // 화면에 처음 그려질 때 바로 시작한다(화면에 들어올 때까지 기다리면 관찰자가 늦게 알리는 브라우저에서 0에 머물 수 있다)
  const shown = useCountUp(value);
  return (
    <span className={`inline-block text-right tabular-nums ${className}`} style={{ minWidth: `${String(value).length}ch` }}>
      {shown}
    </span>
  );
}

/**
 * 나중에 생긴 것만 움직이게 하는 표시. when은 부모가 첫 그리기를 마쳤는지(useAfterFirstPaint)를 넘긴다.
 * 처음부터 있던 것은 움직이지 않고, 그 뒤에 더한 것만 className(예: hdh-item-in, hdh-blink)을 받는다.
 */
export function useEnterClass(when: boolean, className: string): string {
  const [play] = useState(when);
  return play ? className : '';
}

/** 다 채운 요건의 완료 체크: 선이 한 번 그려진다(--duration-slow). 색은 부르는 쪽이 text-*로 준다 */
export function DrawCheck({ size = 16, className = '', label }: { size?: number; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} className="hdh-draw" />
    </svg>
  );
}

/**
 * 숫자 넘김(AE-3): 글자 안의 숫자마다 아래에서 한 칸 올라와 자리 잡는다(--duration-drum, 자리마다 조금씩 늦게).
 * 글자는 그대로다(숫자 칸을 더 그리지 않는다. 화면 낭독기·글자 수가 같다). 숫자가 든 낱말은 줄이 바뀌지 않게 묶는다.
 * play가 바뀔 때마다 다시 넘긴다(같은 값이면 그대로). 움직임 줄이기·스크립트 없음은 최종 글자 그대로(globals.css hdh-ae-drum)
 */
export function Drum({ text, play }: { text: string; /** 바뀌면 다시 넘긴다. undefined면 넘기지 않는다 */ play?: string | number }) {
  if (play === undefined) return <>{text}</>;
  let k = 0;
  return (
    <span key={String(play)} className="hdh-ae-drum" data-drum>
      {text.split(/(\s+)/).map((word, w) =>
        /\d/.test(word) ? (
          <span key={w} className="whitespace-nowrap">
            {[...word].map((ch, i) =>
              /\d/.test(ch) ? (
                <span key={i} className="hdh-ae-drum-d" style={{ '--k': k++ } as CSSProperties}>
                  <span>{ch}</span>
                </span>
              ) : (
                ch
              ),
            )}
          </span>
        ) : (
          word
        ),
      )}
    </span>
  );
}
