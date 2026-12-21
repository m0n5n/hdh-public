// 체험 시작(AK-2): "어떤 학생인가요?" 카드 3장. 유형마다 대표 가상 학생 한 명으로 바로 홈을 연다.
// 나머지 체험 학생은 "다른 학생 보기"에 접어 둔다. 학생은 모두 가상 인물이다.
import type { DemoStudentId } from '@/lib/school/demo';

export type TrialType = 'freshman' | 'current' | 'returning';

export const TRIAL_TYPES: readonly { type: TrialType; id: DemoStudentId }[] = [
  { type: 'freshman', id: 'lee' }, // 2026학번 1학년, 트랙 고르기 전
  { type: 'current', id: 'kim' }, // 2024학번 3학년, 트랙 2개
  { type: 'returning', id: 'song' }, // 21학번, 휴학 3년 뒤 복학
];

/** 카드 3장에 없는 체험 학생(다른 학생 보기) */
export const otherTrialStudents = (order: readonly DemoStudentId[]): DemoStudentId[] => order.filter((id) => !TRIAL_TYPES.some((t) => t.id === id));
