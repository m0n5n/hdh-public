// 자료 관리(D-060)에서 적용한 자료를 이 브라우저에 쓰고 지운다. 읽는 쪽은 lib/center/override.ts다.
import { store } from '@/components/storage';
import { CENTER_DATA_KEY, centerData, type CenterData } from '@/lib/center/override';

/** 적용한다. 저장이 막힌 브라우저면 false(새로 열면 사라지므로 적용하지 않는다) */
export function applyCenterData<K extends keyof CenterData>(kind: K, data: unknown, at: string): boolean {
  if (store.isMemoryOnly()) return false;
  const text = JSON.stringify({ ...centerData(), [kind]: { at, data } });
  store.setItem(CENTER_DATA_KEY, text);
  return store.getItem(CENTER_DATA_KEY) === text;
}

export function undoCenterData(kind: keyof CenterData): void {
  const rest: CenterData = { ...centerData() };
  delete rest[kind];
  if (Object.keys(rest).length === 0) store.removeItem(CENTER_DATA_KEY);
  else store.setItem(CENTER_DATA_KEY, JSON.stringify(rest));
}

/** 모두 지운다. 지운 것이 있으면 true(화면을 새로 열어야 한다) */
export function resetCenterData(): boolean {
  const had = Object.keys(centerData()).length > 0;
  store.removeItem(CENTER_DATA_KEY);
  return had;
}
