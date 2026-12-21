// AK-2 로드맵 "졸업 후 5년": 빈 칸은 하나만, "더하기"로 다음 해를 연다
import { describe, expect, it } from 'vitest';
import { afterRows } from '../src/features/roadmap/map';

describe('afterRows', () => {
  it('아무것도 안 적었으면 1년 차 빈 칸 하나', () => {
    expect(afterRows([], 0)).toEqual({ rows: [{ year: 1, text: '' }], canAdd: true });
  });
  it('적은 해는 모두, 빈 칸은 첫 빈 해 하나', () => {
    const r = afterRows([{ year: 1, text: '입사' }, { year: 3, text: '자격증' }], 0);
    expect(r.rows.map((x) => x.year)).toEqual([1, 2, 3]);
  });
  it('더하기 두 번이면 빈 칸 셋, 5년 차까지 다 열리면 더하기 없음', () => {
    expect(afterRows([], 2).rows.map((x) => x.year)).toEqual([1, 2, 3]);
    expect(afterRows([], 9)).toEqual({ rows: [1, 2, 3, 4, 5].map((year) => ({ year, text: '' })), canAdd: false });
  });
});
