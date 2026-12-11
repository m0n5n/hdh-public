'use client';

// 장면 재생기(G-1): 장(단계 목록)을 받아 실제 화면 위에서 가짜 커서·누르기·입력·스크롤·강조·말풍선을 차례로 보여 준다.
// 상태(지금 단계·재생·속도)는 ./state의 순수 함수, 화면은 ./Stage. 움직임은 transform·opacity만(globals.css hdh-guide-*).
// 움직임 줄이기면 자동으로 넘기지 않고 단계마다 마지막 모습을 바로 보여 준다(이전·다음으로 넘긴다).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { useReducedMotion } from '@/components/motion';
import { Illustration } from '@/components/illustrations/Isometric';
import type { GuideAction, GuideChapter } from '../schema';
import dynamic from 'next/dynamic';
// 무대(실제 화면 부품 + 체험 상태)는 재생을 누른 뒤에 받는다(AF-1: 사용 가이드 화면을 처음 열 때 교육과정 자료를 받지 않게)
const Stage = dynamic(() => import('./Stage').then((m) => m.Stage), { ssr: false, loading: () => <div className="min-h-[60vh] rounded-card bg-band" role="status" aria-label={ko.ui.loading} /> });
import { actionMs, initialPlayer, playerKey, playerReducer, stepMs, swipeAction, type PlayerAction, type PlayerState } from './state';

const t = ko.manual.player;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}
interface Overlay {
  cursor: { x: number; y: number } | null;
  pressed: boolean;
  ripple: number;
  spot: string | null;
  bubble: { target: string; text: string } | null;
  pulse: { target: string; n: number } | null;
}
const CLEAR: Overlay = { cursor: null, pressed: false, ripple: 0, spot: null, bubble: null, pulse: null };

/** 그 단계가 기대는 바탕 단계(앞 단계 상태를 잇는 단계면 거슬러 올라간다) */
export function baseOf(steps: GuideChapter['steps'], index: number): number {
  let i = index;
  while (i > 0 && steps[i].continue) i -= 1;
  return i;
}

/** React가 값을 쥔 입력 칸에 글자를 넣는다(값 설정 + input 이벤트) */
function setValue(el: HTMLElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function Player({
  chapter,
  rate = 1,
  autoplay = false,
  onDone,
  after,
}: {
  chapter: GuideChapter;
  /** 시험용 빠르기(주소 ?rate=). 기다리는 시간을 이 값으로 나눈다 */
  rate?: number;
  /** 포스터 없이 바로 재생 */
  autoplay?: boolean;
  /** 마지막 단계까지 다 봤을 때 */
  onDone?: () => void;
  /** 다 본 뒤 틀 위에 겹쳐 보여 줄 것(이 장에서 배운 것·다음 장) */
  after?: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const steps = chapter.steps;
  const [started, setStarted] = useState(autoplay);
  const [state, setState] = useState<PlayerState>(() => initialPlayer(true));
  // mount: 화면을 새로 그린 횟수와 그때의 바탕 단계
  const [mount, setMount] = useState({ base: 0, n: 0 });
  const [overlay, setOverlay] = useState<Overlay>(CLEAR);
  const [boxes, setBoxes] = useState<{ spot: Box | null; bubble: Box | null; pulse: Box | null }>({ spot: null, bubble: null, pulse: null });
  const [missing, setMissing] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const [played, setPlayed] = useState(-1);
  // fresh: 이 단계를 앞 단계에서 자연스럽게 이어 온 것이 아니라 화면을 새로 그려 시작하는지
  const live = useRef({ state, mount, paused: false, speed: 1, run: 0, fresh: true, reduced });
  live.current.reduced = reduced;
  live.current.state = state;
  live.current.mount = mount;
  live.current.paused = !state.playing;
  live.current.speed = state.speed;

  const act = useCallback(
    (action: PlayerAction) => {
      const prev = live.current.state;
      const next = playerReducer(prev, action, steps.length);
      if (next === prev) return;
      const flows = next.index === prev.index + 1 && steps[next.index].continue === true;
      if (action.type === 'restart' || (prev.done && action.type === 'play') || (next.index !== prev.index && !flows)) setMount((m) => ({ base: baseOf(steps, next.index), n: m.n + 1 }));
      if (next.index !== prev.index || action.type === 'restart' || (prev.done && action.type === 'play')) live.current.fresh = !flows;
      live.current.state = next;
      setState(next);
      if (next.done && !prev.done) onDone?.();
    },
    [steps, onDone],
  );

  // 틀 안 좌표(축소한 뒤의 화면 좌표, 틀 왼쪽 위가 0,0)
  const rectOf = useCallback((el: Element): Box | null => {
    const frame = scroller.current?.parentElement;
    if (!frame) return null;
    const f = frame.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { top: r.top - f.top, left: r.left - f.left, width: r.width, height: r.height };
  }, []);
  const find = useCallback((target: string): HTMLElement | null => {
    const all = scroller.current?.querySelectorAll<HTMLElement>(`[data-guide="${target}"]`) ?? [];
    for (const el of all) if (el.getClientRects().length > 0) return el;
    return null;
  }, []);

  // 단계 재생: 화면이 준비되기를 기다리고(대상이 나타날 때까지), 동작을 차례로 한 뒤, 읽을 시간을 두고 다음 단계로 넘긴다
  useEffect(() => {
    if (!started) return;
    const box = live.current;
    const me = ++box.run;
    const alive = () => box.run === me;
    const index = state.index;
    const step = steps[index];
    const instant = live.current.reduced;
    const nap = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
    // 멈춤이면 기다리고, 속도·시험용 빠르기만큼 줄인다
    const sleep = async (ms: number) => {
      let left = ms;
      while (left > 0 && alive()) {
        if (live.current.paused) await nap(60);
        else {
          const slice = Math.min(left, 120);
          await nap(slice / (live.current.speed * rate));
          left -= slice;
        }
      }
    };
    const waitFor = async (target: string, ms = 5000) => {
      const until = performance.now() + ms;
      for (;;) {
        const el = find(target);
        if (el) return el;
        if (!alive() || performance.now() > until) return null;
        await nap(50);
      }
    };
    const miss = (target: string) => setMissing((m) => (m.includes(`${step.id}:${target}`) ? m : [...m, `${step.id}:${target}`]));
    // 대상이 틀 안에 보이게(위아래 가운데) 스크롤
    const reveal = async (el: HTMLElement, how: 'center' | 'top', smooth: boolean) => {
      const sc = scroller.current;
      if (!sc) return;
      const s = sc.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const scale = s.width / sc.offsetWidth || 1;
      const head = 72 * scale;
      if (how === 'center' && r.top >= s.top + head && r.bottom <= s.bottom - 8) return;
      const delta = how === 'top' || r.height > s.height - head ? r.top - s.top - head - 8 * scale : r.top + r.height / 2 - (s.top + s.height / 2);
      const top = Math.max(0, sc.scrollTop + delta / scale);
      sc.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
      if (smooth) await sleep(400);
    };
    const center = (el: Element) => {
      const b = rectOf(el);
      // 넓은 대상(카드·표)은 왼쪽 위 안쪽을 가리킨다
      return b ? { x: b.left + Math.min(b.width / 2, 180), y: b.top + Math.min(b.height / 2, 60) } : null;
    };
    const perform = async (a: GuideAction, quick: boolean) => {
      const el = await waitFor(a.target, quick ? 2500 : 5000);
      if (!alive()) return;
      if (!el) return miss(a.target);
      await reveal(el, a.type === 'scroll' ? 'top' : 'center', !quick);
      if (!alive()) return;
      switch (a.type) {
        case 'scroll':
          return;
        case 'move':
          setOverlay((o) => ({ ...o, cursor: center(el) }));
          return quick ? undefined : sleep(actionMs(a));
        case 'click':
          setOverlay((o) => ({ ...o, cursor: center(el) }));
          if (!quick) {
            await sleep(400);
            if (!alive()) return;
            setOverlay((o) => ({ ...o, pressed: true, ripple: o.ripple + 1 }));
            await sleep(150);
          }
          if (a.real && alive()) el.click();
          if (!quick) {
            await sleep(150);
            setOverlay((o) => ({ ...o, pressed: false }));
          }
          return;
        case 'type':
          setOverlay((o) => ({ ...o, cursor: center(el) }));
          if (quick) return setValue(el, a.text);
          await sleep(400);
          for (let i = 1; i <= a.text.length && alive(); i += 1) {
            setValue(el, a.text.slice(0, i));
            await sleep(Math.min(70, 2400 / a.text.length));
          }
          return;
        case 'highlight':
          setOverlay((o) => ({ ...o, spot: a.target }));
          return quick ? undefined : sleep(actionMs(a));
        case 'result':
          setOverlay((o) => ({ ...o, pulse: { target: a.target, n: (o.pulse?.n ?? 0) + 1 } }));
          return quick ? undefined : sleep(actionMs(a));
        case 'bubble':
          setOverlay((o) => ({ ...o, bubble: { target: a.target, text: a.text } }));
          return quick ? undefined : sleep(actionMs(a));
      }
    };
    (async () => {
      const fresh = live.current.fresh;
      setOverlay((o) => ({ ...CLEAR, cursor: fresh ? null : o.cursor, ripple: o.ripple }));
      if (fresh) {
        // 화면을 새로 그렸으면 바탕 단계부터 앞 단계까지를 바로 다시 한다(실제로 누르는 것·입력만 남는다)
        for (let i = live.current.mount.base; i < index && alive(); i += 1) for (const a of steps[i].actions) if ((a.type === 'click' && a.real) || a.type === 'type') await perform(a, true);
        if (index > live.current.mount.base) await nap(80);
      }
      const began = performance.now();
      for (const a of step.actions) {
        if (!alive()) return;
        await perform(a, instant);
      }
      if (!alive()) return;
      setPlayed(index);
      if (instant) return;
      // 읽을 시간: 단계 길이(4~7초)에서 동작에 쓴 시간을 뺀 만큼
      const spent = (performance.now() - began) * live.current.speed * rate;
      await sleep(Math.max(1200, stepMs(step) - spent));
      if (alive()) act({ type: 'finished-step' });
    })();
    return () => {
      box.run += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, state.index, mount.n]);

  // 강조·말풍선 자리는 대상이 움직여도 따라가게 다시 잰다
  useEffect(() => {
    const measure = () => {
      const at = (target: string | undefined | null) => {
        const el = target ? find(target) : null;
        return el ? rectOf(el) : null;
      };
      const next = { spot: at(overlay.spot), bubble: at(overlay.bubble?.target), pulse: at(overlay.pulse?.target) };
      setBoxes((b) => (JSON.stringify(b) === JSON.stringify(next) ? b : next));
    };
    measure();
    if (!overlay.spot && !overlay.bubble && !overlay.pulse) return;
    const id = window.setInterval(measure, 200);
    return () => window.clearInterval(id);
  }, [overlay.spot, overlay.bubble, overlay.pulse, find, rectOf]);

  const onKey = (e: React.KeyboardEvent) => {
    const a = playerKey(e.key);
    if (!a) return;
    const el = e.target as HTMLElement;
    if (e.key === ' ' && el.tagName === 'BUTTON') return;
    e.preventDefault();
    if (!started) return setStarted(true);
    if (a.type === 'toggle' && reduced) return;
    act(a);
  };
  const touch = useRef<{ x: number; y: number } | null>(null);
  const step = steps[state.index];
  const base = steps[mount.base];
  const status = !started ? 'poster' : state.done ? 'done' : state.playing && !reduced ? 'playing' : 'paused';
  const ctl = 'hdh-press inline-flex h-11 min-w-11 items-center justify-center rounded-pill border border-line bg-card px-3 text-caption font-bold text-ink disabled:opacity-40';

  return (
    <section
      aria-label={t.label(chapter.title)}
      tabIndex={0}
      onKeyDown={onKey}
      className="rounded-card outline-none focus-visible:ring-2 focus-visible:ring-blue"
      data-guide-player={chapter.id}
      data-status={status}
      data-step={state.index + 1}
      data-played={played + 1}
      data-missing={missing.join(' ')}
    >
      <div
        onTouchStart={(e) => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const from = touch.current;
          touch.current = null;
          if (!from || !started) return;
          const a = swipeAction(e.changedTouches[0].clientX - from.x, e.changedTouches[0].clientY - from.y);
          if (a) act(a);
        }}
        className="relative"
      >
        {started ? (
          <Stage
            student={chapter.student}
            screen={base.screen}
            guest={base.guest === true}
            sceneKey={`${chapter.id}:${mount.n}`}
            scroller={scroller}
            overlay={
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" data-guide-overlay>
                {boxes.spot && overlay.spot && <div key={overlay.spot} className="hdh-guide-spot absolute rounded-box ring-2 ring-blue" style={{ top: boxes.spot.top - 4, left: boxes.spot.left - 4, width: boxes.spot.width + 8, height: boxes.spot.height + 8 }} />}
                {boxes.pulse && overlay.pulse && <div key={`${overlay.pulse.target}:${overlay.pulse.n}`} className="hdh-guide-pulse absolute rounded-box ring-4 ring-needle" style={{ top: boxes.pulse.top - 4, left: boxes.pulse.left - 4, width: boxes.pulse.width + 8, height: boxes.pulse.height + 8 }} />}
                {boxes.bubble && overlay.bubble && (
                  <p
                    key={overlay.bubble.text}
                    className="hdh-guide-bubble absolute max-w-[240px] rounded-box bg-ink px-3 py-2 text-caption font-bold text-on-blue shadow-e3"
                    style={boxes.bubble.top > 64 ? { bottom: `calc(100% - ${boxes.bubble.top - 8}px)`, left: Math.max(8, boxes.bubble.left) } : { top: boxes.bubble.top + boxes.bubble.height + 8, left: Math.max(8, boxes.bubble.left) }}
                    data-guide-bubble
                  >
                    {overlay.bubble.text}
                  </p>
                )}
                {overlay.cursor && (
                  <div className="hdh-guide-cursor absolute left-0 top-0" style={{ transform: `translate(${overlay.cursor.x}px, ${overlay.cursor.y}px)` }} data-guide-cursor>
                    {overlay.ripple > 0 && <span key={overlay.ripple} className="hdh-guide-ripple absolute -left-5 -top-5 h-10 w-10 rounded-full bg-blue" />}
                    <svg viewBox="0 0 24 24" width="28" height="28" className={`hdh-guide-arrow relative ${overlay.pressed ? 'scale-90' : ''}`}>
                      <path d="M4 2.5v17l4.6-4.3 3 6.6 2.9-1.3-3-6.5H18z" className="fill-ink stroke-card" strokeWidth="1.5" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </div>
            }
          />
        ) : (
          <div className="hdh-wash flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-card border border-line p-8 text-center" data-guide-poster>
            <Illustration name="signpost" size={96} />
            <p className="text-section text-deep">{chapter.lead}</p>
            <button type="button" onClick={() => setStarted(true)} className="hdh-lift hdh-btn-primary inline-flex min-h-[48px] items-center gap-2 rounded-pill px-6 text-body font-bold text-on-blue">
              <PlayIcon /> {reduced ? t.open : t.start}
            </button>
            <p className="text-caption text-muted">{t.meta(steps.length)}</p>
          </div>
        )}
        {started && state.done && after && <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/95 p-4">{after}</div>}
      </div>

      {/* 자막: 한 단계 한 문장. 화면 낭독기는 재생 화면 대신 이 문장을 읽는다 */}
      <div className="mt-4 min-h-[72px]" data-guide-caption>
        <p className="text-small font-bold tabular-nums text-blue">{t.step(state.index + 1, steps.length)}</p>
        <p role="status" aria-live="polite" className="mt-1 text-lead font-bold text-ink">
          {started ? step.caption : chapter.lead}
        </p>
      </div>

      {/* 진행 막대: 단계마다 한 칸. 누르면 그 단계로 */}
      <ol className="mt-2 flex gap-1" aria-label={t.progress}>
        {steps.map((s, i) => (
          <li key={s.id} className="flex-1">
            <button
              type="button"
              aria-label={t.goStep(i + 1)}
              aria-current={started && i === state.index ? 'step' : undefined}
              onClick={() => {
                setStarted(true);
                act({ type: 'go', index: i });
              }}
              className="flex h-11 w-full items-center"
            >
              <span className={`block h-1.5 w-full overflow-hidden rounded-pill ${i < state.index || (state.done && started) ? 'bg-blue' : 'bg-line'}`}>
                {started && i === state.index && !state.done && <span key={`${mount.n}:${i}:${reduced}`} className={`hdh-guide-bar block h-full origin-left rounded-pill bg-blue ${reduced ? '' : 'hdh-guide-bar-run'}`} style={{ animationDuration: `${stepMs(s, state.speed * rate)}ms`, animationPlayState: state.playing ? 'running' : 'paused' }} />}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-1 flex flex-wrap items-center gap-2" data-guide-controls>
        <button type="button" className={ctl} aria-label={t.prev} disabled={!started || state.index === 0} onClick={() => act({ type: 'prev' })}>
          <SkipIcon back />
        </button>
        {!reduced && (
          <button
            type="button"
            className={`${ctl} min-w-[96px] gap-2`}
            onClick={() => {
              if (!started) setStarted(true);
              else act({ type: 'toggle' });
            }}
            data-guide-toggle
          >
            {status === 'playing' ? <PauseIcon /> : <PlayIcon />}
            {status === 'playing' ? t.pause : status === 'done' ? t.again : t.play}
          </button>
        )}
        <button
          type="button"
          className={ctl}
          aria-label={t.next}
          disabled={started && state.done}
          onClick={() => {
            if (!started) setStarted(true);
            else act({ type: 'next' });
          }}
        >
          <SkipIcon />
        </button>
        <button
          type="button"
          className={ctl}
          disabled={!started}
          onClick={() => act({ type: 'restart' })}
        >
          {t.restart}
        </button>
        {!reduced && (
          <button type="button" className={`${ctl} ml-auto tabular-nums`} aria-label={t.speedLabel(state.speed)} onClick={() => act({ type: 'speed' })} data-guide-speed>
            {t.speed(state.speed)}
          </button>
        )}
      </div>
      <p className="mt-2 hidden text-small text-muted sm:block">{reduced ? t.keysReduced : t.keys}</p>
    </section>
  );
}

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden className="fill-current">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.5-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z" />
  </svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden className="fill-current">
    <rect x="6" y="5" width="4.5" height="14" rx="1.5" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1.5" />
  </svg>
);
const SkipIcon = ({ back = false }: { back?: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden className={`fill-current ${back ? 'rotate-180' : ''}`}>
    <path d="M5 6v12a1 1 0 0 0 1.6.8L14 13.3V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.7L6.6 5.2A1 1 0 0 0 5 6z" />
  </svg>
);
