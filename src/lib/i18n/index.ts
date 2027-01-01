// 화면 글자 번역(D-091). 낱말표(src/content/lang/*.json)에 있는 문구만 바꾼다. 네트워크도 AI도 쓰지 않는다.
// 열쇠는 한국어 문구에서 숫자를 #로 바꾼 것이고, 값의 {1}·{2}에 원래 숫자를 순서대로 넣는다. 그래서 숫자는 계산 결과 그대로다.
// 과목·트랙 이름이 끼는 문장은 열쇠의 이름 자리에 @를, 값에는 {a}·{b}를 적는다. 바로 뒤의 조사는 하나만 적어도 받침에 따라 바뀐 꼴까지 맞춘다(@로 → 으로·로).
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

/** 영어: 1 credits → 1 credit */
const ONE = /(?<![\d.,/-])1 ((?:more |goal |remaining |required )?)(credit|course|day|semester|area|point|activitie|item|section|hour|slot|issue|difference|event|time)s\b/g;
const singular = (s: string) => s.replace(ONE, (_, kind: string, w: string) => `1 ${kind}${w === 'activitie' ? 'activity' : w}`);

const fill = (value: string, numbers: readonly string[], names: readonly string[] = []) =>
  singular(
    value.replace(/\{(?:(\d+)(m?)|([a-e]))\}/g, (_, i: string | undefined, month: string, name: string | undefined) => {
      if (name) return names[name.charCodeAt(0) - 97] ?? '';
      const n = numbers[Number(i) - 1] ?? '';
      return month ? (MONTHS[Number(n) - 1] ?? n) : n;
    }),
  );

const JOSA: Record<string, string> = { 은: '(?:은|는)', 이: '(?:이|가)', 을: '(?:을|를)', 로: '(?:으로|로)', 과: '(?:과|와)' };
interface Pattern {
  re: RegExp;
  /** 자리 차례: 숫자(#), 이름(@), 따옴표 안의 이름("@, 한국어 그대로) */
  slots: string[];
  /** 가장 긴 고정 글. 이것이 없는 글은 정규식을 돌리지 않는다 */
  must: string;
  value: string;
}
const compiled = new WeakMap<Dict, Pattern[]>();

/** @가 있는 열쇠를 정규식으로. 고정 글이 긴 것부터 맞춘다 */
function patternsOf(dict: Dict): Pattern[] {
  const known = compiled.get(dict);
  if (known) return known;
  const fixed = (key: string) => key.replace(/[@#]/g, '').length;
  const made = Object.keys(dict)
    .filter((k) => k.includes('@'))
    .sort((a, b) => fixed(b) - fixed(a))
    .map((key): Pattern => {
      const source = key
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/@(?:([은이을로과])(?= ))?/g, (_, josa?: string) => `((?:(?! · ).)+?)${josa ? JOSA[josa] : ''}`)
        .replace(/#/g, '(\\d+(?:[.,]\\d+)*)');
      return {
        re: new RegExp(`^${source}$`),
        slots: key.match(/"?@|#/g) ?? [],
        must: key.split(/@[은이을로과]?|#/).reduce((a, b) => (b.length > a.length ? b : a), ''),
        value: dict[key],
      };
    });
  compiled.set(dict, made);
  return made;
}

function byPattern(text: string, dict: Dict): string | null {
  const flat = text.replace(/\s+/g, ' ');
  for (const p of patternsOf(dict)) {
    if (!flat.includes(p.must)) continue;
    const m = p.re.exec(flat);
    if (!m) continue;
    const numbers: string[] = [];
    const names: string[] = [];
    p.slots.forEach((slot, i) => (slot === '#' ? numbers.push(m[i + 1]) : names.push(slot === '@' ? inner(m[i + 1], dict) : m[i + 1])));
    return fill(p.value, numbers, names);
  }
  return null;
}

/** 이름 자리에 든 글: 아는 말이면 바꾼다. "인문·사회·예체"처럼 이은 말은 모두 알 때만 바꾼다 */
function inner(text: string, dict: Dict): string {
  const whole = HANGUL.test(text) ? lookup(text, dict) : text;
  if (whole !== null) return whole.trim();
  const parts = text.split(/·|, /).map((p) => exact(p, dict));
  return parts.length > 1 && parts.every((p) => p !== null) ? parts.map((p) => p!.trim()).join(', ') : text;
}

function exact(text: string, dict: Dict): string | null {
  const key = keyOf(text);
  return Object.hasOwn(dict, key) ? fill(dict[key], text.match(NUMBER) ?? []) : null;
}

const lookup = (text: string, dict: Dict): string | null => exact(text, dict) ?? byPattern(text, dict);

/** 번역한 글. 바꿀 것이 없으면 받은 글 그대로(앞뒤 빈칸도 지킨다) */
export function translate(text: string, dict: Dict): string {
  if (!HANGUL.test(text)) return text;
  // 앞뒤의 구분점은 두고 안쪽 글만 찾는다("· 지금 여기")
  const body = text.trim().replace(/^· /, '').replace(/ ·$/, '');
  // "A · B"처럼 이은 글은 통째로 없으면 조각마다 찾는다
  const out = lookup(body, dict) ?? (body.includes(SEP) ? body.split(SEP).map((p) => (HANGUL.test(p) ? (lookup(p, dict) ?? p) : p)).join(SEP) : body);
  if (out === body) return text;
  const at = text.indexOf(body);
  return text.slice(0, at) + out + text.slice(at + body.length);
}
