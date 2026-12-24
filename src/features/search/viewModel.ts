// 통합 검색(M-4) 화면 값: 데이터(화면 목록·용어 사전·교과목 사전·비교과 연간 목록과 운영 기록·자격증) → 검색 문서,
// 검색 결과(lib/search) + 학교 규정 원문(lib/qa) → 종류별 묶음과 이름표. 색인 데이터는 검색창을 처음 열 때 ./data.ts가 불러온다.
import { ko } from '../../content/ko';
import guide from '../../data/guide/features.json';
import { searchQa, type QaIndex } from '../../lib/qa';
import { buildSearchIndex, searchDocs, type SearchDoc, type SearchGroup, type SearchIndex, type SearchKind } from '../../lib/search';
import type { GlossaryTerm } from '../glossary/viewModel';
import { termAnchor } from '../glossary/viewModel';

const s = ko.search;

/** 기능마다 찾는 말(옛 이름·평소 말, AC-2): 기능 목록 데이터(src/data/guide/features.json)의 find */
const FIND = Object.fromEntries(Object.entries(guide.features).map(([k, v]) => [k, (v as { find?: string[] }).find ?? []])) as Record<string, string[]>;

/**
 * 화면(기능) 문서. 결과 한 줄은 "화면 이름 · 한 줄 설명 · 위치(로드맵 > 더 보기)"(AC-2).
 * where는 화면 id → 위치(features/hub/wayfinding.ts whereOf). 없으면 예전처럼 묶음 이름을 앞에 적는다
 */
export function screenDocs(groups: readonly { title: string; items: readonly { key: string; id: string; name: string; desc: string }[] }[], where?: (id: string) => string | null): SearchDoc[] {
  const seen = new Set<string>();
  const out: SearchDoc[] = [];
  for (const g of groups)
    for (const i of g.items) {
      if (seen.has(i.key)) continue;
      seen.add(i.key);
      const at = where?.(i.id) ?? null;
      out.push({ kind: 'screen', id: `screen:${i.key}`, title: i.name, sub: where ? (at ? `${i.desc} · ${at}` : i.desc) : `${g.title} · ${i.desc}`, keywords: [i.desc, ...(FIND[i.key] ?? [])], to: { screen: i.id } });
    }
  return out;
}

export function glossaryDocs(terms: readonly GlossaryTerm[]): SearchDoc[] {
  return terms.map((t) => ({ kind: 'glossary', id: `term:${t.id}`, title: t.term, sub: t.short, keywords: t.aliases, to: { screen: 'glossary', hash: termAnchor(t.id) } }));
}

export interface RawCourse {
  code: string;
  name: string;
  credits: number;
  offered: number[];
  retired?: boolean;
}
export function courseDocs(courses: readonly RawCourse[]): SearchDoc[] {
  return courses.map((c) => ({
    kind: 'course',
    id: `course:${c.code}`,
    title: c.name,
    sub: `${s.course(c.code, c.credits, s.offered(c.offered))}${c.retired ? ` · ${s.retired}` : ''}`,
    keywords: [c.code],
    to: { screen: 'roadmap' },
  }));
}

export interface RawProgram {
  id: string;
  name: string;
  department?: string;
  points?: number | null;
  keywords?: string[];
  type?: string;
}
/** 비교과: 연간 목록과 운영 기록. 같은 이름은 한 번만(연간 목록이 먼저) */
export function programDocs(annual: readonly RawProgram[], operated: readonly RawProgram[]): SearchDoc[] {
  const seen = new Set<string>();
  const out: SearchDoc[] = [];
  for (const p of [...annual, ...operated]) {
    if (seen.has(p.name)) continue;
    seen.add(p.name);
    out.push({ kind: 'program', id: `program:${p.id}`, title: p.name, sub: s.program(p.department ?? '', p.points ?? null), keywords: [...(p.keywords ?? []), p.type ?? ''], to: { screen: 'activities' } });
  }
  return out;
}

export interface RawCert {
  id: string;
  name: string;
  issuer?: string;
}
export function certDocs(certs: readonly RawCert[]): SearchDoc[] {
  return certs.map((c) => ({ kind: 'cert', id: `cert:${c.id}`, title: c.name, sub: s.cert(c.issuer ?? ''), keywords: [], to: { screen: 'activities' } }));
}

/** 학교 규정 원문 문단 → 검색 결과 줄(고르면 "질문으로 찾기"에 같은 말로 연다) */
export function ruleDocs(qa: QaIndex, q: string, limit = 3): SearchDoc[] {
  const r = searchQa(qa, q, limit, 0.5);
  return r.hits.map((h) => {
    const src = qa.raw.sources[h.paragraph.s];
    const head = h.paragraph.path.at(-1) ?? src?.title ?? '';
    return {
      kind: 'rule' as const,
      id: `rule:${h.index}`,
      title: head,
      sub: `${src?.title ?? ''} · ${h.paragraph.text.replace(/\s+/g, ' ').slice(0, 80)}`,
      keywords: [],
      to: { screen: 'questions', query: q },
    };
  });
}

export interface SearchRow {
  id: string;
  title: string;
  sub: string;
  to: SearchDoc['to'];
  kind: SearchKind;
}
export interface SearchSection {
  kind: SearchKind;
  title: string;
  count: string;
  rows: SearchRow[];
}

export const toRow = (d: SearchDoc): SearchRow => ({ id: d.id, title: d.title, sub: d.sub, to: d.to, kind: d.kind });

/** 검색 결과 묶음(화면 → 용어 → 과목 → 비교과 → 자격증 → 학교 규정 원문) */
export function buildSearchSections(ix: SearchIndex, qa: QaIndex | null, q: string, limit = 5): SearchSection[] {
  const groups: SearchGroup[] = searchDocs(ix, q, limit);
  const sections = groups.map((g) => ({ kind: g.kind, title: s.groups[g.kind], count: s.count(g.hits.length + g.more), rows: g.hits.map((h) => toRow(h.doc)) }));
  if (qa && q.trim().length >= 2) {
    const rules = ruleDocs(qa, q);
    // 학교 공지로 여는 줄(연계전공)이 이미 있으면 같은 묶음에 이어 붙인다
    const own = sections.find((x) => x.kind === 'rule');
    const mine = groups.find((g) => g.kind === 'rule');
    if (own && mine) {
      own.rows.push(...rules.map(toRow));
      own.count = s.count(mine.hits.length + mine.more + rules.length);
    } else if (rules.length > 0) sections.push({ kind: 'rule', title: s.groups.rule, count: s.count(rules.length), rows: rules.map(toRow) });
  }
  return sections;
}

export { buildSearchIndex };
