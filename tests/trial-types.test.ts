// 체험 시작(AK-2 → AO-1): 카드 3장. 1학년은 내 빈 로드맵, 3학년 · 복학생은 지난 학기만 채워진 가상 학생으로 시작한다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { TRIAL_TYPES } from '../src/features/entry/trialTypes';
import { demoStudents } from '../src/lib/school';

describe('어떤 학생인가요? 카드 3장', () => {
  const students = demoStudents();
  it('1학년 · 3학년 · 복학생 순서', () => {
    expect(TRIAL_TYPES.map((t) => ko.entry.trial.types[t.type].name)).toEqual(['1학년', '3학년', '복학생']);
  });
  it('1학년은 체험 학생 없이, 나머지는 그 유형에 맞는 가상 학생', () => {
    const [fresh, current, back] = TRIAL_TYPES.map((t) => t.id);
    expect(fresh).toBeNull();
    expect(students[current!].completedTerms).toBeGreaterThanOrEqual(4);
    expect(ko.demoStudents[back!]).toContain('복학');
    expect(students[back!].completedTerms).toBeGreaterThanOrEqual(4);
  });
});
