// 생성해 둔 더미 학생(src/data/dummy/students.json, npm run dummy:generate). 모두 가상 값이고 _dummy: true.
// index.ts로 내보내지 않는다: 이 파일을 가져오는 화면(운영자 통계 체험)만 더미 JSON을 번들에 싣는다.
import studentsJson from '../../data/dummy/students.json';
import { StudentSchema } from '../curriculum/schema';
import type { DummyRecord } from './dummy';
import { createDummySource } from './dummy';

interface DummyFile {
  _dummy: true;
  _note: string;
  seed: number;
  upcomingTerm: string;
  count: number;
  students: { _dummy: true; student: unknown; enrolled: DummyRecord['enrolled'] }[];
}
const file = studentsJson as unknown as DummyFile;

let cached: DummyRecord[] | null = null;
export function loadDummyRecords(): DummyRecord[] {
  cached ??= file.students.map((r) => ({ _dummy: true as const, student: StudentSchema.parse(r.student), enrolled: r.enrolled }));
  return cached;
}
export const DUMMY_META = { seed: file.seed, upcomingTerm: file.upcomingTerm, count: file.count } as const;
export const createGeneratedDummySource = () => createDummySource(loadDummyRecords());
