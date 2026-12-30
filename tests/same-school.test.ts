// 학부 안의 짝을 먼저(D-067): 경제 + 경제, 경영 + 경영처럼 학생들이 보통 고르는 순서
import { describe, expect, it } from 'vitest';
import { cur } from '../src/features/demo/data';
import { buildCareerSearch, FIRST_PAIR, firstTracks, groupByCollege, mateOf, type PlaceOf } from '../src/features/explore/pairs';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { pairUnits } from '../src/lib/pairs';

const careers = loadTrackCareers();
const dir = loadDirectory();
const placeOf: PlaceOf = (id) => dir.byUnit.get(id);
const units = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const firsts = firstTracks(units, null, placeOf);
const byName = (name: string) => units.find((u) => u.name === name)!;
const school = (id: string) => units.find((u) => u.id === id)!.school;

describe('제1트랙을 고르면 곁에 놓는 짝', () => {
  it('경제는 경제와, 경영은 경영과', () => {
    const mate = (name: string) => units.find((u) => u.id === mateOf(careers, units, byName(name), null))!.name;
    expect(mate('기업ㆍ경제분석트랙')).toBe('경제금융투자트랙');
    expect(mate('경제금융투자트랙')).toBe('기업ㆍ경제분석트랙');
    expect(mate('기업경영트랙')).toBe('회계ㆍ재무경영트랙');
    expect(mate('회계ㆍ재무경영트랙')).toBe('기업경영트랙');
    expect(mate('국제무역트랙')).toBe('글로벌비즈니스트랙');
  });
  it('모든 트랙의 첫 짝이 같은 학부다', () => {
    const away = units.filter((u) => !u.needsCheck && school(mateOf(careers, units, u, null)!) !== u.school).map((u) => u.name);
    expect(away).toEqual([]);
    expect(school(FIRST_PAIR[0])).toBe(school(FIRST_PAIR[1]));
  });
});

describe('찾기와 고르기 칸', () => {
  it('같은 학부의 조합이 다른 학부와의 조합보다 앞에 있고, 줄에 적혀 있다', () => {
    for (const q of ['데이터', '금융', '마케터', '디자이너', '개발자']) {
      const pairs = buildCareerSearch(careers, units, firsts, q).rows.filter((r) => r.a);
      const near = pairs.map((r) => school(r.a!) === school(r.b));
      expect(near, q).toEqual([...near].sort((x, y) => Number(y) - Number(x)));
      expect(pairs.every((r, i) => r.why.startsWith('같은 학부') === near[i]), q).toBe(true);
    }
    expect(buildCareerSearch(careers, units, firsts, '데이터').rows.slice(0, 3).map((r) => r.title)).toContain('기업ㆍ경제분석트랙 + 경제금융투자트랙');
  });
  it('제2트랙 칸은 같은 학부가 맨 위 묶음이고 빠지는 전공이 없다', () => {
    const groups = groupByCollege(units, '사회과학부');
    expect(groups[0].college).toBe('사회과학부');
    expect(groups[0].units.every((u) => u.school === '사회과학부')).toBe(true);
    expect(groups.flatMap((g) => g.units)).toHaveLength(units.length);
  });
});
