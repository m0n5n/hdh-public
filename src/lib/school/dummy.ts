// dummy 구현: 더미 학생 생성기(scripts/dummy-students.mts, S-2)가 만든 학생. 모든 값이 가상이고 _dummy 표시가 있다.
// 체험 학생 목록에는 넣지 않는다. 운영자 통계 체험과 성능 시험에만 쓴다.
import { StudentSchema, type Student } from '../curriculum/schema';
import type { EnrollmentEntry, SchoolDataSource } from './ports';
import { createRosterSource } from './roster';

/** 더미 학생 한 명(생성기 출력의 한 줄). student는 학생 스키마 그대로, enrolled는 이번 학기 수강 과목 */
export interface DummyRecord {
  _dummy: true;
  student: Student;
  enrolled: EnrollmentEntry[];
}

export function createDummySource(records: readonly DummyRecord[]): SchoolDataSource {
  const students: Record<string, Student> = {};
  const enrollments: Record<string, EnrollmentEntry[]> = {};
  for (const r of records) {
    if (r._dummy !== true) throw new Error('더미 표시(_dummy: true)가 없는 학생은 dummy 구현에 넣지 않는다');
    const s = StudentSchema.parse(r.student);
    students[s.id] = s;
    enrollments[s.id] = r.enrolled;
  }
  return createRosterSource('dummy', { students, enrollments });
}
