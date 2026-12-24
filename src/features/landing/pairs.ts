// 첫 화면 오른쪽 카드(AN-4): 트랙 두 개 → 진로 한 줄 → 먼저 들을 과목 네 개. 브라우저가 받는 작은 표와 그것을 읽는 함수만 둔다.
// 표는 빌드 때 트랙 조합 화면(/explore)과 같은 함수(buildPairView)로 만든다(./pairs.server.ts). 그래서 첫 화면에 계산 모듈도 교육과정 자료도 들어가지 않고 두 화면의 값이 같다.

export interface PairTrack {
  id: string;
  name: string;
  college: string;
}
/** 조합 하나: [진로 번호, 책자 조합이면 1, 과목 번호 · 자리(0 제1, 1 제2) · 학기 순번 …] */
export type PairRow = number[];
export interface PairTable {
  tracks: PairTrack[];
  careers: string[];
  courses: string[];
  /** rows[제1트랙][제2트랙]. 같은 트랙이면 null */
  rows: (PairRow | null)[][];
  /** 처음 보여 줄 조합 */
  first: readonly [string, string];
  /** 순서를 가리지 않은 조합 수 */
  count: number;
}
export interface PairPeek {
  inBook: boolean;
  career: string;
  courses: { name: string; slot: 'primary' | 'secondary'; year: number; semester: number }[];
}

/** 보일 과목 수 */
export const PEEK_COURSES = 4;

export function peekPair(table: PairTable, a: string, b: string): PairPeek | null {
  const at = (id: string) => table.tracks.findIndex((t) => t.id === id);
  const row = table.rows[at(a)]?.[at(b)];
  if (!row) return null;
  const [career, inBook, ...rest] = row;
  const courses = Array.from({ length: rest.length / 3 }, (_, i) => {
    const [course, slot, term] = rest.slice(i * 3, i * 3 + 3);
    return { name: table.courses[course], slot: slot === 0 ? ('primary' as const) : ('secondary' as const), year: Math.ceil(term / 2), semester: ((term - 1) % 2) + 1 };
  });
  return { inBook: inBook === 1, career: table.careers[career], courses };
}
