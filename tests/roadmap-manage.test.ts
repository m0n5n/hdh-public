// AL-2 로드맵 여러 개 다루기: 사본 · 이름 · 순서인지.
import { describe, expect, it } from 'vitest';
import { cleanTitle, copyOfRoadmap, pickerOrder, RoadmapSchema } from '../src/lib/roadmap';
import { roadmapFor, song } from './fixtures';

const titleOf = (t: string) => `${t} 사본`;

describe('로드맵 사본 · 이름 · 순서', () => {
  const src = roadmapFor(song, [{ term: 8, goal: '', items: [{ kind: 'credits', area: 'free', credits: 3 }] } as never], { representative: true, visibility: 'anonymous' });

  it('사본은 내용이 같고 대표 · 공개가 꺼진다. 원본은 바뀌지 않는다', () => {
    const before = structuredClone(src);
    const copy = copyOfRoadmap(src, 'r-copy', titleOf);
    expect(copy.terms).toEqual(src.terms);
    expect([copy.id, copy.representative, copy.visibility]).toEqual(['r-copy', false, 'private']);
    copy.terms[0].items.pop();
    expect(src).toEqual(before);
  });

  it('이름이 60자여도 사본 이름은 60자 안이고 형식 검사를 지난다', () => {
    const copy = copyOfRoadmap({ ...src, title: '가'.repeat(60) }, 'r2', titleOf);
    expect(copy.title).toHaveLength(60);
    expect(copy.title.endsWith(' 사본')).toBe(true);
    expect(() => RoadmapSchema.parse(copy)).not.toThrow();
  });

  it('이름은 빈칸만으로 바꿀 수 없다', () => {
    expect(cleanTitle('   ')).toBeNull();
    expect(cleanTitle('  새 이름 ')).toBe('새 이름');
  });

  it('고르기 목록은 대표가 맨 위, 나머지는 만든 순서', () => {
    const list = ['a', 'b', 'c'].map((id) => ({ ...src, id, representative: id === 'c' }));
    expect(pickerOrder(list).map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });
});
