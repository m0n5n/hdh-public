'use client';

// 물어본 말과 답은 이 탭의 메모리에만 둔다(브라우저 저장소에도 넣지 않는다). 새로 고치거나 다른 학생으로 바꾸면 사라진다.
import { useSyncExternalStore } from 'react';
import type { AskAnswer } from './viewModel';

export interface Turn {
  id: number;
  q: string;
  /** null이면 찾는 중 */
  a: AskAnswer | null;
  failed?: boolean;
}
interface State {
  studentId: string;
  turns: readonly Turn[];
}
const EMPTY: readonly Turn[] = [];
const MAX = 20;
let state: State = { studentId: '', turns: EMPTY };
let nextId = 1;
const listeners = new Set<() => void>();
const set = (s: State) => {
  state = s;
  listeners.forEach((f) => f());
};

export const askStore = {
  add(studentId: string, q: string): number {
    const id = nextId++;
    set({ studentId, turns: [...(state.studentId === studentId ? state.turns : EMPTY), { id, q, a: null }].slice(-MAX) });
    return id;
  },
  /** 그 사이 지웠거나 학생이 바뀌었으면 아무것도 하지 않는다 */
  settle(id: number, patch: Partial<Turn>) {
    if (state.turns.some((x) => x.id === id)) set({ ...state, turns: state.turns.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  },
  remove: (id: number) => set({ ...state, turns: state.turns.filter((x) => x.id !== id) }),
  clear: () => set({ ...state, turns: EMPTY }),
};

export function useTurns(studentId: string): readonly Turn[] {
  const s = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state,
    () => state,
  );
  return s.studentId === studentId ? s.turns : EMPTY;
}
