// 해 보고 싶은 것으로 트랙 찾기(D-060): 활동마다 책자에 실제로 있는 진로로만 이어지고, 두 가지를 고르면 둘을 함께 이루는 책자 추천 조합이 먼저 나온다.
import { describe, expect, it } from 'vitest';
import { buildInterestSearch, INTERESTS } from '../src/features/explore/interest';
import { cur, directory } from '../src/features/demo/data';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { pairUnits } from '../src/lib/pairs';

const careers = loadTrackCareers();
const units = pairUnits(cur, careers, (id) => directory.byUnit.get(id)?.college ?? null);
const firsts = units.filter((u) => !u.needsCheck);
const jobs = [...careers.byUnit.values()].flatMap((u) => u.jobs);
const find = (...ids: string[]) => buildInterestSearch(careers, units, firsts, ids).rows;

describe('활동과 책자 진로', () => {
  it('모든 낱말은 책자 진로 이름에 있고, 활동마다 고를 트랙이 있다', () => {
    for (const i of INTERESTS) {
      for (const w of i.words) expect(jobs.some((j) => j.toLowerCase().replace(/\s+/g, '').includes(w.toLowerCase().replace(/\s+/g, ''))), `${i.text}: ${w}`).toBe(true);
      expect(find(i.id).length, i.text).toBeGreaterThan(0);
    }
    expect(new Set(INTERESTS.map((i) => i.id)).size).toBe(INTERESTS.length);
  });
  it('모든 트랙은 활동 하나 이상과 이어진다(고를 수 없는 트랙이 생기지 않게)', () => {
    const reached = new Set(INTERESTS.flatMap((i) => find(i.id).filter((r) => r.a === null).map((r) => r.b)));
    expect(firsts.filter((u) => (careers.byUnit.get(u.id)?.jobs.length ?? 0) > 0 && !reached.has(u.id)).map((u) => u.name)).toEqual([]);
  });
});

describe('두 가지를 고르면', () => {
  it('둘을 함께 이루는 학교 추천 조합이 먼저 나오고, 한 트랙으로 되는 조합은 빼며, 이유에 두 활동이 모두 적힌다', () => {
    const rows = find('data', 'market');
    const pairs = rows.filter((r) => r.a !== null);
    expect(pairs.length).toBeGreaterThan(0);
    expect(rows.indexOf(pairs.at(-1)!)).toBe(pairs.length - 1);
    for (const p of pairs) {
      expect(p.why).toContain('숫자와 자료에서 답 찾기');
      expect(p.why).toContain('물건과 브랜드 알리기');
      const book = [...(careers.recommends.get(p.a!) ?? []), ...(careers.recommends.get(p.b) ?? [])].some((r) => [r.from, r.to].includes(p.a!) && [r.from, r.to].includes(p.b));
      expect(book).toBe(true);
    }
  });
  it('트랙은 더 많은 활동과 이어진 것부터이고, 목표가 될 진로는 그 트랙의 책자 진로다', () => {
    const rows = find('money', 'data', 'business').filter((r) => r.a === null);
    for (const r of rows) expect(careers.byUnit.get(r.b)?.jobs).toContain(r.career);
    const n = rows.map((r) => r.why.split(' · ').filter((x) => INTERESTS.some((i) => x.startsWith(`${i.text}:`))).length);
    expect(n).toEqual([...n].sort((a, b) => b - a));
  });
  it('아무것도 고르지 않으면 비어 있다', () => {
    expect(find()).toEqual([]);
  });
});
