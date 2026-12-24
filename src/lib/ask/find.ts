// 물어보기의 찾기: 질문 → 학교 원문 문단과 그 안의 답 줄. 답을 만들지 않고 원문의 줄을 고르기만 한다.
// "질문에 있는 말이 문단에도 다 있을 때만" 찾은 것으로 본다. 하나라도 없으면 비슷한 문단이 있어도 찾지 못한 것이다(아는 척하지 않기).
// 시계 · 무작위 · 네트워크를 쓰지 않는다. 낱말 표는 words.ts, 색인은 lib/qa와 같은 것(src/data/qa/qa-index.json).
import { normalize, type QaIndex, type QaParagraph } from '../qa';
import { ENDING, FILLER, SPECIAL, VERBISH, WORDS, type Word } from './words';

export type AskWant = 'credit' | 'money' | 'when' | 'point' | 'grade' | 'count' | 'apply' | 'unit' | null;

export interface AskQuery {
  /** 띄어쓰기를 뺀 소문자 질문 */
  flat: string;
  words: Word[];
  /** 표에 없는 낱말(원문에 그대로 있어야 한다) */
  rest: string[];
  want: AskWant;
  /** 질문에 적은 학번(예: 23학번 → 2023) */
  year: number | null;
}

const squash = (s: string) => s.toLowerCase().replace(/[\s?!.,~"'“”‘’()ㅠㅜㅎㅋ·]/g, '');

/** 낱말 끝의 조사 · 어미 */
const TAIL =
  /(이라던데|라던데|한다던데|던데|인데요|인데|이에요|에요|예요|이요|이고요|이고|이랑|에서는|에서|에게|한테|으로|까지|부터|처럼|보다|이나|하고|해서|하면|하려면|되면|려면|이면|면|에는|은요|는요|은|는|이|가|을|를|에|의|도|로|랑|와|(?<!학)과|만|요|서|시|여)$/;

export function wantOf(flat: string): AskWant {
  if (UNIT.test(flat)) return 'unit';
  if (/평점.{0,8}(몇|얼마)|몇점부터|학점이?몇(이상|넘)|토[익플]몇|몇급/.test(flat)) return 'grade';
  if (/비교과.*(얼마|몇점)|포인트.*(얼마|몇)|헌혈.*몇점|몇포인트/.test(flat)) return 'point';
  if (/몇학점|학점(을|이|은|도)?(최대)?(몇|얼마나)|학점까지|졸업학점이?몇/.test(flat)) return 'credit';
  if (/얼마(?!나걸|동안|나오래)|비용|가격|금액|몇만원|몇원/.test(flat)) return 'money';
  if (/몇번|몇회|몇학기|몇년|(최대|얼마나).{0,4}(언제까지|오래)/.test(flat)) return 'count';
  if (/언제|며칠|몇월|몇일|날짜|신청기간/.test(flat)) return 'when';
  if (/어떻게신청|신청(은|을|하려면)?(어떻게|어디)|신청방법/.test(flat)) return 'apply';
  return null;
}

/** 몇 페이지 · 몇 명 · 몇 대 몇처럼 단위를 콕 집은 물음: 그 단위가 붙은 숫자가 있어야 답이다 */
const UNIT = /몇(페이지|장|글자|자|대|프로|퍼센트|시간|시|명|층|호|살)(?!기)/;

/** 물음의 꼴마다 답 줄에 있어야 하는 모양 */
const WANT: Record<Exclude<AskWant, null | 'unit'>, RegExp> = {
  credit: /\d+\s*(~\s*\d+\s*)?학점/,
  money: /\d\s*(만\s*)?원|\d\s*\/\s*\d+\s*해당/,
  when: /\d{1,2}\s*월|월\s*말|\d\s*주(?!요)|기간\s*:|\d+일|학기부터|학기차|정정기간|방학\s*(중|첫)/,
  point: /\d+\s*(포인트|point|pt|\/\s*회|점)|\|\s*\d+\s*\|/i,
  grade: /\d\.\d|\d+\s*점|[ABC][+0]|\d\s*급|\d+-\d+/,
  count: /\d+\s*개?\s*(회|번|학기|년)/,
  apply: /신청|접수|제출/,
};
/** 꼴이 맞지 않으면 답으로 보지 않는 물음 */
const STRICT = new Set<AskWant>(['credit', 'money', 'point', 'grade', 'when', 'apply', 'unit']);

function shapeOf(q: AskQuery): RegExp | null {
  if (!q.want) return null;
  if (q.want === 'unit') return new RegExp(`\\d\\s*${q.flat.match(UNIT)![1].replace(/프로|퍼센트/, '%').replace('살', '세').replace(/^시$/, '(시|:\\d\\d)')}`);
  return WANT[q.want];
}

export function readQuestion(ix: QaIndex, question: string): AskQuery {
  const flat = squash(question);
  let words = WORDS.filter((x) => x.q.test(flat));
  const over = new Set(words.flatMap((x) => x.over ?? []));
  words = words.filter((x) => !over.has(x.id));
  const rest: string[] = [];
  for (const raw of question.toLowerCase().split(/[\s,?!.()·/]+/)) {
    // 앞에 붙은 숫자와 단위만 떼고 나머지는 본다. 통째로 건너뛰면 숫자를 앞에 붙인 말이 찾기를 몰래 지나간다
    const t0 = normalize(raw).replace(/^\d+(학번|학년|학기|학점|점|번|개|월|일|년)?/, '');
    if (t0.length < 2) continue;
    // 표에 있는 말은 이미 셌다. 그 말을 뺀 앞뒤 조각만 본다
    let t = '';
    const pieces = WORDS.reduce((a, x) => a.replace(x.q, ' '), t0).split(' ');
    for (const [n, piece] of pieces.entries()) {
      t = piece;
      const front = n < pieces.length - 1;
      // 표에 있는 말 뒤에 붙은 말끝("휴학은데" → "은데")은 뜻이 없다. 앞에 붙은 말("국가장학금" → "국가")은 조사가 아니라 이름이다
      if (n > 0 && ENDING.test(t)) continue;
      // 흔한 말과 말끝을 번갈아 뗀다. 남는 것이 두 글자보다 짧으면 뜻이 없는 말이다
      for (let i = 0; i < 6; i++) {
        const f = FILLER.find((x) => t.startsWith(x));
        const next = f ? t.slice(f.length) : front ? t : t.replace(TAIL, '');
        if (next === t || VERBISH.test(t)) break;
        t = next;
      }
      if (t.length < 2 || VERBISH.test(t) || rest.includes(t)) continue;
      rest.push(t);
    }
  }
  const y = flat.match(/(?:20)?(\d{2})학번/);
  return { flat, words, rest, want: wantOf(flat), year: y ? 2000 + Number(y[1]) : null };
}

/** 원문의 줄. PDF는 한 문장이 여러 줄로 갈라져 있어 이어 붙인다 */
export const linesOf = (p: QaParagraph): string[] => textLines(p.text, p.page !== null);
export function textLines(body: string, pdf: boolean): string[] {
  const out: string[] = [];
  for (const raw of body.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    const prev = out[out.length - 1];
    const starts = /^([‣※▪•○●◦■□◆▶\-–*|①-⑳]|\(?\d{1,2}[.)]|[가-하][.)]\s|유형\s?\d|\[)/.test(l);
    const ended = !prev || /([.다음함능가요임됨]|불가|제외|이수)$|\|$/.test(prev);
    if (pdf && prev && !starts && !ended && prev.length > 24) out[out.length - 1] = `${prev}\n${l}`;
    else out.push(l);
  }
  return out;
}

/** 문단이 말하는 학번 범위. 없으면 null */
export function yearsOf(text: string): [number, number][] {
  const out: [number, number][] = [];
  const full = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));
  // "2017학년도 이후에 입학하여"도 학번을 말한다
  for (const m of text.matchAll(/(20\d{2})학년도\s*이후에?\s*입학/g)) out.push([Number(m[1]), 9999]);
  for (const m of text.matchAll(/(\d{4}|\d{2})\s*(?:[~\-–]\s*(\d{4}|\d{2}))?\s*학번\s*(이후|이전|부터|까지)?/g)) {
    const a = full(m[1]);
    const b = m[2] ? full(m[2]) : a;
    if (a < 1990 || a > 2040) continue;
    if (m[3] === '이후' || m[3] === '부터') out.push([a, 9999]);
    else if (m[3] === '이전' || m[3] === '까지') out.push([0, b]);
    else out.push([a, b]);
  }
  return out;
}
const covers = (ranges: [number, number][], year: number) => ranges.some(([a, b]) => year >= a && year <= b);

export interface AskHit {
  index: number;
  paragraph: QaParagraph;
  /** 답으로 고른 원문 줄(글자 그대로) */
  line: string;
  score: number;
  /** 이 문단이 내 학번 것인가. 학번을 말하지 않으면 null */
  year: 'mine' | 'other' | null;
}

export interface AskFound {
  query: AskQuery;
  found: boolean;
  hits: AskHit[];
  /** 두 가지를 물었는데 찾지 못한 쪽 */
  left?: string;
}

interface Prepared {
  path: string;
  body: string;
  lines: { text: string; flat: string }[];
  years: [number, number][];
}
const prepared = new WeakMap<QaIndex, Prepared[]>();
/** 기호 가운데 뜻이 있는 +는 남긴다(A+) */
const flatOf = (s: string) => s.toLowerCase().replace(/[^가-힣a-z0-9+]/g, '');
/** 원문 표를 옮길 때 제목과 본문이 한 칸 밀린 문단(자퇴 환불표의 금액 ↔ 기간). 그대로 보이면 틀린 답이라 줄을 쓰지 않는다. 앞 문단의 "안내표" 줄과 원문 보기로 안내한다 */
const SHIFTED = (p: QaParagraph) => p.path[0] === '자퇴' && /해당액$|^반환금액$/.test(p.path.at(-1) ?? '');
function prepare(ix: QaIndex): Prepared[] {
  let v = prepared.get(ix);
  if (!v) {
    v = ix.raw.paragraphs.map((p) => {
      const path = p.path.filter((x) => !/^\d+쪽$/.test(x)).join(' ');
      return { path: flatOf(path), body: flatOf(p.text), lines: (SHIFTED(p) ? [] : linesOf(p)).map((text) => ({ text, flat: flatOf(text) })), years: yearsOf(p.path.join(' ')) };
    });
    prepared.set(ix, v);
  }
  return v;
}

const weightCache = new WeakMap<QaIndex, Map<string, number>>();
function weightOf(ix: QaIndex, key: string, test: (t: string) => boolean): number {
  let m = weightCache.get(ix);
  if (!m) weightCache.set(ix, (m = new Map()));
  let v = m.get(key);
  if (v === undefined) {
    const n = prepare(ix).filter((x) => test(x.path + x.body)).length;
    v = Math.log(1 + ix.raw.paragraphs.length / (1 + n));
    m.set(key, v);
  }
  return v;
}

/** 질문과 맞는 원문. year는 학생의 학번(입학 연도). 질문에 학번을 적었으면 그것이 먼저다 */
export function findAnswer(ix: QaIndex, question: string, year: number | null = null, limit = 3): AskFound {
  const all = findOne(ix, question, year, limit);
  if (all.found) return all;
  // 두 가지를 한 번에 물었으면 앞의 것부터 찾는다. 못 찾은 쪽은 left로 알려 준다
  const parts = question.split(/(?<=[지고])(?:랑|하고)\s|\s?그리고\s/).filter((x) => x.trim().length > 3);
  if (parts.length < 2) return all;
  for (const [i, part] of parts.entries()) {
    const one = findOne(ix, part, year, limit);
    if (one.found) return { ...one, left: parts.filter((_, k) => k !== i).join(' ').trim() };
  }
  return all;
}

function findOne(ix: QaIndex, question: string, year: number | null, limit: number): AskFound {
  const query = readQuestion(ix, question);
  const need = query.words.filter((x) => x.need);
  const hints = query.words.filter((x) => !x.need);
  // 규정 낱말이 하나도 없고 남은 말도 짧으면("반에서") 무엇을 묻는지 모르는 것이다
  if (need.length === 0 && !query.rest.some((r) => r.length >= 3)) return { query, found: false, hits: [] };
  const y = query.year ?? year;
  const terms: Term[] = [
    ...need.map((x) => ({ need: true, w: weightOf(ix, x.id, (t) => x.p.test(t)), has: (t: string) => x.p.test(t) })),
    ...query.rest.map((r) => ({ need: true, w: weightOf(ix, `=${r}`, (t) => t.includes(r)), has: (t: string) => t.includes(r) })),
    ...hints.map((x) => ({ need: false, w: x.pull ?? 1, has: (t: string) => x.p.test(t) })),
  ];
  return search(ix, query, terms, y, limit);
}

/**
 * 답은 못 찾았을 때 함께 보일 "가까운 원문": 규정 낱말(표에 있는 말)이 하나라도 맞는 문단. 답이라고 하지 않는다.
 * 표에 있는 말이 하나도 없는 질문이면 빈 목록(아무 문단이나 대지 않는다)
 */
export function findNear(ix: QaIndex, question: string, year: number | null = null, limit = 3): AskHit[] {
  const query = readQuestion(ix, question);
  const need = query.words.filter((x) => x.need);
  if (need.length === 0) return [];
  const terms: Term[] = [
    ...query.words.map((x) => ({ need: false, w: x.need ? weightOf(ix, x.id, (t) => x.p.test(t)) * 1.5 : (x.pull ?? 1), has: (t: string) => x.p.test(t) })),
    ...query.rest.map((r) => ({ need: false, w: weightOf(ix, `=${r}`, (t) => t.includes(r)), has: (t: string) => t.includes(r) })),
  ];
  // 가장 드문 규정 낱말은 꼭 있어야 한다
  const key = need.map((x) => ({ x, w: weightOf(ix, x.id, (t) => x.p.test(t)) })).sort((a, b) => b.w - a.w || a.x.id.localeCompare(b.x.id))[0].x;
  terms.push({ need: true, w: 0.01, has: (t) => key.p.test(t) });
  return search(ix, { ...query, want: STRICT.has(query.want) ? null : query.want }, terms, query.year ?? year, limit).hits;
}

interface Term {
  need: boolean;
  w: number;
  has: (t: string) => boolean;
}

function search(ix: QaIndex, query: AskQuery, terms: Term[], y: number | null, limit: number): AskFound {
  const shape = shapeOf(query);
  const odd = SPECIAL.filter((x) => !x.q.test(query.flat));
  const hits: AskHit[] = [];
  prepare(ix).forEach((d, i) => {
    let base = 0;
    for (const t of terms) {
      const inPath = t.has(d.path);
      const inBody = t.has(d.body);
      if (t.need && !inPath && !inBody) return;
      base += (inPath ? 1.2 : 0) * t.w + (inBody ? 0.5 : 0) * t.w;
    }
    let best: { text: string; score: number } | null = null;
    d.lines.forEach((l, k) => {
      const fits = shape ? shape.test(l.text) : true;
      if (!fits && STRICT.has(query.want)) return;
      // 바로 앞줄은 이 줄의 제목일 때가 많다
      const before = k > 0 ? d.lines[k - 1].flat : '';
      // 숫자 · 날짜를 묻는 말이면, 질문의 말이 그 줄이나 바로 앞줄 · 제목에 있어야 그 숫자가 답이다
      if (STRICT.has(query.want) && terms.some((t) => t.need && !t.has(l.flat) && !t.has(before) && !t.has(d.path))) return;
      // 꼴이 없는 물음도, 질문의 말이 이 줄 둘레(앞뒤 두 줄 · 제목)에 모두 있어야 답이다. 문단 끝과 끝에 흩어져 있으면 다른 이야기다
      if (terms.some((t) => t.need && !t.has(d.path) && !d.lines.slice(Math.max(0, k - 2), k + 3).some((x) => t.has(x.flat)))) return;
      let s = query.want && fits ? 2.5 : 0;
      for (const t of terms) s += t.has(l.flat) ? t.w * (t.need ? 2 : 1) : t.need && (t.has(before) || t.has(d.path)) ? t.w * 0.6 : 0;
      const ly = yearsOf(l.text);
      if (y && ly.length) s += covers(ly, y) ? 2 : -4;
      const plain = flatOf(l.text.replace(/\([^)]*(제외|포함)\)/g, ''));
      const aside = odd.filter((x) => x.p.test(plain)).length;
      // 숫자를 묻는데 다른 경우(편입생 · 교환학생 …)의 숫자면 답이 아니다
      if (STRICT.has(query.want) && odd.some((x) => x.p.test(d.path))) return;
      s -= aside * 3.2;
      // 숫자만 늘어선 표 조각은 무슨 숫자인지 알 수 없다
      if (l.flat.replace(/[\d+]|학점|포인트|point|pt/g, '').length < 4) s -= 4;
      // 바뀌기 전 규정을 견주어 적은 줄은 지금의 답이 아니다
      if (/기존에는|종전에는/.test(l.flat)) s -= 4;
      // 연락처 줄은 답이 아니다
      if (/전화번호|이메일|연락처/.test(l.flat)) s -= 6;
      // 제목을 되풀이한 줄은 답이 아니다
      if (d.path.includes(l.flat) || /^(\d+\.|[가-하]\.)/.test(l.text) && l.flat.length < 20) s -= 4;
      s -= Math.min(2, l.text.length / 250) + (l.flat.length < 8 ? 2 : 0);
      if (!best || s > best.score + 1e-9) best = { text: l.text, score: s };
    });
    if (!best) return;
    const b: { text: string; score: number } = best;
    const ranges = [...d.years, ...yearsOf(b.text)];
    const mine = y && ranges.length ? (covers(d.years.length ? d.years : ranges, y) ? 'mine' : 'other') : null;
    const src = ix.raw.sources[ix.raw.paragraphs[i].s];
    // 같은 답이면 학교 홈페이지 글을 앞에(PDF는 글자가 깨진 곳이 있다)
    const prefer = src.kind === 'web' ? 0.8 : 0;
    for (const x of odd) if (x.p.test(d.path)) base -= 6;
    const score = base + b.score + prefer + (mine === 'mine' ? 1.5 : mine === 'other' ? -5 : 0) - Math.min(1.5, d.body.length / 1500);
    hits.push({ index: i, paragraph: ix.raw.paragraphs[i], line: b.text, score: Math.round(score * 1000) / 1000, year: mine });
  });
  hits.sort((a, b) => b.score - a.score || a.index - b.index);
  const seen = new Set<string>();
  const top = hits.filter((h) => {
    const k = normalize(h.line).slice(0, 60);
    return seen.has(k) ? false : (seen.add(k), true);
  });
  return { query, found: top.length > 0, hits: top.slice(0, limit) };
}
