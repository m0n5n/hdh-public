// 트랙 조합에서 막 만든 4년 계획에 고른 진로를 잇는다(D-054): 진로와 이름이 맞는 비교과 · 소개 페이지의 자격증 준비 · 트랙선택 신청.
// 과목은 이미 진로에 가까운 전공선택을 먼저 놓았으므로(lib/pairs prefer) 건드리지 않는다. 졸업 판정이 나빠지면 활동을 놓지 않고 목표만 적는다.
import type { Student } from '../curriculum/schema';
import { addProgramToRoadmap, autoPlanActivities, checkRoadmap, type PlanItem, type Roadmap } from '../roadmap';
import { careerPackage, type Job, type PackageData } from './index';

/** 자격증 준비를 놓는 학기(HDH가 정한 값): 기사는 4학년부터 응시할 수 있어 4학년 1학기, 그 밖은 3학년 1학기 */
export const certPrepTerm = (name: string): number => (/기사$/.test(name) && !/산업기사$/.test(name) ? 7 : 5);
export const CERT_PREP_MAX = 2;
/** 학사일정의 트랙선택 신청은 1학년 5월 · 11월. 두 학기를 겪어 보고 고르게 11월(1학년 2학기)에 놓는다 */
const TRACK_SELECT_TERM = 2;

export interface StartPlanLabels {
  certPrep: (name: string) => string;
  trackSelect: string;
}

const put = (r: Roadmap, term: number, item: PlanItem): Roadmap => ({
  ...r,
  terms: (r.terms.some((t) => t.term === term) ? r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t)) : [...r.terms, { term, items: [item] }]).sort((a, b) => a.term - b.term),
});

/** 신입생의 새 계획에만 쓴다(마친 학기 0). 원본은 바꾸지 않는다 */
export function careerStartPlan(student: Student, roadmap: Roadmap, job: Job | null, data: PackageData, labels: StartPlanLabels): Roadmap {
  const { cur } = data;
  if (student.completedTerms > 0) return roadmap;
  let r = roadmap;
  if (job) {
    const pkg = careerPackage(job, student, roadmap, data);
    // 정해지지 않은 채 채워 둔 비교과를 비우고, 진로와 맞는 것부터 놓은 뒤 졸업 기준까지 다시 채운다
    r = { ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'activity' && i.status === 'planned')) })) };
    for (const p of pkg.programs) {
      const res = addProgramToRoadmap(r, student, cur, p.id, data.ex);
      if (res.ok) r = res.roadmap;
    }
    // 다른 트랙 · 학과의 행사는 넣지 않는다
    const own = [r.slots.primary, r.slots.secondary];
    const open = { ...data.ex, programs: data.ex.programs.filter((p) => p.units.length === 0 || p.units.some((u) => own.includes(u))) };
    r = autoPlanActivities(r, { ...student, targetJob: job.name }, cur, 'fill', open);
    for (const c of pkg.certs.filter((x) => x.route === 'exam').slice(0, CERT_PREP_MAX)) r = put(r, certPrepTerm(c.name), { kind: 'external', name: labels.certPrep(c.name), status: 'planned' });
  }
  const hasTrack = [r.slots.primary, r.slots.secondary].some((id) => !!id && cur.units.get(id)?.kind === 'track');
  if (hasTrack) r = put(r, TRACK_SELECT_TERM, { kind: 'program', name: labels.trackSelect, status: 'planned' });
  const before = checkRoadmap(student, roadmap, cur);
  const after = checkRoadmap(student, r, cur);
  return after.complete === before.complete && after.graduationTerm <= before.graduationTerm ? r : roadmap;
}
