// 코드(과목 코드, 단위 id)를 화면에 보일 이름으로 바꾼다.
import { ko } from '../content/ko';
import type { Curriculum } from '../lib/curriculum/load';
import type { Area, Student } from '../lib/curriculum/schema';

export const courseName = (cur: Curriculum, code: string): string => cur.catalog.get(code)?.name ?? code;
/**
 * 로드맵 칸에 보일 과목 이름(AE-1). 지금 교육과정 데이터에 없는 코드(옛 데이터·직접 입력)는 지우지 않고
 * 코드 그대로 "과목 확인 필요"를 붙인다. 이 과목은 학점·이수구분 계산에 넣지 않는다(0학점, 일반선택으로도 세지 않음)
 */
export const courseLabel = (cur: Curriculum, code: string): string => cur.catalog.get(code)?.name ?? ko.unknownCourse(code);
export const unitName = (cur: Curriculum, id: string | undefined): string => (id ? (cur.units.get(id)?.name ?? id) : '');

/** 이수 영역을 이름으로: 전공 자리면 그 전공 이름, 아니면 교양·일반선택 */
export function areaName(cur: Curriculum, combo: Pick<Student, 'slots' | 'additions'>, area: Area): string {
  if (area === 'liberal') return '교양';
  if (area === 'free') return '일반선택';
  const id = combo.slots[area] ?? (area === 'minor' ? combo.additions.find((a) => a.type === 'minor')?.unit : undefined);
  return unitName(cur, id) || '일반선택';
}
