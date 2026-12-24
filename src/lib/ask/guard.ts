// 물어보기의 문지기: 밖으로 보내기 전에 개인정보 모양을 가리고, AI가 줄인 글을 원문과 글자로 맞춰 본다.
// AI 답은 이 검사를 모두 지나야 화면에 나간다. 하나라도 어긋나면 버리고 학교 원문을 그대로 보인다.

import { textLines } from './find';

export const MAX_QUESTION = 300;
export const MAX_ANSWER = 320;

const HIDE = '(가림)';
/** 번호 사이에 올 수 있는 것: 띄어쓰기 · 여러 줄표 · 점 · 빗금 · 괄호 */
const SEP = '[\\s.\\-–—‐‑−/()]{0,3}';
const PHONE = new RegExp(`(?<!\\d)\\(?(?:\\+?82${SEP}0?|0)(?:1[016789]|2|[3-6]\\d|70)${SEP}\\d{3,4}${SEP}\\d{4}(?!\\d)`, 'g');
const DATE = /^20\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/;

/** 학번 · 전화 · 이메일 · 주민번호 · 카드 · 계좌 모양을 가린다. 날짜(20260302) · 금액(3500000원) · 학번 묶음(2016-2017-2018학번)은 둔다 */
export function maskPersonal(text: string): string {
  return text
    .replace(/[０-９＠－＋]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[^\s@]+@[^\s@]+\.[^\s@,)]+/g, HIDE)
    .replace(/[A-Za-z0-9._%+-]+\s*[([]?\s*(?:at|골뱅이)\s*[)\]]?\s*[A-Za-z0-9-]+(?:\.[A-Za-z]{2,})+/gi, HIDE)
    .replace(/(?<!\d)\d{6}\s*[-–—−]\s*[1-8]\d{6}(?!\d)/g, HIDE)
    .replace(PHONE, HIDE)
    .replace(/(?<!\d)\d{2,6}(?:[-–—−]\d{2,8}){2,3}(?!\d)/g, (m) => {
      const parts = m.split(/\D/);
      const years = parts.every((x) => /^(19|20)?\d{2}$/.test(x));
      return years || parts.at(-1)!.length < 4 ? m : HIDE;
    })
    .replace(/(?<!\d)\d{4}(?:\s\d{4}){3}(?!\d)/g, HIDE)
    .replace(/(?<!\d)\d{2}[-–—−]\d{5}(?!\d)/g, HIDE)
    .replace(/(?<!\d)\d{7,}(?!\d)(\s*원)?/g, (m, won) => (won || DATE.test(m) ? m : HIDE));
}

export interface AiAnswer {
  lines: string[];
  /** 근거 문단 번호(보낸 문단의 순서, 1부터) */
  cites: number[];
}

export type RejectReason = 'shape' | 'empty' | 'long' | 'cite' | 'number' | 'latin' | 'course' | 'word' | 'scope' | 'polarity';

const squash = (s: string) => s.replace(/\s/g, '').toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 숫자 · 날짜와 뒤에 붙은 단위 */
const NUMBER = /(\d+(?:[.,:/~\-]\d+)*)\s*(학점|학기|학년|학번|포인트|퍼센트|만원|과목|점|월|일|년|회|번|주|개|원|명|%|급|시|분|차)?/g;
/** 한글로 적은 수(열두 학점, 세 번, 십이 학점) */
const KOREAN_NUMBER = /(?:(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두|열다섯|스무|스물|서른)|(?<![가-힣])[일이삼사오육칠팔구십백천]+)\s?(?:번|학점|학기|개|과목|년|회|주|달|영역|명|점|원)/g;

// 숫자의 뜻을 정하는 말. 숫자가 같아도 이 말이 다르면 다른 규정이다
const LIMITS: readonly RegExp[] = [/이하|이내|까지|최대/, /이상|부터|최소/, /미만/, /초과/];
const PER = /학기\s*(당|마다|별|에)|매\s*학기/;
const TOTAL = /재학\s*(기간)?\s*(중|동안)|통산|전체|총|모두\s*합/;
const CANNOT = /불가|수\s?없|안\s?(?:돼|되|됩)|못\s?|금지|불인정|제외/g;
const OTHER_NOT = /없|않|아니|무관/;

/** 답에만 있어도 되는 말(말끝 · 이음말). 뜻을 더하는 말은 넣지 않는다 */
const PLAIN = /^(그리고|또는|또|단|다만|하지만|그래서|이때|경우|때는?|것은?|수는?|수도|있어요|있습니다|있고|없어요|없습니다|없고|돼요|됩니다|되고|안|못해요|해요|합니다|하고|해야|하면|이에요|예요|입니다|이고|까지\S*|이상\S*|이하\S*|이내\S*|미만\S*|초과\S*|부터\S*|최대|최소|가능\S*|들을|들어야|들어요|받을|받아요|받아야|내야|내면|않아요|않습니다|아니에요)$/;

const limitsOf = (s: string, from: number, to: number) => {
  const near = `${s.slice(Math.max(0, from - 5), from).split(/[\d,·]/).pop()!} ${s.slice(to, to + 5).split(/[\d,·]/)[0]}`;
  return LIMITS.map((r) => r.test(near)).join();
};
const scopeOf = (before: string) => `${PER.test(before)},${TOTAL.test(before)}`;
interface Fact {
  key: string;
  limits: string;
  scope: string;
}
/** 글 속의 숫자마다: 값과 단위 · 이상/이하 · 학기당/재학 중 */
function factsOf(s: string): Fact[] {
  let last = 0;
  return [...s.matchAll(NUMBER)].map((m) => {
    const from = m.index;
    const to = from + m[0].trimEnd().length;
    const fact = { key: `${m[1]}${m[2] ?? ''}`, limits: limitsOf(s, from, to), scope: scopeOf(s.slice(last, from)) };
    last = to;
    return fact;
  });
}
const notsOf = (s: string) => `${s.search(CANNOT) >= 0},${OTHER_NOT.test(s.replace(CANNOT, ' '))}`;

/** 답의 한 문장이 원문의 한 줄과 같은 말인가. 아니면 까닭 */
function mismatch(sentence: string, unit: string, head: string, courses: readonly string[]): RejectReason | null {
  const facts = factsOf(unit);
  const mine = factsOf(sentence);
  if (/[\p{No}\p{Nl}]/u.test(sentence) || mine.some((f) => !facts.some((x) => x.key === f.key))) return 'number';
  const flat = squash(unit);
  for (const m of sentence.matchAll(KOREAN_NUMBER)) if (!flat.includes(squash(m[0]))) return 'number';
  const all = squash(`${head} ${unit}`);
  for (const m of sentence.matchAll(/[A-Za-z][A-Za-z.\-/:+]*/g)) if (!all.includes(squash(m[0]))) return 'latin';
  const said = squash(sentence);
  if (courses.some((n) => said.includes(n) && !all.includes(n))) return 'course';
  // 낱말: 앞 두 글자가 원문 줄이나 그 제목에 있어야 한다("무제한"처럼 원문에 없는 말은 버린다)
  for (const w of sentence.replace(/\d[\d.,:/~\-]*\s*(학점|학기|학년|학번|포인트|퍼센트|만원|과목|점|월|일|년|회|번|주|개|원|명|%|급|시|분|차)?/g, ' ').match(/[가-힣]{2,}/g) ?? [])
    if (!PLAIN.test(w) && !/^(이|까지|이상|이하|이내|미만|초과|부터)(에요|예요|고|며|만)?$/.test(w) && !all.includes(w.slice(0, 2))) return 'word';
  if (mine.some((f) => !facts.some((x) => x.key === f.key && x.limits === f.limits && x.scope === f.scope))) return 'scope';
  return notsOf(sentence) === notsOf(unit) ? null : 'polarity';
}

const sentencesOf = (l: string) => l.split(/(?<=[가-힣)])[.!]\s*/).map((x) => x.trim()).filter(Boolean);

const ORDER: readonly RejectReason[] = ['number', 'latin', 'course', 'word', 'scope', 'polarity'];

/**
 * AI가 돌려준 글(JSON이어야 한다)을 원문 문단과 맞춰 본다. 문장마다 근거 문단의 **한 줄**과 짝을 지어 숫자 · 단위 · 이상/이하 · 학기당/재학 중 · 안 된다는 말 · 낱말이 모두 맞아야 한다.
 * 문단 어딘가에 있기만 하면 되는 검사는 "한 학기 12학점"처럼 두 규정을 섞은 답을 통과시킨다. 그래서 맞는 답도 여러 줄을 합쳤으면 버려진다(그때는 원문을 보이니 틀리지 않는다).
 */
export function checkAnswer(raw: string, passages: readonly string[], courseNames: Iterable<string>): { ok: true; answer: AiAnswer } | { ok: false; reason: RejectReason } {
  const no = (reason: RejectReason) => ({ ok: false as const, reason });
  if (!raw.trim()) return no('shape');
  let data: unknown;
  try {
    data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return no('shape');
  }
  const { lines, cites } = (data ?? {}) as { lines?: unknown; cites?: unknown };
  if (!Array.isArray(lines) || !Array.isArray(cites) || !lines.every((l) => typeof l === 'string')) return no('shape');
  const text = (lines as string[]).map((l) => l.trim()).filter(Boolean);
  if (text.length === 0) return no('empty');
  if (text.length > 3 || text.join('').length > MAX_ANSWER) return no('long');
  // 출처가 없으면 답도 없다. 보내지 않은 문단 번호도 받지 않는다
  if (cites.length === 0 || !cites.every((c) => Number.isInteger(c) && c >= 1 && c <= passages.length)) return no('cite');
  const used = [...new Set(cites as number[])].sort((a, b) => a - b);
  const units = used.flatMap((c) => {
    const [head, ...body] = passages[c - 1].split('\n');
    const all = body.length ? body.join('\n') : head;
    // PDF 문단은 한 문장이 여러 줄로 갈라져 있어 이은 줄도 함께 본다
    return [...new Set([...textLines(all, false), ...textLines(all, true)])].flatMap((line) => {
      // "안 된다"는 말이 든 괄호(단서)를 뺀 줄과 줄 안의 문장도 짝으로 본다. 단서는 함께 보이는 원문에 있다
      const bare = line.replace(/\([^()]*\)/g, (m) => (notsOf(m) === 'false,false' ? m : ' '));
      return [...new Set([line, bare, ...sentencesOf(line), ...sentencesOf(bare)])].map((unit) => ({ head: body.length ? head : '', unit }));
    });
  });
  const courses = [...courseNames].map(squash).filter((n) => n.length >= 4);
  for (const sentence of text.flatMap(sentencesOf)) {
    let worst: RejectReason | null = 'number';
    for (const { unit, head } of units) {
      const why = mismatch(sentence, unit, head, courses);
      if (!why) {
        worst = null;
        break;
      }
      if (ORDER.indexOf(why) > ORDER.indexOf(worst!)) worst = why;
    }
    if (worst) return no(worst);
  }
  return { ok: true, answer: { lines: text, cites: used } };
}
