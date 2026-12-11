// 트랙·학과 색 배정(D-011). 색 이름(종류)만 정하고, 실제 색 값은 design/tokens.json의 color.category에 있다.
// 학생이 고른 순서대로 준다: 제1트랙(또는 학과 전공) → 제2트랙(제2전공) → 부전공 → 더한 전공·마이크로디그리 → 그 밖에 화면에 나오는 단위.
// 같은 단위는 이수 현황판, 진로 로드맵, 트랙 바꾸면? 화면에서 늘 같은 색이 되도록, 화면마다 이 함수 하나로 정한다.
import type { Student } from './schema';

// D-011b: 제1트랙 파랑, 제2트랙(또는 바꿀 학과) 호박처럼 명도와 색조가 함께 다른 쌍을 먼저 준다(파랑과 보라가 나란히 오지 않게).
export const CATEGORY_HUES = ['blue', 'amber', 'green', 'rose', 'teal', 'violet', 'indigo', 'orange'] as const;
export type CategoryHue = (typeof CATEGORY_HUES)[number];

type Combination = Pick<Student, 'slots' | 'additions'>;

/** 조합에 든 단위 id를 고른 순서대로 */
export function unitOrder(c: Combination): string[] {
  return [c.slots.primary, c.slots.secondary, c.slots.minor, ...c.additions.map((a) => a.unit)].filter((u): u is string => typeof u === 'string' && u.length > 0);
}

/**
 * 단위 id → 색. 먼저 학생의 지금 조합(student) 순서대로 주고, extra(로드맵의 조합, 바꿔 볼 대상 등)에서 처음 나오는 단위에 다음 색을 준다.
 * 색이 8가지를 넘으면 처음부터 다시 쓴다(한 화면에 단위가 8개를 넘는 일은 비교 표뿐이다).
 */
export function unitHues(student: Combination, extra: readonly string[] = []): Map<string, CategoryHue> {
  const out = new Map<string, CategoryHue>();
  for (const id of [...unitOrder(student), ...extra]) {
    if (!out.has(id)) out.set(id, CATEGORY_HUES[out.size % CATEGORY_HUES.length]);
  }
  return out;
}
