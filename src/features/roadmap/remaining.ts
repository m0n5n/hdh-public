// 트랙별 남은 과목(AO-4) 화면 값: 계산(lib/roadmap/remaining.ts) → 이수구분 묶음과 과목 한 줄. 로드맵과 시간표가 함께 쓴다.
import { courseRows } from '../../content/courseRows';
import { classHoursOf } from '../../lib/curriculum/class-hours';
import { courseYearOf } from '../../lib/curriculum/course-year';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Area, Category, Student } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine';
import { remainingMajors, type Roadmap, type RoadmapCheck } from '../../lib/roadmap';
import { courseName } from '../names';
import type { ProfessorFile } from '../../lib/timetable/professors';
import { teacherView } from './teachers';

const t = courseRows.remaining;

export interface RemainingRow {
  code: string;
  area: Area;
  category: Category;
  name: string;
  /** "3학년 · 3학점 · 1학기만" */
  line: string;
  /** "대면 1.5시간 · 온라인 1.5시간" */
  hours: string | null;
  /** 담당 교수. 시간표에 없으면 null */
  teacher: string | null;
  /** 내 학적으로 신청할 수 없으면 까닭 */
  blocked: string | null;
  /** 이미 로드맵에 있으면 "4학년 1학기에 있음" */
  planned: string | null;
  offered: readonly number[];
}
export interface RemainingGroupView {
  category: Category;
  left: string;
  /** 다 채운 이수구분은 접어 둔다 */
  done: boolean;
  rows: RemainingRow[];
}
export interface RemainingUnitView {
  id: string;
  area: Area;
  name: string;
  groups: RemainingGroupView[];
}

export function buildRemaining(student: Student, roadmap: Roadmap, cur: Curriculum, check: RoadmapCheck, teachers: ProfessorFile | null = null): RemainingUnitView[] {
  return remainingMajors(student, roadmap, cur, check).map((u) => ({
    id: u.unitId,
    area: u.area,
    name: u.unitName,
    groups: u.groups.map((g) => ({
      category: g.category,
      left: t.left(g.left, g.short),
      done: g.left <= 0,
      // 학점이 모자라면 넣을 과목이, 로드맵에 다 있으면 계획한 과목이 먼저. 그 안에서 낮은 학년부터. 최근에 열리지 않은 과목은 맨 아래
      rows: g.courses
        .map((c) => ({ c, year: courseYearOf(c.code) }))
        .sort((a, b) => Number(a.c.closed) - Number(b.c.closed) || (Number(a.c.plannedTerm !== null) - Number(b.c.plannedTerm !== null)) * (g.short > 0 ? 1 : -1) || (a.year ?? 5) - (b.year ?? 5) || (a.c.plannedTerm ?? 0) - (b.c.plannedTerm ?? 0))
        .map(({ c, year }): RemainingRow => ({
          code: c.code,
          area: u.area,
          category: c.category,
          name: courseName(cur, c.code),
          line: [year ? t.year(year) : null, courseRows.credits(c.credits), c.closed ? t.closed : c.offered.length === 1 ? t.only(c.offered[0]) : null].filter(Boolean).join(' · '),
          hours: courseRows.hours(classHoursOf(c.code)),
          teacher: teacherView(c.code, null, student.shift, teachers)?.text ?? null,
          blocked: ([1, 2] as const).map((sem) => teacherView(c.code, sem, student.shift, teachers)).filter((x) => x !== null).every((x) => x.blocked) ? (teacherView(c.code, null, student.shift, teachers)?.blocked ?? null) : null,
          planned: c.plannedTerm === null ? null : t.planned(termLabel(c.plannedTerm)),
          offered: c.offered,
        })),
    })),
  }));
}
