'use client';

// 비교함의 판 목록과 나란히 볼 판(학생별). 체험 모드에서는 이 브라우저(localStorage)에만 둔다.
// 저장한 것이 없으면 기본 판(viewModel defaultVariantList)을 쓴다. 판의 숫자는 저장하지 않고 열 때마다 다시 센다.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { MAX_SIDE_BY_SIDE, MAX_VARIANTS, PlanVariantSchema, type PlanVariant } from '@/lib/compare';
import { store } from '@/components/storage';
import { onOtherTab } from '@/features/app/otherTabs';

const KEY = 'hdh-compare-v1';
/** "이 판을 내 로드맵으로"·"이 계획을 내 로드맵으로" 때 남겨 두는 예전 로드맵 판의 id(하나만) */
export const BACKUP_VARIANT_ID = 'backup';

const EntrySchema = z.object({ variants: z.array(PlanVariantSchema), selected: z.array(z.string()) });
export type CompareEntry = z.infer<typeof EntrySchema>;
const SavedSchema = z.record(z.string(), EntrySchema);
type Saved = z.infer<typeof SavedSchema>;

let state: Saved | null = null;
const listeners = new Set<() => void>();
const EMPTY: Saved = {};

function read(): Saved {
  if (state) return state;
  try {
    const raw = store.getItem(KEY);
    state = raw ? SavedSchema.parse(JSON.parse(raw)) : {};
  } catch {
    state = {};
  }
  return state;
}

/** 바꾸기 직전에 부른다(되돌리기 기록, features/demo/state.tsx가 등록) */
let beforeWrite: ((studentId: string) => void) | null = null;
export function onBeforeCompareWrite(fn: ((studentId: string) => void) | null) {
  beforeWrite = fn;
}

function write(next: Saved) {
  state = next;
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장할 수 없는 환경에서는 화면 안에서만 유지한다.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
onOtherTab([KEY], () => {
  state = null;
  listeners.forEach((l) => l());
});

export function useCompareStore(): Saved {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** 저장한 것이 있으면 그것, 없으면 기본 판(앞에서 3개를 나란히) */
export function entryOf(saved: Saved, studentId: string, defaults: () => PlanVariant[]): CompareEntry {
  const hit = saved[studentId];
  if (hit && hit.variants.length > 0) return hit;
  const variants = defaults();
  return { variants, selected: variants.slice(0, MAX_SIDE_BY_SIDE).map((v) => v.id) };
}

const put = (studentId: string, entry: CompareEntry) => {
  beforeWrite?.(studentId);
  write({ ...read(), [studentId]: entry });
};

/** 학생의 저장된 판 목록(없으면 undefined). 되돌리기 기록에 쓴다 */
export const peekCompare = (studentId: string): CompareEntry | undefined => read()[studentId];
/** 되돌리기·다시하기: 기록해 둔 판 목록으로(기록하지 않는다) */
export function restoreCompare(studentId: string, entry: CompareEntry | undefined) {
  const { [studentId]: _drop, ...rest } = read();
  void _drop;
  write(entry ? { ...rest, [studentId]: entry } : rest);
}

export const compareActions = {
  /** 판을 더한다(나란히 볼 판이 3개 미만이면 바로 고른다). 가득 차면 false */
  add(studentId: string, entry: CompareEntry, v: PlanVariant): boolean {
    if (entry.variants.length >= MAX_VARIANTS) return false;
    const selected = entry.selected.length < MAX_SIDE_BY_SIDE ? [...entry.selected, v.id] : entry.selected;
    put(studentId, { variants: [...entry.variants, v], selected });
    return true;
  },
  rename(studentId: string, entry: CompareEntry, id: string, name: string) {
    put(studentId, { ...entry, variants: entry.variants.map((v) => (v.id === id ? { ...v, name } : v)) });
  },
  remove(studentId: string, entry: CompareEntry, id: string) {
    put(studentId, { variants: entry.variants.filter((v) => v.id !== id), selected: entry.selected.filter((x) => x !== id) });
  },
  /** 나란히 볼 판 켜고 끄기. 이미 3개면 false */
  toggle(studentId: string, entry: CompareEntry, id: string): boolean {
    if (entry.selected.includes(id)) {
      put(studentId, { ...entry, selected: entry.selected.filter((x) => x !== id) });
      return true;
    }
    if (entry.selected.length >= MAX_SIDE_BY_SIDE) return false;
    put(studentId, { ...entry, selected: [...entry.selected, id] });
    return true;
  },
  /** 남겨 둔 예전 로드맵 판을 더하거나 바꾼다(같은 id 하나만) */
  keepBackup(studentId: string, entry: CompareEntry, backup: PlanVariant) {
    const rest = entry.variants.filter((v) => v.id !== backup.id);
    const variants = [...rest, backup].slice(-MAX_VARIANTS);
    put(studentId, { variants, selected: entry.selected.filter((x) => variants.some((v) => v.id === x)) });
  },
  reset: () => write({}),
};
