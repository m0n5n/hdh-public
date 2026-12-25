// 진로 이름과 과목 · 비교과 이름을 잇는 낱말(src/data/career/topic-words.json). 트랙 조합(lib/pairs)과 책자 진로 목표(./bookGoal)가 같이 쓴다.
// 직업과 과목을 뜻으로 잇지 않는다. 같은 낱말이 글자 그대로 있는지만 본다.
import topicJson from '../../data/career/topic-words.json';

export interface Topic {
  word: string;
  forms: string[];
}
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const TOPICS: readonly Topic[] = (topicJson as { words: { word: string; forms?: string[] }[] }).words.map((t) => ({ word: t.word, forms: [t.word, ...(t.forms ?? [])].map(squash) }));

/** 영문 낱말(AI · UI · VR)은 다른 영문자에 붙어 있으면 그 낱말이 아니다(예: "build"의 "ui"). text는 소문자 */
export function hasWord(text: string, form: string): boolean {
  if (!/^[a-z0-9]+$/.test(form)) return text.includes(form);
  return new RegExp(`(^|[^a-z])${form}([^a-z]|$)`).test(text);
}
/** 띄어쓰기는 지우지 않는다("보안 전문가"를 붙이면 없는 낱말 "안전"이 생긴다) */
export const topicsIn = (text: string): Topic[] => TOPICS.filter((t) => t.forms.some((f) => hasWord(text.toLowerCase(), f)));
