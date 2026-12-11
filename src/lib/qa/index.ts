// 학교 원문 근거 찾기: 검색 색인(src/data/qa/qa-index.json, scripts/qa-index.mts가 만든다)에서 질문과 맞는 문단을 찾는다.
// 한국어 두 글자 단위(바이그램)로 겹치는 정도를 세고, 동의어 표로 말을 바꿔 본다. 답 문장을 만들지 않고 원문 문단만 돌려준다.
// 서버·AI API·시계·무작위를 쓰지 않는다(같은 질문이면 같은 결과). data와 타입만 쓴다.

export type QaSourceKind = 'web' | 'pdf' | 'summary';

export interface QaParagraph {
  s: number;
  path: string[];
  page: number | null;
  url: string;
  text: string;
}

export interface QaIndexRaw {
  sources: { id: string; title: string; kind: QaSourceKind; file: string; url: string }[];
  paragraphs: QaParagraph[];
}

export interface QaIndex {
  raw: QaIndexRaw;
  /** 문단마다 바이그램 집합(제목 경로 + 글) */
  grams: Set<string>[];
  /** 문단마다 띄어쓰기·기호를 뺀 글(제목 경로 + 글) */
  flat: string[];
  /** 문단마다 띄어쓰기·기호를 뺀 제목 경로 */
  flatPath: string[];
  /** 바이그램이 나온 문단 수 */
  df: Map<string, number>;
}

/** 소문자로 바꾸고 한글·영문·숫자만 남긴다 */
export const normalize = (s: string): string => s.toLowerCase().replace(/[^가-힣a-z0-9]/g, '');

export function bigrams(s: string): string[] {
  const n = normalize(s);
  if (n.length < 2) return n ? [n] : [];
  const out: string[] = [];
  for (let i = 0; i < n.length - 1; i++) out.push(n.slice(i, i + 2));
  return out;
}

export function buildQaIndex(raw: QaIndexRaw): QaIndex {
  const grams: Set<string>[] = [];
  const flat: string[] = [];
  const flatPath: string[] = [];
  const df = new Map<string, number>();
  for (const p of raw.paragraphs) {
    const path = normalize(p.path.join(' '));
    const f = path + normalize(p.text);
    const g = new Set(bigrams(f));
    grams.push(g);
    flat.push(f);
    flatPath.push(path);
    for (const b of g) df.set(b, (df.get(b) ?? 0) + 1);
  }
  return { raw, grams, flat, flatPath, df };
}

/**
 * 동의어 표. 한 묶음 안의 말은 서로 바꿔 찾아본다(학생이 쓰는 말 ↔ 학교 원문의 말).
 * 앞의 것이 학생이 자주 쓰는 말, 뒤의 것이 원문에 나오는 말이다.
 */
export const SYNONYMS: readonly (readonly string[])[] = [
  ['전과', '전부과'],
  ['부전공', '다전공'],
  ['복수전공', '다전공'],
  ['복전', '다전공'],
  ['선필교', '선택필수교양'],
  ['교필', '교양필수'],
  ['전필', '전공필수'],
  ['전선', '전공선택'],
  ['전기', '전공기초'],
  ['여름학기', '계절학기'],
  ['겨울학기', '계절학기'],
  ['계절학기', '여름계절학기'],
  ['졸업유예', '학사학위취득유예'],
  ['졸업연기', '학사학위취득유예'],
  ['md', '마이크로디그리', 'microdegree'],
  ['수강포기', '수강신청포기'],
  ['바꾸', '변경'],
  ['바꿔', '변경'],
  ['옮기', '변경'],
  ['재이수', '재수강'],
  ['한도', '최대'],
  ['자격', '대상'],
  ['조건', '자격'],
  ['조건', '대상'],
  ['넘으', '이월'],
  ['넘는', '이월'],
  ['넘은', '이월'],
  ['미루고', '유예'],
  ['미루', '유예'],
  ['이월', '넘은포인트'],
  ['휴복학', '휴학'],
  ['비교과점수', '비교과포인트'],
  ['교양영역', '선택필수교양'],
];

/** 질문에서 뺄 말(검색에 도움이 안 되는 물음 말) */
const STOP = new Set([
  ...['어떻게', '언제', '언제까지', '언제부터', '얼마나', '몇', '몇개', '무엇', '무엇인가요', '뭐', '뭘', '뭐예요', '뭐에요', '뭔가요', '뭐야', '왜', '어디', '어디서', '누구', '누구에게', '방법'],
  ...['저', '제가', '저는', '내', '나', '나는', '그', '이', '좀', '혹시', '그리고', '또', '꼭', '최대한', '다', '더', '잘'],
  ...['알려줘', '알려주세요', '궁금해요', '궁금', '있어', '있어요', '있나', '있나요', '있는', '없는', '없나요', '되나', '되나요', '돼요', '되는', '되면', '해요', '하나', '하는', '하면', '하려면', '하려고', '해야', '해야해요', '할', '할까', '할까요', '수', '가능', '가능해요', '가능한가요', '건가요', '인가요'],
  ...['들을', '들어', '들어야', '듣고', '듣는', '들으면', '받을', '받으면', '받으려면', '받나요', '신청하려면', '하고', '싶어요', '싶은데'],
]);

/** 말끝(조사·어미). 긴 것부터 떼고, 두 글자 이상 남을 때만 뗀다 */
const ENDINGS = [
  '하려면',
  '으려면',
  '해야',
  '어야',
  '아야',
  '려면',
  '할수있나요',
  '할수있어요',
  '수있나요',
  '수있어요',
  '있나요',
  '되나요',
  '하나요',
  '인가요',
  '할까요',
  '일까요',
  '이에요',
  '예요',
  '해요',
  '나요',
  '가요',
  '까요',
  '으면',
  '하면',
  '에서',
  '으로',
  '까지',
  '부터',
  '은요',
  '는요',
  '은',
  '는',
  '이',
  '가',
  '을',
  '를',
  '에',
  '의',
  '도',
  '로',
  '면',
  '요',
];

function stripEnding(token: string): string {
  let t = token;
  for (let pass = 0; pass < 2; pass++) {
    const e = ENDINGS.find((x) => t.endsWith(x) && t.length - x.length >= 2);
    if (!e) break;
    t = t.slice(0, t.length - e.length);
  }
  return t;
}

/** 질문 → 검색할 말 */
export function queryTerms(query: string): string[] {
  const out: string[] = [];
  for (const raw of query.split(/\s+/)) {
    const n = normalize(raw);
    if (!n || STOP.has(n)) continue;
    const t = stripEnding(n);
    if (STOP.has(t)) continue;
    if (t.length < 2 && !/\d/.test(t)) continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

const MAX_VARIANTS = 24;

/** 동의어로 바꿔 본 검색어 묶음들(첫 묶음은 바꾸지 않은 것) */
export function termVariants(terms: string[]): string[][] {
  const options = terms.map((t) => {
    const alts = new Set([t]);
    for (const group of SYNONYMS)
      for (const w of group) {
        if (!t.includes(w)) continue;
        for (const other of group) if (other !== w) alts.add(t === w ? other : t.replace(w, other));
      }
    return [...alts];
  });
  let variants: string[][] = [[]];
  for (const alts of options) {
    const next: string[][] = [];
    for (const v of variants) for (const a of alts) if (next.length < MAX_VARIANTS) next.push([...v, a]);
    variants = next;
  }
  return variants;
}

export interface QaHit {
  index: number;
  paragraph: QaParagraph;
  /** 0~1. 검색어 바이그램이 문단에 있는 비율(드문 바이그램일수록 무겁게)과 검색어가 통째로 나오는 비율 */
  score: number;
  /** 이 문단을 찾은 검색어(동의어로 바꾼 것 포함). 강조에 쓴다 */
  terms: string[];
}

export interface QaResult {
  terms: string[];
  hits: QaHit[];
  /** 가장 높은 점수가 기준(minScore)을 넘었는지. 넘지 못하면 화면은 답을 만들지 않는다 */
  found: boolean;
}

/** 이 점수보다 낮으면 "원문에서 찾지 못했어요"(자주 묻는 질문 20개와 엉뚱한 질문으로 맞췄다, tests/qa.test.ts) */
export const MIN_SCORE = 0.7;

/** 검색어가 다른 낱말의 일부로만 나올 때 빼고 센다(예: "전과"는 "전과정", "전과목"이 아니다) */
const FALSE_FRIENDS: Record<string, RegExp> = { 전과: /전과정|전과목/g };

/** 그 검색어로 볼 문단 글(헷갈리는 낱말을 뺀 것) */
const textFor = (ix: QaIndex, i: number, t: string): string => (FALSE_FRIENDS[t] ? ix.flat[i].replace(FALSE_FRIENDS[t], '') : ix.flat[i]);

/** 같은 점수끼리 가르는 값: 검색어가 여러 번 나올수록, 문단이 짧을수록 높다 */
function densityOf(ix: QaIndex, i: number, terms: string[]): number {
  const n = ix.raw.paragraphs.length;
  let d = 0;
  for (const t of terms) {
    const w = bigrams(t).reduce((s, b) => s + Math.log(1 + n / (1 + (ix.df.get(b) ?? 0))), 0);
    let count = 0;
    const f = textFor(ix, i, t);
    for (let at = f.indexOf(t); at >= 0 && count < 5; at = f.indexOf(t, at + t.length)) count++;
    d += w * count;
  }
  return d / (1 + ix.flat[i].length / 1500);
}

function scoreOf(ix: QaIndex, i: number, terms: string[]): number {
  const n = ix.raw.paragraphs.length;
  const w = (b: string) => Math.log(1 + n / (1 + (ix.df.get(b) ?? 0)));
  let total = 0;
  let got = 0;
  let wholeTotal = 0;
  let whole = 0;
  let inPath = 0;
  for (const t of terms) {
    const gs = [...new Set(bigrams(t))];
    const tw = gs.reduce((s, b) => s + w(b), 0);
    total += tw;
    const f = FALSE_FRIENDS[t] ? textFor(ix, i, t) : null;
    got += gs.reduce((s, b) => s + ((f ? f.includes(b) : ix.grams[i].has(b)) ? w(b) : 0), 0);
    wholeTotal += tw;
    if ((f ?? ix.flat[i]).includes(t)) whole += tw;
    if (ix.flatPath[i].includes(t)) inPath += tw;
  }
  if (total === 0) return 0;
  return Math.min(1, 0.3 * (got / total) + 0.5 * (whole / wholeTotal) + 0.2 * (inPath / wholeTotal));
}

/** 질문과 맞는 문단 상위 limit개. 같은 글의 문단은 한 번만 */
export function searchQa(ix: QaIndex, query: string, limit = 3, minScore = MIN_SCORE): QaResult {
  const terms = queryTerms(query);
  if (terms.length === 0) return { terms, hits: [], found: false };
  const variants = termVariants(terms);
  const best: (QaHit & { density: number })[] = [];
  ix.raw.paragraphs.forEach((p, i) => {
    let top = 0;
    let used = variants[0];
    for (const v of variants) {
      const s = scoreOf(ix, i, v);
      if (s > top + 1e-9) {
        top = s;
        used = v;
      }
    }
    if (top > 0) best.push({ index: i, paragraph: p, score: Math.round(top * 1000) / 1000, terms: used, density: densityOf(ix, i, used) });
  });
  best.sort((a, b) => b.score - a.score || b.density - a.density || a.index - b.index);
  const hits: QaHit[] = [];
  const seen = new Set<string>();
  for (const h of best) {
    const key = normalize(h.paragraph.text).slice(0, 120);
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({ index: h.index, paragraph: h.paragraph, score: h.score, terms: h.terms });
    if (hits.length >= limit) break;
  }
  return { terms, hits, found: (hits[0]?.score ?? 0) >= minScore };
}

export interface Segment {
  text: string;
  hit: boolean;
}

/** 원문을 검색어 강조 조각으로 나눈다. 원문에 띄어쓰기가 있어도(예: "트랙 변경") 찾는다 */
export function highlight(text: string, terms: string[]): Segment[] {
  const ranges: [number, number][] = [];
  for (const t of terms) {
    if (t.length < 2) continue;
    const re = new RegExp([...t].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s()·]*'), 'gi');
    for (const m of text.matchAll(re)) if (m[0].length > 0) ranges.push([m.index!, m.index! + m[0].length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  const out: Segment[] = [];
  let at = 0;
  for (const [a, b] of merged) {
    if (a > at) out.push({ text: text.slice(at, a), hit: false });
    out.push({ text: text.slice(a, b), hit: true });
    at = b;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}
