// 짧은 시간에 여러 번 묻는 것을 막는다. 서버 메모리라 인스턴스마다 따로 세는 느슨한 울타리다(docs/ask.md).
// 학교 안에서는 여러 학생이 한 주소를 함께 쓰니 한 주소의 수를 너무 작게 잡지 않는다. 막히면 화면은 원문을 그대로 보인다.
export const LIMIT = { perMinute: 30, all: 120, maxKeys: 5000 } as const;

export type Hits = Map<string, number[]>;

/** 지금 물어도 되는가. 되면 센다. key는 접속 주소이고 메모리에 1분만 둔다 */
export function allow(hits: Hits, key: string, nowMs: number): boolean {
  const since = nowMs - 60_000;
  let total = 0;
  for (const [k, times] of hits) {
    const kept = times.filter((t) => t > since);
    if (kept.length) hits.set(k, kept);
    else hits.delete(k);
    total += kept.length;
  }
  const mine = hits.get(key) ?? [];
  if (mine.length >= LIMIT.perMinute || total >= LIMIT.all || (mine.length === 0 && hits.size >= LIMIT.maxKeys)) return false;
  hits.set(key, [...mine, nowMs]);
  return true;
}
