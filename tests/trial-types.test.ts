// AK-2 체험 시작: 카드 3장(1학년 · 재학생 · 복학생)이 각각 대표 가상 학생 한 명을 열고, 나머지는 "다른 학생 보기"로 간다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { STUDENT_ORDER } from '../src/features/demo/appContext';
import { otherTrialStudents, TRIAL_TYPES } from '../src/features/entry/trialTypes';
import { demoStudents } from '../src/lib/school';

describe('어떤 학생인가요? 카드 3장', () => {
  const students = demoStudents();
  it('1학년 · 재학생 · 복학생 순서, 각각 다른 가상 학생', () => {
    expect(TRIAL_TYPES.map((t) => ko.entry.trial.types[t.type].name)).toEqual(['1학년', '재학생', '복학생']);
    expect(new Set(TRIAL_TYPES.map((t) => t.id)).size).toBe(3);
  });
  it('대표 학생이 그 유형에 맞다: 1학년은 1학기만 마친 학생, 복학생은 휴학 기록이 있는 학생', () => {
    const [fresh, current, back] = TRIAL_TYPES.map((t) => students[t.id]);
    expect(fresh.completedTerms).toBe(1);
    expect(current.completedTerms).toBeGreaterThanOrEqual(4);
    expect(ko.demoStudents[TRIAL_TYPES[2].id]).toContain('복학');
    expect(back.completedTerms).toBeGreaterThanOrEqual(4);
  });
  it('다른 학생 보기에는 카드 3장에 없는 체험 학생만(빠지는 학생 없음)', () => {
    const others = otherTrialStudents(STUDENT_ORDER);
    expect(others).toHaveLength(STUDENT_ORDER.length - 3);
    expect([...others, ...TRIAL_TYPES.map((t) => t.id)].sort()).toEqual([...STUDENT_ORDER].sort());
  });
});
