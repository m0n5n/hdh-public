// 체험 시작(AK-2 → AO-1): "어떤 학생인가요?" 카드 3장. 1학년은 빈 로드맵에서 처음부터(하고 싶은 일 고르기로), 3학년 · 복학생은 지난 학기만 채워진 로드맵에서 이어 짠다.
// 다 짠 예시는 아래 접힌 목록(체험 학생 여덟 명)에서 본다. 학생은 모두 가상 인물이다.
import type { DemoStudentId } from '@/lib/school/demo';

export type TrialType = 'freshman' | 'current' | 'returning';

/** id가 null이면 체험 학생 없이 내 빈 로드맵으로 시작한다 */
export const TRIAL_TYPES: readonly { type: TrialType; id: DemoStudentId | null }[] = [
  { type: 'freshman', id: null },
  { type: 'current', id: 'kim' }, // 2024학번 3학년, 트랙 2개
  { type: 'returning', id: 'song' }, // 21학번, 휴학 3년 뒤 복학
];
