// 첫 화면 오른쪽 카드(AN-4): 빌드 때 만든 표가 트랙 조합 화면(/explore)과 같은 값인지, 조합 수가 703인지, 입학연도가 달라도 같은지.
import { describe, expect, it } from 'vitest';
import { cur, directory } from '../src/features/demo/data';
import { buildPairView, FIRST_PAIR } from '../src/features/explore/pairs';
import { PEEK_COURSES, peekPair } from '../src/features/landing/pairs';
import { pairTable } from '../src/features/landing/pairs.server';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { pairUnits } from '../src/lib/pairs';

const careers = loadTrackCareers();
const placeOf = (id: string) => directory.byUnit.get(id);
const units = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const unit = (id: string) => units.find((u) => u.id === id)!;
const viewOf = (a: string, b: string, admissionYear: number) => buildPairView({ cur, careers, a: unit(a), b: unit(b), admissionYear, career: null, placeOf, mine: null });

describe('첫 화면 트랙 두 개 고르기', () => {
  const table = pairTable();

  it('38개 트랙을 서로 모두 맞춘 703가지', () => {
    expect(table.tracks).toHaveLength(38);
    expect(table.count).toBe(703);
    expect(table.rows.flat().filter((r) => r === null)).toHaveLength(38);
  });

  it('모든 조합에 진로 한 줄과 먼저 들을 과목 네 개가 있다(빈 칸 없음)', () => {
    for (const a of table.tracks)
      for (const b of table.tracks) {
        if (a.id === b.id) continue;
        const p = peekPair(table, a.id, b.id)!;
        expect(p.career.length, `${a.name} + ${b.name}`).toBeGreaterThan(0);
        expect(p.courses, `${a.name} + ${b.name}`).toHaveLength(PEEK_COURSES);
        for (const c of p.courses) expect(c.name).toBeTruthy();
      }
  });

  it('처음 조합은 책자 추천 짝 하나로 고정이고 값은 트랙 조합 화면과 같다(입학연도 2026 · 2027 모두)', () => {
    expect(table.first).toEqual(FIRST_PAIR);
    const some = [FIRST_PAIR, [FIRST_PAIR[1], FIRST_PAIR[0]], [table.tracks[0].id, table.tracks[37].id], [table.tracks[20].id, table.tracks[7].id]] as const;
    for (const [a, b] of some)
      for (const year of [2026, 2027]) {
        const v = viewOf(a, b, year);
        const p = peekPair(table, a, b)!;
        expect(p.inBook).toBe(v.inBook);
        expect(p.courses.map((c) => c.name)).toEqual(v.years.flatMap((y) => y.items).slice(0, PEEK_COURSES).map((c) => c.name));
        if (v.inBook) expect(p.career).toBe(v.fields[0].text);
      }
    expect(peekPair(table, ...FIRST_PAIR)!.inBook).toBe(true);
  });

  it('없는 트랙이나 같은 트랙 두 개면 null', () => {
    expect(peekPair(table, 'x', FIRST_PAIR[1])).toBeNull();
    expect(peekPair(table, FIRST_PAIR[0], FIRST_PAIR[0])).toBeNull();
  });
});
