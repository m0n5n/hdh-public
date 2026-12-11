// 용어 사전(M-4, /glossary) 화면 값: src/data/glossary/terms.json(학교 원문 문장을 짧게 옮긴 뜻 + 원문 링크)을 읽고 찾기·묶기.
// 뜻을 지어내지 않는다. 원문 문장(quote)은 검색 색인 문단에 그대로 있어야 한다(tests/glossary.test.ts).
import { ko } from '../../content/ko';
import raw from '../../data/glossary/terms.json';

export type GlossaryGroup = keyof typeof ko.glossary.groups;

export interface GlossaryTerm {
  id: string;
  term: string;
  aliases: string[];
  group: GlossaryGroup;
  short: string;
  quote: string;
  url: string;
  unverified?: boolean;
}

export const GLOSSARY: readonly GlossaryTerm[] = raw.terms as GlossaryTerm[];
export const GROUP_ORDER: readonly GlossaryGroup[] = ['category', 'program', 'registration', 'sources', 'extracurricular'];

/** 용어 화면 주소의 조각(#t-…). 체험 바로가기(#kim 등)와 겹치지 않게 앞에 t-를 붙인다 */
export const termAnchor = (id: string): string => `t-${id}`;
export const termHref = (id: string): string => `/glossary#${termAnchor(id)}`;

export function termById(id: string): GlossaryTerm | null {
  return GLOSSARY.find((t) => t.id === id) ?? null;
}

const flat = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** 용어·같은 말·뜻에 찾는 말이 들어 있는 용어(이름이 맞는 것이 먼저) */
export function filterTerms(q: string, terms: readonly GlossaryTerm[] = GLOSSARY): GlossaryTerm[] {
  const key = flat(q);
  if (!key) return [...terms];
  const nameHit = (t: GlossaryTerm) => [t.term, ...t.aliases].some((n) => flat(n).includes(key));
  return terms.filter((t) => nameHit(t) || flat(t.short).includes(key)).sort((a, b) => Number(nameHit(b)) - Number(nameHit(a)));
}

export interface GlossaryView {
  groups: { id: GlossaryGroup; title: string; terms: GlossaryTerm[] }[];
  basis: string;
}

export function buildGlossaryView(q: string): GlossaryView {
  const hits = filterTerms(q);
  return {
    groups: GROUP_ORDER.map((g) => ({ id: g, title: ko.glossary.groups[g], terms: hits.filter((t) => t.group === g) })).filter((g) => g.terms.length > 0),
    basis: ko.glossary.basis(GLOSSARY.length, GLOSSARY.filter((t) => t.unverified).length),
  };
}
