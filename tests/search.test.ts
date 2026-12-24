// 통합 검색(M-4): 점수와 묶음(lib/search), 실제 데이터로 만든 색인에서 화면·용어·과목·비교과·자격증·학교 규정 원문 찾기(features/search).
import { describe, expect, it } from 'vitest';
import { buildSearchIndex, flatHits, moveActive, pushRecent, queryWords, searchDocs, SEARCH_KINDS, type SearchDoc } from '../src/lib/search';
import { buildQaIndex, type QaIndexRaw } from '../src/lib/qa';
import { buildSearchSections, screenDocs } from '../src/features/search/viewModel';
import { dataDocs } from '../src/features/search/data';
import { groupFeatures, HUB_GROUPS } from '../src/features/hub/groups';
import { ko } from '../src/content/ko';
import rawQa from '../src/data/qa/qa-index.json';

const doc = (kind: SearchDoc['kind'], id: string, title: string, keywords: string[] = []): SearchDoc => ({ kind, id, title, sub: '', keywords, to: { screen: 'home' } });

describe('lib/search', () => {
  const ix = buildSearchIndex([doc('course', 'a', '거시경제학', ['R01F001']), doc('course', 'b', '미시경제학'), doc('screen', 'c', '경제 진로'), doc('glossary', 'd', '재수강')]);
  it('제목이 같거나 시작하면 먼저, 코드로도 찾는다', () => {
    const g = searchDocs(ix, '거시');
    expect(g).toHaveLength(1);
    expect(g[0].hits[0].doc.id).toBe('a');
    expect(searchDocs(ix, 'r01f001')[0].hits[0].doc.id).toBe('a');
  });
  it('종류별 묶음은 화면 → 용어 → 과목 순서', () => {
    const g = searchDocs(ix, '경제');
    expect(g.map((x) => x.kind)).toEqual(['screen', 'course']);
    expect(SEARCH_KINDS.indexOf(g[0].kind)).toBeLessThan(SEARCH_KINDS.indexOf(g[1].kind));
    expect(flatHits(g).map((h) => h.doc.id)).toEqual(['c', 'a', 'b']);
  });
  it('띄어 쓴 낱말은 모두 들어 있어야 한다, 빈 검색은 결과 없음', () => {
    expect(searchDocs(ix, '거시 경제')[0].hits.map((h) => h.doc.id)).toEqual(['a']);
    expect(searchDocs(ix, '   ')).toEqual([]);
    expect(queryWords(' A-1  b ')).toEqual(['a1', 'b']);
  });
  it('종류마다 limit개로 자르고 남은 수를 센다', () => {
    const many = buildSearchIndex(Array.from({ length: 8 }, (_, i) => doc('course', `x${i}`, `과목 ${i}`)));
    const g = searchDocs(many, '과목', 5);
    expect(g[0].hits).toHaveLength(5);
    expect(g[0].more).toBe(3);
  });
  it('위아래 화살표는 끝에서 처음으로 돈다', () => {
    expect(moveActive(-1, 3, 1)).toBe(0);
    expect(moveActive(-1, 3, -1)).toBe(2);
    expect(moveActive(2, 3, 1)).toBe(0);
    expect(moveActive(0, 3, -1)).toBe(2);
    expect(moveActive(0, 0, 1)).toBe(-1);
  });
  it('최근 검색: 같은 말은 맨 앞으로, 최대 6개', () => {
    expect(pushRecent(['a', 'b'], 'b')).toEqual(['b', 'a']);
    expect(pushRecent(['1', '2', '3', '4', '5', '6'], '7')).toEqual(['7', '1', '2', '3', '4', '5']);
    expect(pushRecent(['a'], '  ')).toEqual(['a']);
  });
});

describe('통합 검색 색인(실제 데이터)', () => {
  const all = groupFeatures(false);
  const groups = HUB_GROUPS.map((g) => ({ title: ko.hub.groups[g].name, items: all[g].flatMap((x) => (x.screen ? [{ key: x.key, id: x.screen, ...ko.hub.features[x.key] }] : [])) }));
  const docs = [...screenDocs(groups), ...dataDocs()];
  const ix = buildSearchIndex(docs);
  const qa = buildQaIndex(rawQa as unknown as QaIndexRaw);
  const kinds = (q: string) => buildSearchSections(ix, qa, q).map((s) => s.kind);
  const rows = (q: string, kind: string) => buildSearchSections(ix, qa, q).find((s) => s.kind === kind)?.rows ?? [];

  it('화면 이름 검색(예전 "화면 이름으로 찾기")이 들어 있다: 용어 사전·자료 신뢰도 화면으로', () => {
    // AN-4: 내린 화면은 검색에 나오지 않는다
    expect(rows('비교함', 'screen').some((r) => 'screen' in r.to && r.to.screen === 'compare')).toBe(false);
    expect(rows('용어 사전', 'screen')[0]?.to).toEqual({ screen: 'glossary' });
    expect(rows('자료 신뢰', 'screen')[0]?.to).toEqual({ screen: 'sources' });
  });
  it('과목은 이름과 코드로 찾는다', () => {
    expect(rows('거시경제학', 'course')[0]?.title).toBe('거시경제학');
    expect(rows('R01F001', 'course')[0]?.title).toBe('거시경제학');
  });
  it('용어 사전과 학교 규정 원문을 함께 찾는다', () => {
    expect(rows('학점이월', 'glossary')[0]?.to).toEqual({ screen: 'glossary', hash: 't-credit-carry' });
    expect(kinds('학점이월')).toContain('rule');
    expect(rows('학점이월', 'rule')[0]?.to).toEqual({ screen: 'questions', query: '학점이월' });
  });
  it('비교과와 자격증을 찾는다', () => {
    expect(rows('학습컨설팅', 'program').length).toBeGreaterThan(0);
    expect(rows('공인회계사', 'cert')[0]?.title).toBe('공인회계사');
  });
  it('비교과 이름은 연간 목록과 운영 기록에서 한 번씩만', () => {
    const names = docs.filter((d) => d.kind === 'program').map((d) => d.title);
    expect(new Set(names).size).toBe(names.length);
  });
  it('묶음 이름표와 수', () => {
    const s = buildSearchSections(ix, qa, '경제');
    expect(s[0].title).toBe(ko.search.groups[s[0].kind]);
    expect(s.every((x) => x.rows.length <= 5)).toBe(true);
  });
});
