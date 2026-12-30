// 담당 교수와 주야의 화면 값(결정 88): 과목 줄의 짧은 글, 신청할 수 없는 까닭.
import { professors as t } from '../../content/professors';
import { teachersOf, type ProfessorFile, type Shift } from '../../lib/timetable/professors';

const nameText = (names: readonly string[]): string => (names.length === 0 ? t.tbd : names.length === 1 ? t.one(names[0]) : t.more(names[0], names.length - 1));

export interface TeacherView {
  /** "이대연 교수님" */
  text: string;
  /** 분반마다 다르면 모두 */
  names: string[];
  basis: string;
  /** 내 학적으로 신청할 수 없으면 까닭 */
  blocked: string | null;
  /** 한쪽 학적에만 열리면 "주간에만 열려요" */
  only: string | null;
}

export function teacherView(code: string, semester: 1 | 2 | null, shift: Shift | undefined, file: ProfessorFile | null): TeacherView | null {
  const x = teachersOf(code, semester, shift, file);
  if (!x) return null;
  const single = x.shifts.length === 1 ? x.shifts[0] : null;
  return { text: nameText(x.names), names: x.names, basis: t.basis(x.year, x.semester), blocked: !x.open && single ? t.blocked(single) : null, only: single ? t.only[single] : null };
}
