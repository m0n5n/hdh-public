// 들은 과목 고치기(결정 78): 학기를 옮기거나 빼거나 더한 뒤 다닌 학기 수 · 첫 학기 · 휴학을 성적표를 읽을 때와 같은 규칙으로 다시 센다.
import { StudentSchema, type CourseRecord, type Student } from '../curriculum/schema';

const ord = (t: string): number => Number(t.slice(0, 4)) * 2 + Number(t.slice(5)) - 1;
const key = (o: number): string => `${Math.floor(o / 2)}-${(o % 2) + 1}`;

/** 고를 수 있는 학기: 입학한 해 1학기(더 앞의 기록이 있으면 그 학기)부터 지금 학기까지 */
export function semesterKeys(student: Pick<Student, 'admissionYear' | 'records'>, now: string): string[] {
  const from = Math.min(student.admissionYear * 2, ...student.records.map((r) => ord(r.term)));
  return Array.from({ length: Math.max(1, ord(now) - from + 1) }, (_, i) => key(from + i));
}

/** 쉰 학기로 적힌 학기들 */
const leaveKeys = (s: Pick<Student, 'pastLeaves'>): Set<string> => new Set((s.pastLeaves ?? []).flatMap((l) => Array.from({ length: l.terms }, (_, i) => key(ord(l.from) + i))));

export function rebuildStudent(student: Student, records: CourseRecord[], customRecords: Student['customRecords'] = student.customRecords): Student {
  // 계절학기만 들은 휴학 학기는 다닌 학기로 세지 않는다. 고치면서 새로 과목이 들어온 학기는 다닌 학기다
  const before = new Set(student.records.map((r) => r.term));
  const off = new Set([...leaveKeys(student)].filter((k) => before.has(k)));
  const attended = [...new Set(records.filter((r) => !r.season).map((r) => r.term))].filter((k) => !off.has(k)).sort((a, b) => ord(a) - ord(b));
  const gaps = attended.slice(1).flatMap((t, i) => {
    const n = ord(t) - ord(attended[i]) - 1;
    return n > 0 ? [{ from: key(ord(attended[i]) + 1), terms: Math.min(12, n), kind: 'general' as const }] : [];
  });
  // 이미 적어 둔 휴학의 종류(군 휴학 등)는 같은 자리면 지킨다
  const kindOf = (from: string) => student.pastLeaves?.find((l) => l.from === from)?.kind;
  return StudentSchema.parse({
    ...student,
    records,
    customRecords,
    completedTerms: Math.min(12, attended.length),
    entrySemester: attended[0]?.endsWith('-2') ? 2 : 1,
    pastLeaves: gaps.length > 0 ? gaps.map((g) => ({ ...g, kind: kindOf(g.from) ?? g.kind })) : undefined,
  });
}
