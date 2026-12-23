// 운영 대시보드에 보일 "가상 학생 60명"의 과목별 계획 인원(AL-4). 화면은 이 결과를 저장한 src/data/dummy/demand.json만 읽는다(npm run dummy:demand -- --write).
// 전체 더미 60명은 트랙·학과 전체에 흩어져 과목마다 1~3명뿐이라, 같은 생성기로 세 학부(과)에 모은 60명을 따로 만들어 센다. 로드맵은 체험 학생과 같은 방법(이번 학기 수강 중 + 자동 배치).
import type { Curriculum } from '../curriculum/load';
import { referenceRoadmap } from '../change';
import { draftPlan, RoadmapSchema, withInProgress } from '../roadmap';
import { generateDummyStudents } from '../school/dummyGen';
import { timetableData } from '../timetable';
import { courseDemand, guardGroups, type DemandPlan, type DemandResult } from './index';

export const DEMAND_SAMPLE = {
  count: 60,
  seed: 20261223,
  upcomingTerm: '2026-2',
  years: [2022, 2026] as [number, number],
  affiliations: ['컴퓨터공학부', '글로벌패션산업학부', '융합보안학과'],
  term: { year: 2027, semester: 1 as const },
};

export interface DemandFile {
  _dummy: true;
  _note: string;
  count: number;
  seed: number;
  term: string;
  /** 분반 수를 센 학교 시간표(지난해 같은 학기) */
  timetable: string;
  affiliations: string[];
  groups: { affiliation: string | null; count: number; result: DemandResult }[];
}

export function samplePlans(cur: Curriculum): DemandPlan[] {
  const { affiliations, count, seed, upcomingTerm, years } = DEMAND_SAMPLE;
  return generateDummyStudents(cur, { count, seed, upcomingTerm, years, affiliations }).map(({ student, enrolled }) => {
    const now = { term: student.completedTerms + 1, items: enrolled.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) };
    const later = draftPlan(withInProgress(student, enrolled, cur), cur).terms;
    const draft = RoadmapSchema.parse({ id: student.id, title: '가상', representative: true, program: student.program, slots: student.slots, additions: student.additions, terms: [now, ...later] });
    return { student, roadmap: referenceRoadmap(student, draft, cur).roadmap };
  });
}

export function buildDemandSample(cur: Curriculum): DemandFile {
  const plans = samplePlans(cur);
  const { term, affiliations, count, seed } = DEMAND_SAMPLE;
  const table = timetableData(term.semester);
  const sections = new Map(table.courses.map((c) => [c.code, c.sections.length]));
  const group = (affiliation: string | null) => {
    const mine = plans.filter((p) => !affiliation || p.student.affiliation === affiliation);
    return { affiliation, count: mine.length, result: courseDemand(mine, term, cur, (c) => sections.get(c) ?? null) };
  };
  const whole = group(null);
  const parts = affiliations.map(group);
  const safe = guardGroups(whole.result, parts.map((p) => p.result));
  return {
    _dummy: true,
    _note: '가상 학생 60명의 로드맵에서 센 과목별 계획 인원. 실제 학생이 아니다. scripts/dummy-demand.mts가 만든다. 손으로 고치지 않는다.',
    count,
    seed,
    term: `${term.year}-${term.semester}`,
    timetable: table.term,
    affiliations,
    groups: [whole, ...parts.map((p, i) => ({ ...p, result: safe[i] }))],
  };
}
