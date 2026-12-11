// 장면 재생기의 상태(G-1): 자동 넘김·멈춤·이전/다음·처음부터·속도·키보드·좌우 넘기기·단계 길이.
import { describe, expect, it } from 'vitest';
import { actionMs, initialPlayer, playerKey, playerReducer, SPEEDS, stepMs, swipeAction, type PlayerState } from '../src/features/guide/player/state';
import { CHAPTERS } from '../src/features/guide/scenes';

const N = 4;
const run = (s: PlayerState, ...types: Parameters<typeof playerReducer>[1][]) => types.reduce((a, t) => playerReducer(a, t, N), s);

describe('재생기 상태', () => {
  it('자동 넘김: 단계가 끝나면 다음 단계로, 마지막 단계가 끝나면 멈추고 다 본 것으로', () => {
    let s = initialPlayer(true);
    expect(s).toEqual({ index: 0, playing: true, speed: 1, done: false });
    s = run(s, { type: 'finished-step' }, { type: 'finished-step' }, { type: 'finished-step' });
    expect(s.index).toBe(3);
    s = run(s, { type: 'finished-step' });
    expect(s).toMatchObject({ index: 3, playing: false, done: true });
  });

  it('멈춘 동안에는 자동으로 넘기지 않는다. 다시 재생하면 이어 간다', () => {
    let s = run(initialPlayer(true), { type: 'pause' });
    expect(run(s, { type: 'finished-step' })).toBe(s);
    s = run(s, { type: 'toggle' });
    expect(s.playing).toBe(true);
    expect(run(s, { type: 'finished-step' }).index).toBe(1);
  });

  it('이전은 처음에서 멈추고, 다음은 마지막에서 다 본 것으로. 단계로 바로 가기는 범위 안으로', () => {
    const s = initialPlayer(true);
    expect(run(s, { type: 'prev' }).index).toBe(0);
    expect(run(s, { type: 'next' }, { type: 'next' }, { type: 'prev' }).index).toBe(1);
    expect(run(s, { type: 'go', index: 99 }).index).toBe(3);
    expect(run(s, { type: 'go', index: -3 }).index).toBe(0);
    expect(run(s, { type: 'go', index: 3 }, { type: 'next' })).toMatchObject({ index: 3, done: true, playing: false });
  });

  it('다 본 뒤 재생을 누르면 처음부터. 처음부터는 언제나 첫 단계에서 재생', () => {
    const done = run(initialPlayer(true), { type: 'go', index: 3 }, { type: 'next' });
    expect(run(done, { type: 'play' })).toMatchObject({ index: 0, playing: true, done: false });
    expect(run(run(initialPlayer(true), { type: 'next' }, { type: 'pause' }), { type: 'restart' })).toMatchObject({ index: 0, playing: true, done: false });
  });

  it('속도는 1× ↔ 1.5×', () => {
    expect(SPEEDS).toEqual([1, 1.5]);
    const s = run(initialPlayer(true), { type: 'speed' });
    expect(s.speed).toBe(1.5);
    expect(run(s, { type: 'speed' }).speed).toBe(1);
  });

  it('키보드: ← 이전, → 다음, 스페이스 멈춤/재생. 다른 키는 아무것도 안 한다', () => {
    expect(playerKey('ArrowLeft')).toEqual({ type: 'prev' });
    expect(playerKey('ArrowRight')).toEqual({ type: 'next' });
    expect(playerKey(' ')).toEqual({ type: 'toggle' });
    expect(playerKey('Enter')).toBeNull();
  });

  it('좌우 넘기기: 왼쪽으로 밀면 다음, 오른쪽으로 밀면 이전. 짧거나 세로로 민 것은 무시', () => {
    expect(swipeAction(-80, 5)).toEqual({ type: 'next' });
    expect(swipeAction(80, -5)).toEqual({ type: 'prev' });
    expect(swipeAction(-30, 0)).toBeNull();
    expect(swipeAction(-80, 90)).toBeNull();
  });
});

describe('단계 길이', () => {
  it('움직임 하나는 200~400ms(누르기는 이동 400 + 눌림 300)', () => {
    expect(actionMs({ type: 'move', target: 'x' })).toBe(400);
    expect(actionMs({ type: 'highlight', target: 'x' })).toBe(300);
    expect(actionMs({ type: 'click', target: 'x' })).toBe(700);
    expect(actionMs({ type: 'type', target: 'x', text: '가'.repeat(100) })).toBe(2800);
  });

  it('모든 장의 모든 단계는 4~7초. 1.5×면 그만큼 짧다. 장 하나는 1분 안팎(40초 이하)', () => {
    for (const c of CHAPTERS) {
      let total = 0;
      for (const s of c.steps) {
        const ms = stepMs(s);
        expect(ms, `${c.id}:${s.id}`).toBeGreaterThanOrEqual(4000);
        expect(ms, `${c.id}:${s.id}`).toBeLessThanOrEqual(7000);
        expect(stepMs(s, 1.5)).toBe(Math.round(ms / 1.5));
        total += ms;
      }
      expect(total, c.id).toBeLessThanOrEqual(40_000);
    }
  });
});
