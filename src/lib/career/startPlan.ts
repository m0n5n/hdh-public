// 트랙 조합에서 막 만든 4년 계획에 고른 진로를 잇는다(D-054): 진로와 이름이 맞는 비교과 · 소개 페이지의 자격증 준비 · 트랙선택 신청.
// 전공 과목은 이미 진로에 가까운 전공선택을 먼저 놓았으므로(lib/pairs prefer) 건드리지 않고, 남은 목표 과목만 빈 일반선택 칸에 놓는다(D-056). 졸업 판정이 나빠지면 활동을 놓지 않고 목표만 적는다.
import type { Student } from '../curriculum/schema';
import { fillFreeSlot, addProgramToRoadmap, autoPlanActivities, checkRoadmap, type PlanItem, type Roadmap } from '../roadmap';
import { gradeOf, isEligible } from '../extracurricular';
import { calendarOf } from '../roadmap';
import { CAREER_STEPS, certPrepTerm } from './careerSteps';
import { careerPackage, type Job, type PackageData } from './index';
import { isForUnits } from './programFit';

export const CERT_PREP_MAX = 2;
/** 학사일정의 트랙선택 신청은 1학년 5월 · 11월. 두 학기를 겪어 보고 고르게 11월(1학년 2학기)에 놓는다 */
const TRACK_SELECT_TERM = 2;

export interface StartPlanLabels {
  certPrep: (name: string) => string;
  trackSelect: string;
  /** 4학년에 직접 할 일(학기 → 이름) */
  finalYear: readonly { term: number; name: string }[];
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
    // 전공을 다 채우고 남은 목표 과목은 비어 있는 일반선택 칸에 놓는다(총학점은 그대로). 최근 열리지 않은 과목은 저절로 넣지 않는다
    for (const c of pkg.courses) if (!c.passed && !c.planned && !cur.catalog.get(c.code)?.recentOffering) r = fillFreeSlot(student, r, c.code, cur)?.roadmap ?? r;
    // 정해지지 않은 채 채워 둔 비교과를 비우고, 진로와 맞는 것부터 놓은 뒤 졸업 기준까지 다시 채운다
    r = { ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'activity' && i.status === 'planned')) })) };
    // 진로 탐색 → 현직자 → 이력서 → 취업캠프: 학교 비교과를 학년 차례로(열리는 학기가 아니면 다음 학기)
    for (const step of CAREER_STEPS) {
      const p = data.ex.byId.get(step.programId);
      const term = p && [step.term, step.term + 1, step.term - 1].find((t) => t >= 1 && t <= 8 && isEligible(p, calendarOf(student, t).semester, gradeOf(t)));
      if (p && term) r = put(r, term, { kind: 'activity', name: p.name, points: p.points, programId: p.id, status: 'planned' });
    }
    for (const p of pkg.programs) {
      const res = addProgramToRoadmap(r, student, cur, p.id, data.ex);
      if (res.ok) r = res.roadmap;
    }
    // 다른 전공 · 단과대학의 행사는 넣지 않는다
    const own = [r.slots.primary, r.slots.secondary].filter((id): id is string => !!id);
    const open = { ...data.ex, programs: data.ex.programs.filter((p) => isForUnits(p, own)) };
    r = autoPlanActivities(r, { ...student, targetJob: job.name }, cur, 'fill', open);
    // 저절로 놓는 자격증은 내 전공 소개에 적힌 것만. 다른 전공 소개에서 찾은 것은 목표 화면에서 보고 직접 담는다
    for (const c of pkg.certs.filter((x) => x.route === 'exam' && !x.elsewhere).slice(0, CERT_PREP_MAX)) r = put(r, certPrepTerm(c.name), { kind: 'external', name: labels.certPrep(c.name), status: 'planned' });
  }
  if (job) for (const x of labels.finalYear) r = put(r, x.term, { kind: 'external', name: x.name, status: 'planned' });
  const hasTrack = [r.slots.primary, r.slots.secondary].some((id) => !!id && cur.units.get(id)?.kind === 'track');
  if (hasTrack) r = put(r, TRACK_SELECT_TERM, { kind: 'program', name: labels.trackSelect, status: 'planned' });
  const before = checkRoadmap(student, roadmap, cur);
  const after = checkRoadmap(student, r, cur);
  return after.complete === before.complete && after.graduationTerm <= before.graduationTerm ? r : roadmap;
}
