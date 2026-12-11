// 통합 검색(M-4): 화면·용어·과목·비교과·자격증 문서 목록에서 찾는 말과 맞는 것을 종류별로 묶는다.
// 학교 규정 원문은 lib/qa(검색 색인)가 따로 찾는다. 서버·시계·무작위를 쓰지 않는다(같은 검색어면 같은 결과). 타입만 쓴다.

export const SEARCH_KINDS = ['screen', 'glossary', 'course', 'program', 'cert', 'rule'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export interface SearchDoc {
  kind: SearchKind;
  id: string;
  title: string;
  sub: string;
  /** 제목 말고도 맞춰 볼 말(과목코드, 같은 말, 설명) */
  keywords: string[];
  /** 고르면 갈 곳: 화면 id(+ 주소 조각) 또는 바깥 주소 */
  to: { screen: string; hash?: string; query?: string } | { url: string };
}

export interface SearchHit {
  doc: SearchDoc;
  score: number;
}

export interface SearchGroup {
  kind: SearchKind;
  hits: SearchHit[];
  /** 자른 뒤 남은 수 */
  more: number;
}

/** 소문자로 바꾸고 띄어쓰기·기호를 뺀다 */
export const flatten = (s: string): string => s.toLowerCase().replace(/[^가-힣a-z0-9]/g, '');

export interface SearchIndex {
  docs: SearchDoc[];
  title: string[];
  rest: string[];
}

export function buildSearchIndex(docs: SearchDoc[]): SearchIndex {
  return { docs, title: docs.map((d) => flatten(d.title)), rest: docs.map((d) => flatten([...d.keywords, d.sub].join(' '))) };
}

/**
 * 점수: 제목이 같으면 100, 제목이 찾는 말로 시작하면 80, 제목에 들어 있으면 60, 같은 말·코드·설명에 들어 있으면 40.
 * 찾는 말이 띄어 쓴 여러 낱말이면 낱말이 모두 들어 있어야 하고(제목 또는 설명), 가장 낮은 낱말 점수를 쓴다.
 */
export function scoreDoc(ix: SearchIndex, i: number, words: string[]): number {
  let min = Infinity;
  for (const w of words) {
    const t = ix.title[i];
    const s = t === w ? 100 : t.startsWith(w) ? 80 : t.includes(w) ? 60 : ix.rest[i].includes(w) ? 40 : 0;
    if (s === 0) return 0;
    min = Math.min(min, s);
  }
  return min === Infinity ? 0 : min;
}

export const queryWords = (q: string): string[] => q.trim().split(/\s+/).map(flatten).filter((w) => w.length > 0);

/** 종류별로 묶은 결과. 종류마다 limit개, 점수가 높은 순(같으면 짧은 제목, 넣은 순서) */
export function searchDocs(ix: SearchIndex, q: string, limit = 5): SearchGroup[] {
  const words = queryWords(q);
  if (words.length === 0) return [];
  const by = new Map<SearchKind, SearchHit[]>();
  ix.docs.forEach((doc, i) => {
    const score = scoreDoc(ix, i, words);
    if (score === 0) return;
    const list = by.get(doc.kind) ?? [];
    list.push({ doc, score });
    by.set(doc.kind, list);
  });
  return SEARCH_KINDS.flatMap((kind) => {
    const list = by.get(kind);
    if (!list) return [];
    const order = new Map(ix.docs.map((d, i) => [d, i]));
    list.sort((a, b) => b.score - a.score || a.doc.title.length - b.doc.title.length || order.get(a.doc)! - order.get(b.doc)!);
    return [{ kind, hits: list.slice(0, limit), more: Math.max(0, list.length - limit) }];
  });
}

/** 결과를 키보드로 위아래 움직일 때의 차례(묶음 순서대로 한 줄로 편다) */
export const flatHits = (groups: readonly SearchGroup[]): SearchHit[] => groups.flatMap((g) => g.hits);

/** 위아래 화살표: 끝에서 처음으로 돈다. 결과가 없으면 -1 */
export function moveActive(active: number, count: number, dir: 1 | -1): number {
  if (count <= 0) return -1;
  if (active < 0) return dir === 1 ? 0 : count - 1;
  return (active + dir + count) % count;
}

/** 최근 검색: 같은 말은 맨 앞으로, 최대 max개 */
export function pushRecent(list: readonly string[], q: string, max = 6): string[] {
  const v = q.trim();
  if (!v) return [...list];
  return [v, ...list.filter((x) => x !== v)].slice(0, max);
}
