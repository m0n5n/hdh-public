// 화면 글자 번역(D-091). 낱말표(src/content/lang/*.json)에 있는 문구만 바꾼다. 네트워크도 AI도 쓰지 않는다.
// 열쇠는 한국어 문구에서 숫자를 #로 바꾼 것이고, 값의 {1}·{2}에 원래 숫자를 순서대로 넣는다. 그래서 숫자는 계산 결과 그대로다.
// 표에 없는 글(과목·트랙·프로그램 이름, 학교 원문)은 한국어 그대로 둔다.

export const LANGS = ['ko', 'en', 'vi'] as const;
export type Lang = (typeof LANGS)[number];
export type Dict = Readonly<Record<string, string>>;

const NUMBER = /\d+(?:[.,]\d+)*/g;
const HANGUL = /[가-힣]/;
const SEP = ' · ';
/** {2m}: 둘째 숫자를 영어 달 이름으로(2028-2는 2학기로 읽힐 수 있다) */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);
export const hasKorean = (s: string) => HANGUL.test(s);
export const keyOf = (s: string) => s.trim().replace(/\s+/g, ' ').replace(NUMBER, '#');

function lookup(text: string, dict: Dict): string | null {
  const key = keyOf(text);
  if (!Object.hasOwn(dict, key)) return null;
  const numbers = text.match(NUMBER) ?? [];
  return dict[key].replace(/\{(\d+)(m?)\}/g, (_, i: string, month: string) => {
    const n = numbers[Number(i) - 1] ?? '';
    return month ? (MONTHS[Number(n) - 1] ?? n) : n;
  });
}

/** 번역한 글. 바꿀 것이 없으면 받은 글 그대로(앞뒤 빈칸도 지킨다) */
export function translate(text: string, dict: Dict): string {
  if (!HANGUL.test(text)) return text;
  const body = text.trim();
  // "A · B"처럼 이은 글은 통째로 없으면 조각마다 찾는다
  const out = lookup(body, dict) ?? (body.includes(SEP) ? body.split(SEP).map((p) => (HANGUL.test(p) ? (lookup(p, dict) ?? p) : p)).join(SEP) : body);
  if (out === body) return text;
  const at = text.indexOf(body);
  return text.slice(0, at) + out + text.slice(at + body.length);
}
