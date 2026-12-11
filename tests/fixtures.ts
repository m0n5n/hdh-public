// 테스트에서 함께 쓰는 가상 학생과 도우미.
import limJson from '../src/data/scenarios/lim-gaon.json';
import choiJson from '../src/data/scenarios/choi-dami.json';
import hanJson from '../src/data/scenarios/han-daon.json';
import kimJson from '../src/data/scenarios/kim-sangsang.json';
import leeJson from '../src/data/scenarios/lee-saeroi.json';
import parkJson from '../src/data/scenarios/park-boan.json';
import ohJson from '../src/data/scenarios/oh-nuri.json';
import songJson from '../src/data/scenarios/song-bareum.json';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { StudentSchema, type CourseRecord, type Student } from '../src/lib/curriculum/schema';
import { RoadmapSchema, type Roadmap } from '../src/lib/roadmap';

export const cur = loadCurriculum();
export const kim = StudentSchema.parse(kimJson);
export const park = StudentSchema.parse(parkJson);
export const lee = StudentSchema.parse(leeJson);
export const han = StudentSchema.parse(hanJson);
export const choi = StudentSchema.parse(choiJson);
/** 가상 학생. 2021학번, 휴학 3년 뒤 복학, 이번 학기 21학점(학점이월), 제2트랙을 융합보안학과로 바꾸려는 학생 */
export const song = StudentSchema.parse(songJson);
/** 가상 학생. 융합보안학과(심화전공) 2023학번, 군휴학 뒤 복학, 이번 학기 확률 및 통계 재수강 */
export const oh = StudentSchema.parse(ohJson);
/** 가상 학생. 융합보안학과(심화전공) 2023학번, 휴학 1년 뒤 복학, 교양 20학점·비교과 310점 */
export const lim = StudentSchema.parse(limJson);

/** 기록을 더하거나 값을 바꾼 학생을 만든다. */
export function withStudent(base: Student, patch: Partial<Student> & { extraRecords?: CourseRecord[] }): Student {
  const { extraRecords = [], ...rest } = patch;
  return StudentSchema.parse({ ...base, ...rest, records: [...(rest.records ?? base.records), ...extraRecords] });
}

/** 학생의 지금 조합으로 빈 로드맵을 만든다. */
export function roadmapFor(s: Student, terms: Roadmap['terms'] = [], patch: Partial<Roadmap> = {}): Roadmap {
  return RoadmapSchema.parse({ id: 'r-test', title: '테스트 로드맵', program: s.program, slots: s.slots, additions: s.additions, terms, ...patch });
}

export const byCategoryText = (s: { byCategory: Record<string, { earned: number; required: number }> }) =>
  Object.fromEntries(Object.entries(s.byCategory).map(([k, v]) => [k, `${v.earned}/${v.required}`]));

/**
 * 경제 트랙 두 개(기업ㆍ경제분석 + 경제금융투자)를 듣는 학생. 한다온을 컴퓨터공학부로 바꾸기 전의 전공 기록이고, 교양·일반선택 기록은 한다온 그대로다.
 * 제2트랙 전공필수 일곱 과목 가운데 거시경제학·금융통계학·노동경제학을 제1트랙 학점으로 들어, 옮기지 않으면 제2트랙 필수 3학점을 채울 수 없는 경우를 확인한다.
 */
export const econ = withStudent(han, {
  affiliation: '사회과학부',
  slots: { primary: 'track-biz-econ', secondary: 'track-econ-fin' },
  records: [
    ...han.records.filter((r) => r.area === 'liberal' || r.area === 'free'),
    { term: '2023-1', code: 'CTS0013', grade: 'B+', area: 'primary' },
    { term: '2023-1', code: 'CTS0016', grade: 'A0', area: 'secondary' },
    { term: '2023-2', code: 'R013012', grade: 'B0', area: 'primary' },
    { term: '2023-2', code: 'M020022', grade: 'B+', area: 'primary' },
    { term: '2025-1', code: 'R013013', grade: 'B+', area: 'primary' },
    { term: '2025-1', code: 'R01F001', grade: 'A0', area: 'primary' },
    { term: '2025-1', code: 'R01F003', grade: 'A0', area: 'secondary' },
    { term: '2025-2', code: 'R01F002', grade: 'A0', area: 'primary' },
    { term: '2025-2', code: 'R01F004', grade: 'B+', area: 'secondary' },
    { term: '2025-2', code: 'R013014', grade: 'A0', area: 'primary' },
  ],
});
