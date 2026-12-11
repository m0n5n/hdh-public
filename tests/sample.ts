// 예시 교육과정(tests/sample)으로 만든 테스트용 값.
// 학교 실제 과목표에는 선수과목, 학번별로 다른 판, 폐지·대체 과목이 아직 없다. 그 규칙들의 계산은 이 예시 교육과정으로 검증한다.
// 예시 교육과정은 실제 과목표를 넣기 전(2026-11-26)의 가상 과목 구성 그대로이고, 화면과 배포에는 쓰이지 않는다.
// 학교 공통 규칙 가운데 programs, change-rules는 저장소의 실제 파일을 그대로 쓴다. common은 가상 교양 과목(GE…)에 맞춘 예전 판(tests/sample/common.json)이다.
import changeRulesJson from '../src/data/curriculum/change-rules.json';
import programsJson from '../src/data/curriculum/programs.json';
import { parseCurriculum } from '../src/lib/curriculum/load';
import { StudentSchema, type CourseRecord, type Student } from '../src/lib/curriculum/schema';
import { RoadmapSchema, SharedRoadmapsSchema, type Roadmap } from '../src/lib/roadmap';
import catalogJson from './sample/catalog.json';
import commonJson from './sample/common.json';
import sharedJson from './sample/shared.json';
import hanJson from './sample/students/han-daon.json';
import kimJson from './sample/students/kim-sangsang.json';
import leeJson from './sample/students/lee-saeroi.json';
import parkJson from './sample/students/park-boan.json';
import substitutionsJson from './sample/substitutions.json';
import deptConvergenceSecurity from './sample/units/dept-convergence-security.json';
import mdAi from './sample/units/md-ai.json';
import mdPrivacy from './sample/units/md-privacy.json';
import trackBigdata from './sample/units/track-bigdata.json';
import trackBizEcon from './sample/units/track-biz-econ.json';
import trackEconFin from './sample/units/track-econ-fin.json';

export const raw = {
  catalog: catalogJson,
  common: commonJson,
  programs: programsJson,
  substitutions: substitutionsJson,
  changeRules: changeRulesJson,
  units: {
    'dept-convergence-security.json': deptConvergenceSecurity,
    'md-ai.json': mdAi,
    'md-privacy.json': mdPrivacy,
    'track-bigdata.json': trackBigdata,
    'track-biz-econ.json': trackBizEcon,
    'track-econ-fin.json': trackEconFin,
  },
};
export const cur = parseCurriculum(raw);
export const kim = StudentSchema.parse(kimJson);
export const park = StudentSchema.parse(parkJson);
export const lee = StudentSchema.parse(leeJson);
export const han = StudentSchema.parse(hanJson);
export const shared = SharedRoadmapsSchema.parse(sharedJson).items;

/** 기록을 더하거나 값을 바꾼 학생을 만든다. */
export function withStudent(base: Student, patch: Partial<Student> & { extraRecords?: CourseRecord[] }): Student {
  const { extraRecords = [], ...rest } = patch;
  return StudentSchema.parse({ ...base, ...rest, records: [...(rest.records ?? base.records), ...extraRecords] });
}

/** 학생의 지금 조합으로 빈 로드맵을 만든다. */
export function roadmapFor(s: Student, terms: Roadmap['terms'] = [], patch: Partial<Roadmap> = {}): Roadmap {
  return RoadmapSchema.parse({ id: 'r-test', title: '테스트 로드맵', program: s.program, slots: s.slots, additions: s.additions, terms, ...patch });
}
