// 진로 이름과 과목 · 비교과 이름을 잇는 낱말(src/data/career/topic-words.json). 트랙 조합(lib/pairs)과 책자 진로 목표(./bookGoal)가 같이 쓴다.
// 직업과 과목을 뜻으로 잇지 않는다. 같은 낱말이 글자 그대로 있는지만 본다.
import topicJson from '../../data/career/topic-words.json';

export interface Topic {
  word: string;
  forms: string[];
}
interface TopicRow {
  word: string;
  forms?: string[];
  /** 이 낱말의 글자가 들어 있어도 다른 뜻인 말(D-058) */
  except?: string[];
  /** 뜻이 넓은 낱말(정보 · 경영 · 글로벌 …) */
  broad?: boolean;
}
const ROWS = (topicJson as { words: TopicRow[] }).words;
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const TOPICS: readonly Topic[] = ROWS.map((t) => ({ word: t.word, forms: [t.word, ...(t.forms ?? [])].map(squash) }));
const EXCEPT = new Map(ROWS.flatMap((t) => (t.except ? [t.word, ...(t.forms ?? [])].map((f) => [squash(f), t.except!.map((x) => x.toLowerCase())] as const) : [])));
const BROAD = new Set(ROWS.flatMap((t) => (t.broad ? [t.word, ...(t.forms ?? [])].map(squash) : [])));

/** 낱말 하나의 무게: 좁은 낱말(데이터베이스 · 보안) 3, 넓은 낱말(경영 · 정보) 1. 진로에 가까운 순서를 정할 때 쓴다 */
export const topicWeight = (form: string): number => (BROAD.has(squash(form)) ? 1 : 3);
/** 다른 뜻으로 쓰인 자리를 지운 글(소문자). "데이터통신"에서 데이터를 찾지 않는다 */
export const withoutLookalikes = (text: string, form: string): string => (EXCEPT.get(squash(form)) ?? []).reduce((t, x) => t.replaceAll(x, ' ').replaceAll(squash(x), ' '), text);

/** 영문 낱말(AI · UI · VR)은 다른 영문자에 붙어 있으면 그 낱말이 아니다(예: "build"의 "ui"). text는 소문자 */
export function hasWord(text: string, form: string): boolean {
  const t = withoutLookalikes(text, form);
  if (!/^[a-z0-9]+$/.test(form)) return t.includes(form);
  return new RegExp(`(^|[^a-z])${form}([^a-z]|$)`).test(t);
}
/** 띄어쓰기는 지우지 않는다("보안 전문가"를 붙이면 없는 낱말 "안전"이 생긴다) */
export const topicsIn = (text: string): Topic[] => TOPICS.filter((t) => t.forms.some((f) => hasWord(text.toLowerCase(), f)));
