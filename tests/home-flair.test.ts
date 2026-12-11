// AE-3: 홈 졸업 카드 연출에 쓰는 값(졸업 시기가 움직인 만큼, 작은 길). 그리기는 HomeHub가 한다
import { describe, expect, it } from 'vitest';
import { gradPath, planShift, planShiftText } from '../src/features/home/viewModel';

describe('planShift: 지난번 본 늦는 학기 수와 지금을 비교', () => {
  it('처음 보거나 같으면 알리지 않는다', () => {
    expect(planShift(undefined, 1)).toBeNull();
    expect(planShift(null, 0)).toBeNull();
    expect(planShift(2, 2)).toBeNull();
  });
  it('줄면 당겼어요, 늘면 늦어졌어요(차이만큼)', () => {
    expect(planShift(1, 0)).toEqual({ kind: 'earlier', terms: 1 });
    expect(planShift(0, 2)).toEqual({ kind: 'later', terms: 2 });
    expect(planShiftText({ kind: 'earlier', terms: 1 })).toBe('1학기 당겼어요');
    expect(planShiftText({ kind: 'later', terms: 2 })).toBe('2학기 늦어졌어요');
  });
});

describe('gradPath: 1-1부터 지금 학기까지, 그 뒤 졸업 문까지', () => {
  it('정규(8학기)에 늦는 학기를 더하고, 지금 학기는 마친 학기 다음', () => {
    expect(gradPath(5, 0)).toEqual({ total: 8, done: 5, now: 6 });
    expect(gradPath(5, 1)).toEqual({ total: 9, done: 5, now: 6 });
  });
  it('마친 학기가 정규를 넘으면 그만큼 길다. 지금 학기는 마지막을 넘지 않는다', () => {
    expect(gradPath(8, 0)).toEqual({ total: 9, done: 8, now: 9 });
    expect(gradPath(0, 0)).toEqual({ total: 8, done: 0, now: 1 });
  });
});
