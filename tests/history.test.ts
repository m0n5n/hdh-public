// 로드맵·비교함 되돌리기 기록(M-6)
import { describe, expect, it } from 'vitest';
import { COALESCE_MS, HISTORY_LIMIT, emptyHistory, record, redo, shortcutOf, undo } from '../src/lib/history';

describe('되돌리기 기록', () => {
  it('기록 → 되돌리기 → 다시하기', () => {
    let h = emptyHistory<number>();
    h = record(h, 1, { key: 'a', at: 0, group: 1 });
    h = record(h, 2, { key: 'b', at: 5000, group: 2 });
    const u = undo(h, 3)!;
    expect(u.state).toBe(2);
    const u2 = undo(u.history, 2)!;
    expect(u2.state).toBe(1);
    expect(undo(u2.history, 1)).toBeNull();
    const r = redo(u2.history, 1)!;
    expect(r.state).toBe(2);
    expect(redo(r.history, 2)!.state).toBe(3);
  });
  it('최근 20개만 남긴다', () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < 30; i++) h = record(h, i, { key: `k${i}`, at: i * 10000, group: i });
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]).toBe(10);
  });
  it('같은 묶음(한 번의 큰 변경)은 하나로 되돌린다', () => {
    let h = emptyHistory<string>();
    h = record(h, 'before', { key: 'edit:r1', at: 0, group: 7 });
    h = record(h, 'mid', { key: 'compare', at: 1, group: 7 });
    expect(h.past).toEqual(['before']);
    expect(undo(h, 'after')!.state).toBe('before');
  });
  it('같은 키가 짧게 이어지면(글자 입력) 합치고, 시간이 지나면 새로 쌓는다', () => {
    let h = emptyHistory<string>();
    h = record(h, 'a', { key: 'edit:r1', at: 0, group: 1 });
    h = record(h, 'ab', { key: 'edit:r1', at: COALESCE_MS - 1, group: 2 });
    expect(h.past).toEqual(['a']);
    h = record(h, 'abc', { key: 'edit:r1', at: COALESCE_MS * 3, group: 3 });
    expect(h.past).toEqual(['a', 'abc']);
  });
  it('새 변경을 기록하면 다시하기 목록은 비운다', () => {
    let h = emptyHistory<number>();
    h = record(h, 1, { key: 'a', at: 0, group: 1 });
    const u = undo(h, 2)!;
    expect(u.history.future).toEqual([2]);
    expect(record(u.history, 1, { key: 'b', at: 9000, group: 2 }).future).toEqual([]);
  });
  it('단축키', () => {
    expect(shortcutOf({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false })).toBe('undo');
    expect(shortcutOf({ key: 'Z', ctrlKey: false, metaKey: true, shiftKey: true })).toBe('redo');
    expect(shortcutOf({ key: 'y', ctrlKey: true, metaKey: false, shiftKey: false })).toBe('redo');
    expect(shortcutOf({ key: 'z', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
  });
});
