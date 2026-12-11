// AF-2 휴대폰 전용 배치의 화면 값: 머리 아래 한 줄, 밀어서 완료, 졸업요건 줄 막대
import { describe, expect, it } from 'vitest';
import { miniBarOf, swipeDone, swipeable } from '../src/features/home/viewModel';
import { barRatio } from '../src/features/status/viewModel';

describe('홈 머리 아래 한 줄(miniBarOf)', () => {
  it('졸업 카드와 같은 졸업 시기 글자, 늦을 때만 학기 수', () => {
    expect(miniBarOf({ degree: '2028년 8월', lateTerms: 1 })).toEqual({ text: '2028년 8월 졸업', late: '1학기 늦음' });
    expect(miniBarOf({ degree: '2028년 2월', lateTerms: 0 })).toEqual({ text: '2028년 2월 졸업', late: null });
  });
});

describe('밀어서 완료', () => {
  it('완료 상태가 있는 이번 학기 체크만 민다', () => {
    expect(swipeable({ kind: 'check' })).toBe(true);
    expect(swipeable({ kind: 'todo' })).toBe(false);
    expect(swipeable({ kind: 'due' })).toBe(false);
  });
  it('줄 폭의 35%(최소 72px) 넘게 왼쪽으로 밀어야 완료', () => {
    expect(swipeDone(-130, 358)).toBe(true);
    expect(swipeDone(-120, 358)).toBe(false);
    expect(swipeDone(-72, 100)).toBe(true);
    expect(swipeDone(-60, 100)).toBe(false);
    expect(swipeDone(200, 358)).toBe(false);
  });
});

describe('졸업요건 줄 막대(barRatio)', () => {
  it('0~1로 자르고, 목표가 0이면 다 찬 것', () => {
    expect(barRatio(400, 800)).toBe(0.5);
    expect(barRatio(888, 800)).toBe(1);
    expect(barRatio(-5, 10)).toBe(0);
    expect(barRatio(0, 0)).toBe(1);
  });
});
