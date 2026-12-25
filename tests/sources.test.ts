// 자료 신뢰 페이지(M-4): scripts/sources-index.mts가 데이터 파일에서 만든 목록이 저장된 파일과 같은지(데이터가 바뀌면 다시 만들어야 한다),
// 자료마다 출처·건수·확인 필요 수, 다시 받을 날, 화면 값(지난 것 표시).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSources, dueDate, OUT, sourcesText, summarize } from '../scripts/sources-index.mjs';
import { buildSourcesView, datasetHref, DATASETS } from '../src/features/sources/viewModel';

const root = join(__dirname, '..');
const fresh = buildSources(
  (f) => readFileSync(join(root, f), 'utf8'),
  (d) => readdirSync(join(root, d)),
);

describe('자료 신뢰 목록 만들기', () => {
  it('저장된 파일이 지금 데이터로 만든 값과 같다(다르면 npm run sources:index)', () => {
    expect(readFileSync(join(root, OUT), 'utf8')).toBe(sourcesText(fresh));
  });
  it('자료마다 건수가 있고, 학교 자료는 출처 링크가 있다', () => {
    for (const d of fresh.datasets) {
      expect(d.count, d.id).toBeGreaterThan(0);
      if (!['roadmaps', 'career'].includes(d.id)) expect(d.links.length, d.id).toBeGreaterThan(0);
      for (const l of d.links) expect(l).toMatch(/^https?:\/\//);
    }
  });
  it('확인 필요(_unverified)와 HDH 추정(_hdhGuess, HDH 추천 자료)을 센다', () => {
    const by = Object.fromEntries(fresh.datasets.map((d) => [d.id, d]));
    expect(by.units.unverified).toBeGreaterThan(0);
    expect(by.career.estimate).toBe(by.career.count);
    expect(by.grad.estimate).toBeGreaterThan(0);
    expect(by.glossary.unverified).toBe(4);
  });
  it('작은 예: 출처 글의 주소·날짜, 확인 필요 배열 길이', () => {
    const d = summarize({ id: 'x', name: 'x', files: ['a.json'], count: 'items', unit: '건', refresh: 'term' }, [
      { path: 'a.json', json: { _source: '학교 안내 https://example.ac.kr/a (2026-05-02 확인)', items: [{ _unverified: ['하나', '둘'] }, { _hdhGuess: true }] } },
    ]);
    expect(d).toMatchObject({ count: 2, unverified: 2, estimate: 1, checkedAt: '2026-05-02', dueAt: '2026-09-01', links: ['https://example.ac.kr/a'] });
  });
  it('주소 바로 뒤의 괄호 설명은 주소가 아니고, 주소 안의 괄호는 주소다', () => {
    const links = (_source: string) => summarize({ id: 'x', name: 'x', files: ['a.json'], unit: '건', refresh: 'term' }, [{ path: 'a.json', json: { _source } }]).links;
    expect(links('https://example.ac.kr/a/subview.do(전공트랙제도, 최종 수정 2026.04.29) + 부서 답변')).toEqual(['https://example.ac.kr/a/subview.do']);
    expect(links('안내 https://example.ac.kr/b/subview.do(최종 수정 2026.01.23: 이월)')).toEqual(['https://example.ac.kr/b/subview.do']);
    expect(links('https://example.ac.kr/c(확인) 그리고 (https://example.ac.kr/d)')).toEqual(['https://example.ac.kr/c', 'https://example.ac.kr/d']);
    expect(links('https://example.kr/2026_시행지역(안)_정수시설_제외.pdf')).toEqual(['https://example.kr/2026_시행지역(안)_정수시설_제외.pdf']);
  });
  it('저장된 목록의 주소에 괄호 설명이 붙어 있지 않다', () => {
    for (const d of fresh.datasets) for (const l of d.links) expect((l.match(/\(/g) ?? []).length, `${d.id}: ${l}`).toBe((l.match(/\)/g) ?? []).length);
  });
  it('다시 받을 날: 7일·학기·학년도·바뀔 때', () => {
    expect(dueDate('2026-11-26', 'days7')).toBe('2026-12-03');
    expect(dueDate('2026-11-26', 'term')).toBe('2027-03-01');
    expect(dueDate('2026-05-01', 'term')).toBe('2026-09-01');
    expect(dueDate('2026-11-26', 'year')).toBe('2027-03-01');
    expect(dueDate('2026-11-26', 'change')).toBeNull();
    expect(dueDate(null, 'term')).toBeNull();
  });
});

describe('자료 신뢰 화면 값', () => {
  it('오늘이 다시 받을 날을 지나면 지난 것으로 표시한다', () => {
    const notices = DATASETS.find((d) => d.id === 'notices')!;
    const before = buildSourcesView('2026-11-27').rows.find((r) => r.id === 'notices')!;
    const after = buildSourcesView('2027-01-01').rows.find((r) => r.id === 'notices')!;
    expect(notices.dueAt).toBe('2026-12-03');
    expect(before.late).toBe(false);
    expect(after.late).toBe(true);
    expect(after.due).toContain('지났어요');
  });
  it('출처 배지 주소는 #src-로 시작한다', () => {
    expect(datasetHref('certifications')).toBe('/sources#src-certifications');
    expect(buildSourcesView('2026-11-27').rows.every((r) => r.anchor.startsWith('src-'))).toBe(true);
  });
});
