// 되돌리기 / 다시하기 기록(M-6). 로드맵·비교함 편집 앞의 상태를 쌓아 둔다. 순수 함수만(시간은 인자로 받는다).
// 큰 변경(패키지 담기·판 적용)은 화면이 한 번에 여러 곳을 바꿔도 한 기록이 되게 "같은 묶음(group)"이면 합친다.

export const HISTORY_LIMIT = 20;
/** 같은 key의 변경이 이 시간(ms) 안에 이어지면 한 기록으로 합친다(제목 입력처럼 글자마다 바뀌는 변경) */
export const COALESCE_MS = 1000;

export interface History<T> {
  past: T[];
  future: T[];
  /** 마지막 기록의 묶음 정보(합치기 판단용) */
  last: { key: string; at: number; group: number } | null;
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], last: null });

/**
 * 바꾸기 직전 상태(before)를 기록한다. 다시하기 목록은 비운다.
 * - group이 마지막과 같으면(같은 이벤트 처리 안의 여러 변경) 새로 쌓지 않는다
 * - key가 같고 COALESCE_MS 안이면 새로 쌓지 않는다
 */
export function record<T>(h: History<T>, before: T, meta: { key: string; at: number; group: number }, limit = HISTORY_LIMIT): History<T> {
  const l = h.last;
  if (l && (l.group === meta.group || (l.key === meta.key && meta.at - l.at < COALESCE_MS))) return { ...h, future: [], last: meta };
  return { past: [...h.past, before].slice(-limit), future: [], last: meta };
}

/** 되돌리기: 마지막 기록으로. 지금 상태는 다시하기 목록에 */
export function undo<T>(h: History<T>, current: T): { history: History<T>; state: T } | null {
  if (h.past.length === 0) return null;
  const state = h.past[h.past.length - 1];
  return { state, history: { past: h.past.slice(0, -1), future: [current, ...h.future].slice(0, HISTORY_LIMIT), last: null } };
}

/** 다시하기 */
export function redo<T>(h: History<T>, current: T): { history: History<T>; state: T } | null {
  if (h.future.length === 0) return null;
  const [state, ...rest] = h.future;
  return { state, history: { past: [...h.past, current].slice(-HISTORY_LIMIT), future: rest, last: null } };
}

/** 키 입력이 되돌리기/다시하기인지(Ctrl/⌘+Z, Shift+Ctrl/⌘+Z, Ctrl+Y). 입력칸 안에서는 화면이 막는다 */
export function shortcutOf(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey?: boolean }): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (k === 'y' && e.ctrlKey && !e.shiftKey) return 'redo';
  return null;
}
