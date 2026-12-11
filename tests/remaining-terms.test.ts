// "남은 학기" 하나(V-1): 정규 8학기 − 다닌 학기 − 수강 중 학기(휴학한 학기는 다닌 학기에 들어가지 않는다).
// 기대값은 2026-11-30에 손으로 센 값이다. 송바름은 5학기를 다녔고 3학년 2학기(6학기째)를 수강 중이라 남은 학기는 7·8학기 두 개.
// 김상상은 5학기를 다녔고 비교과 280점이 남았다(학기 한도 200 → 최소 2학기). 수강 중이면 남은 학기가 2라 빠듯하고, 아니면 3이라 빠듯하지 않다.
import { describe, expect, it } from 'vitest';
import { collectSignals } from '../src/lib/consult';
import { assess } from '../src/lib/engine';
import { regularTermNumbers, regularTerms, regularTermsLeft } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, song } from './fixtures';

const enrolledNow = (term: number) => [{ term, items: [{ kind: 'course' as const, code: 'R01F002', area: 'primary' as const, status: 'enrolled' as const }] }];

describe('남은 학기 수(regularTermsLeft)', () => {
  it('3학년 2학기를 수강 중인 학생(5학기 다님)은 2, 수강 중이 아니면 3', () => {
    expect(regularTermsLeft(5, true)).toBe(2);
    expect(regularTermsLeft(5, false)).toBe(3);
    expect(regularTermNumbers(5, true)).toEqual([7, 8]);
    expect(regularTermNumbers(5, false)).toEqual([6, 7, 8]);
  });

  it('8학기를 수강 중이거나 넘겼으면 0(음수가 아니다)', () => {
    expect(regularTermsLeft(7, true)).toBe(0);
    expect(regularTermsLeft(9, false)).toBe(0);
    expect(regularTermNumbers(10, true)).toEqual([]);
  });

  it('로드맵으로 센 남은 정규 학기(regularTerms)와 같은 값', () => {
    expect(regularTerms(song, roadmapFor(song, enrolledNow(6))).count).toBe(regularTermsLeft(song.completedTerms, true));
    expect(regularTerms(song, roadmapFor(song)).count).toBe(regularTermsLeft(song.completedTerms, false));
  });
});

describe('비교과 빠듯함 신호도 같은 남은 학기를 쓴다', () => {
  const a = assess(kim, cur);
  const tight = (attending: boolean) => collectSignals({ completedTerms: kim.completedTerms, attending, assessment: a, creditsOf: () => 3 }).find((s) => s.kind === 'extracurricular-tight');

  it('김상상: 280점, 학기 한도 200 → 최소 2학기', () => {
    expect(a.report.extracurricular).toMatchObject({ remaining: 280, minTermsNeeded: 2, perTermCap: 200 });
  });

  it('수강 중이면 남은 2학기에 빠듯하다', () => {
    expect(tight(true)).toEqual({ kind: 'extracurricular-tight', remaining: 280, termsLeft: 2, perTermCap: 200 });
  });

  it('수강 중이 아니면 남은 3학기라 빠듯하지 않다', () => {
    expect(tight(false)).toBeUndefined();
  });
});
