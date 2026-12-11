// 화면에서 쓰는 지금 시각과 무작위 id. 계산 모듈(lib)은 시계를 읽지 않으므로 화면이 이 값을 넘겨 준다.
export const nowMs = (): number => Date.now();

/** 공유·기록 id(주소에 쓸 수 있는 글자만) */
export function randomId(n = 12): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, n);
}

/** 밀리초 → "11월 27일" */
export function monthDayOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 밀리초 → "2026-11-27" */
export function isoOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
