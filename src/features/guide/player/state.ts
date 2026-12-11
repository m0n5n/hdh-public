// 장면 재생기의 상태(G-1): 지금 단계, 재생 중인지, 속도. 화면(Player.tsx)은 이 값만 그린다(tests/guide-player.test.ts).
// 시간은 인자로 받는다(같은 입력 → 같은 값).
import type { GuideAction, GuideStep } from '../schema';

export const SPEEDS = [1, 1.5] as const;
export type Speed = (typeof SPEEDS)[number];

export interface PlayerState {
  index: number;
  playing: boolean;
  speed: Speed;
  /** 마지막 단계까지 다 봤는지 */
  done: boolean;
}
export type PlayerAction = { type: 'play' } | { type: 'pause' } | { type: 'toggle' } | { type: 'next' } | { type: 'prev' } | { type: 'restart' } | { type: 'go'; index: number } | { type: 'speed' } | { type: 'finished-step' };

export const initialPlayer = (autoplay: boolean): PlayerState => ({ index: 0, playing: autoplay, speed: 1, done: false });

/** count: 단계 수. 자동 넘김(finished-step)은 마지막 단계에서 멈추고 done */
export function playerReducer(state: PlayerState, action: PlayerAction, count: number): PlayerState {
  const last = count - 1;
  switch (action.type) {
    case 'play':
      return state.done ? { ...state, index: 0, playing: true, done: false } : { ...state, playing: true };
    case 'pause':
      return { ...state, playing: false };
    case 'toggle':
      return playerReducer(state, { type: state.playing ? 'pause' : 'play' }, count);
    case 'next':
      return state.index >= last ? { ...state, playing: false, done: true } : { ...state, index: state.index + 1, done: false };
    case 'prev':
      return { ...state, index: Math.max(0, state.index - 1), done: false };
    case 'restart':
      return { ...state, index: 0, playing: true, done: false };
    case 'go':
      return { ...state, index: Math.min(last, Math.max(0, action.index)), done: false };
    case 'speed':
      return { ...state, speed: SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length] };
    case 'finished-step':
      if (!state.playing) return state;
      return state.index >= last ? { ...state, playing: false, done: true } : { ...state, index: state.index + 1 };
  }
}

/** 키보드: ← 이전, → 다음, 스페이스 멈춤/재생 */
export function playerKey(key: string): PlayerAction | null {
  if (key === 'ArrowLeft') return { type: 'prev' };
  if (key === 'ArrowRight') return { type: 'next' };
  if (key === ' ' || key === 'Spacebar') return { type: 'toggle' };
  return null;
}

/** 좌우로 넘기기(휴대폰): 가로로 48px 넘게, 세로보다 많이 움직였을 때만 */
export function swipeAction(dx: number, dy: number): PlayerAction | null {
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? { type: 'next' } : { type: 'prev' };
}

/** 동작 하나에 걸리는 시간(ms, 1× 기준). 움직임은 200~400ms, 글자 입력은 글자 수만큼 */
export function actionMs(a: GuideAction): number {
  switch (a.type) {
    case 'move':
      return 400;
    case 'click':
      return 700;
    case 'type':
      return 400 + Math.min(2400, a.text.length * 70);
    case 'scroll':
      return 400;
    case 'highlight':
      return 300;
    case 'result':
      return 400;
    case 'bubble':
      return 300;
  }
}

/** 단계마다 4~7초: 동작 시간 + 읽는 시간(자막 글자 수). 속도로 나눈다 */
export function stepMs(step: Pick<GuideStep, 'actions' | 'caption'>, speed: number = 1): number {
  const acts = step.actions.reduce((a, x) => a + actionMs(x), 0);
  const read = 1800 + step.caption.length * 45;
  return Math.round(Math.min(7000, Math.max(4000, acts + read)) / speed);
}
