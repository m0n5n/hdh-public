// 운영 대시보드 맨 위 "계획한 학생이 많은 과목"(AL-4)의 화면 값과 CSV. 숫자는 lib/demand가 센 것(src/data/dummy/demand.json), 문장은 content/ko.ts.
// 예측이 아니라 로드맵에 넣은 계획을 센 값이다. 5명 미만은 값 대신 "5명 미만"으로만 적는다.
import type { Curriculum } from '../../lib/curriculum/load';
import type { SafeCount } from '../../lib/demand';
import type { DemandFile } from '../../lib/demand/sample';
import { ko } from '../../content/ko';

const d = ko.adminDemand;
export const DEMAND_TOP = 10;

export interface DemandRow {
  code: string;
  name: string;
  planned: string;
  required: string;
  delayed: string;
  sections: string;
  perSection: string;
}
export interface DemandView {
  title: string;
  basis: string;
  filters: { id: string; label: string }[];
  rows: DemandRow[];
  /** 줄로 보이지 않은 5명 미만 과목 */
  hidden: string | null;
  csvName: string;
  csv: string;
}
const count = (c: SafeCount) => (c.hidden ? (c.derived ? d.masked : d.under) : d.people(c.value));
/** CSV 칸: 쉼표·따옴표·줄바꿈은 따옴표로 감싸고, 수식으로 읽힐 글자로 시작하면 작은따옴표를 붙인다 */
const cell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export function buildDemandView(file: DemandFile, affiliation: string, cur: Curriculum): DemandView {
  const group = file.groups.find((g) => (g.affiliation ?? '') === affiliation) ?? file.groups[0];
  const all = group.result.courses.map((c): DemandRow => ({
    code: c.code,
    name: cur.catalog.get(c.code)?.name ?? c.code,
    planned: d.people(c.planned),
    required: count(c.required),
    delayed: count(c.delayed),
    sections: c.sections === null ? d.noSections : d.sections(c.sections),
    perSection: c.perSection === null ? '-' : d.people(c.perSection),
  }));
  const head = [d.columns.code, d.columns.name, d.columns.planned, d.columns.required, d.columns.delayed, d.columns.sections(file.timetable), d.columns.perSection];
  return {
    title: d.title(file.term),
    basis: d.basis(file.count, group.affiliation, group.count),
    filters: file.groups.map((g) => ({ id: g.affiliation ?? '', label: g.affiliation ?? d.all })),
    rows: all.slice(0, DEMAND_TOP),
    hidden: group.result.hiddenCourses > 0 ? d.hidden(group.result.hiddenCourses) : null,
    csvName: `hdh-demand-${file.term}.csv`,
    csv: [[d.csvNote(file.count)], head, ...all.map((r) => [r.code, r.name, r.planned, r.required, r.delayed, r.sections, r.perSection])].map((r) => r.map(cell).join(',')).join('\n'),
  };
}
