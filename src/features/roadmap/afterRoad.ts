// "졸업하고 뭘 할까요?"(D-062): 취업 · 대학원 가운데 하나를 고르면 졸업 전에 할 일이 로드맵에 들어가고 졸업 뒤 5년이 이어진다.
// 글을 적는 칸(옛 졸업 후 5년)을 대신한다. 있는 자료만 쓴다: 학교 비교과(careerSteps), 소개 페이지의 자격증, 책자의 진출 분야, 학석사연계과정 규칙, 일반대학원 학과 이름.
// 회사 이름 · 연봉 · 합격 확률은 만들지 않는다. 규칙을 어느 학기에 놓을지는 HDH가 정한 값(careerSteps.ts, 연계과정은 학교의 지원 학기).
import { afterRoad as t } from '../../content/afterRoad';
import { careerGoal } from '../../content/careerGoal';
import { CAREER_STEPS, certPrepTerm } from '../../lib/career/careerSteps';
import type { CareerPackage, PackageData } from '../../lib/career';
import type { Student } from '../../lib/curriculum/schema';
import { gradeOf, isEligible } from '../../lib/extracurricular';
import { combinedRules, graduateCoursesOf, nearDepartments, newGraduateItem, truncateGpa, type TrackEligibility } from '../../lib/grad';
import { calendarOf, type PlanItem, type Roadmap } from '../../lib/roadmap';
import type { RoadId } from './roads';

export interface RoadStep {
  term: number;
  name: string;
  /** 까닭이나 조건 한 줄 */
  note: string;
  state: 'done' | 'have' | 'new';
  /** 로드맵에 넣을 항목(이미 있으면 null) */
  item: PlanItem | null;
}
export interface RoadLine {
  year: number;
  text: string;
  from: string;
}
export interface RoadView {
  id: RoadId;
  steps: RoadStep[];
  lines: RoadLine[];
  /** 새로 넣을 것의 수 */
  fresh: number;
  /** 다른 길에서 넣었던 것 가운데 이 길로 바꾸면 빠지는 항목("학기:순서") */
  drops: { key: string; name: string }[];
  /** 일반 입학으로 준비하는 까닭(대학원) */
  why: string | null;
  /** 이 길을 골랐고 지금 자료와 같다 */
  chosen: boolean;
}

export interface RoadInput {
  student: Student;
  roadmap: Roadmap;
  goal: string | null;
  pkg: CareerPackage | null;
  data: PackageData;
  /** 학석사연계과정 자격(features/grad gradEligibility) */
  tracks: readonly TrackEligibility[];
}

/** 직접 할 일의 이름이 바뀌지 않게 한 곳(careerGoal.finalYear)에서 읽는다 */
const OWN = careerGoal.finalYear;
const LAST = 8;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const shortName = (name: string) => name.replace(/^20\d\d(년)?\s*(\d학기\s+)?/, '') || name;
const gpa = (n: number) => n.toFixed(2).replace(/0$/, '');

interface Found {
  term: number;
  index: number;
  item: PlanItem;
}
const find = (r: Roadmap, hit: (i: PlanItem) => boolean): Found | null => {
  for (const x of r.terms) for (const [index, item] of x.items.entries()) if (!(item.kind !== 'credits' && item.status === 'dropped') && hit(item)) return { term: x.term, index, item };
  return null;
};
const isApply = (i: PlanItem) => i.kind === 'program' && i.name.startsWith('학석사연계과정');
const named = (name: string) => (i: PlanItem) => i.kind === 'external' && norm(i.name) === norm(name);

/** 이미 있으면 그 학기에, 없으면 정한 학기(지났으면 지금 학기)에 */
function step(found: Found | null, term: number, name: string, note: string, item: PlanItem): RoadStep {
  if (!found) return { term, name, note, state: 'new', item };
  const done = found.item.kind !== 'credits' && found.item.status === 'done';
  return { term: found.term, name, note, state: done ? 'done' : 'have', item: null };
}

function jobSteps({ student, roadmap, pkg, data }: RoadInput, now: number): RoadStep[] {
  const out: RoadStep[] = [];
  for (const s of CAREER_STEPS.filter((x) => x.term >= 5)) {
    const p = data.ex.byId.get(s.programId);
    if (!p) continue;
    const found = find(roadmap, (i) => i.kind === 'activity' && i.programId === p.id);
    const term = [s.term, s.term + 1, s.term - 1].find((x) => x >= now && x <= Math.max(LAST, now) && isEligible(p, calendarOf(student, x).semester, gradeOf(x)));
    if (!found && !term) continue;
    out.push(step(found, term ?? now, shortName(p.name), t.job.from.school, { kind: 'activity', name: p.name, points: p.points, programId: p.id, status: 'planned' }));
  }
  const cert = pkg?.certs.find((c) => c.route === 'exam');
  if (cert) {
    const found = find(roadmap, (i) => i.kind === 'external' && norm(i.name).includes(norm(cert.name)));
    out.push(step(found, Math.max(now, certPrepTerm(cert.name)), t.job.cert(cert.name), t.job.from.cert, { kind: 'external', name: careerGoal.certPrep(cert.name), status: 'planned' }));
  }
  for (const x of OWN) out.push(step(find(roadmap, named(x.name)), Math.max(now, x.term), x.name, t.job.from.hdh, { kind: 'external', name: x.name, status: 'planned' }));
  return out;
}

const USABLE = ['now', 'on-track', 'check'];
/** 지원할 과정: 학교가 정한 지원 학기가 남아 있고 지금 기준으로 막히지 않은 것. 졸업을 한 학기 당기는 조기트랙은 맨 나중에 본다 */
const trackFor = (tracks: readonly TrackEligibility[]): TrackEligibility | null => ['regular2', 'regular1', 'early'].map((id) => tracks.find((x) => x.track.id === id)).find((x) => x && USABLE.includes(x.overall)) ?? null;

function gradSteps({ roadmap, tracks }: RoadInput, now: number): { steps: RoadStep[]; why: string | null } {
  const best = trackFor(tracks);
  const applied = find(roadmap, isApply);
  if (best || applied) {
    const track = best?.track ?? tracks[0].track;
    const at = applied?.term ?? track.applyTerm;
    const score = best?.gpa.now ?? null;
    const steps = [
      step(applied, at, applied && applied.item.kind === 'program' ? applied.item.name : t.grad.apply(track.name), t.grad.applyGpa(gpa(track.applyGpa), score === null ? null : truncateGpa(score).toFixed(2), best?.overall === 'now'), { kind: 'program', name: t.grad.apply(track.name), link: combinedRules().url, status: 'planned' }),
    ];
    // 재학 중 대학원 과목 2과목 6학점: 지원한 다음 학기부터 졸업 학기까지
    const target = graduateCoursesOf(roadmap).target.courses;
    const have = roadmap.terms.flatMap((x) => x.items.flatMap((item, index) => (item.kind === 'custom' && item.graduate && item.status !== 'dropped' ? [{ term: x.term, index, item }] : [])));
    let plan = roadmap;
    for (let i = 0; i < target; i++) {
      const term = Math.max(now, Math.min(track.finishWithin, at + 1 + i));
      const item = newGraduateItem(plan, term, { name: t.grad.course, credits: 3 });
      if (!have[i]) plan = put(plan, term, item);
      steps.push(step(have[i] ?? null, term, t.grad.course, t.grad.courseNote, item));
    }
    return { steps, why: null };
  }
  const first = tracks.find((x) => x.overall === 'blocked') ?? tracks.find((x) => x.overall === 'short') ?? tracks[0];
  const reason = first?.overall === 'blocked' ? t.grad.why.blocked : first?.overall === 'short' ? t.grad.why.short : t.grad.why.missed;
  const rows = [
    { term: 7, name: t.grad.pick },
    { term: 8, name: t.grad.submit },
  ];
  return { steps: rows.map((x) => step(find(roadmap, named(x.name)), Math.max(now, x.term), x.name, t.job.from.hdh, { kind: 'external', name: x.name, status: 'planned' })), why: reason };
}

function jobLines({ goal, pkg, roadmap, data }: RoadInput, steps: readonly RoadStep[]): RoadLine[] {
  const out: RoadLine[] = [];
  // 두 전공의 진출 분야를 둘씩: 책자가 이 목표를 소개한 전공, 없으면 내 전공 둘
  const mine = [roadmap.slots.primary, roadmap.slots.secondary].flatMap((id) => (id ? [data.careers?.byUnit.get(id)] : [])).flatMap((x) => (x && x.workplaces.length > 0 ? [{ page: x.page, names: x.workplaces }] : []));
  const w = (pkg?.workplaces.length ? pkg.workplaces : mine).slice(0, 2);
  out.push(w.length > 0 ? { year: 1, text: t.job.start([...new Set(w.flatMap((x) => x.names.slice(0, 2)))]), from: t.job.startFrom(w.map((x) => x.page)) } : { year: 1, text: t.job.startAny(goal), from: t.job.from.hdh });
  // 졸업 전에 준비하지 않는 다음 자격증
  const next = pkg?.certs.find((c) => c.route === 'exam' && !steps.some((s) => s.name === t.job.cert(c.name)) && !find(roadmap, (i) => i.kind === 'external' && norm(i.name).includes(norm(c.name))));
  if (next) out.push({ year: 2, text: t.job.cert(next.name), from: t.job.from.cert });
  const g = pkg?.grad[0];
  if (g) out.push({ year: 3, text: t.job.study(g.name), from: t.job.studyFrom });
  if (goal) out.push({ year: 5, text: t.goalLine(goal), from: t.goalFrom });
  return out;
}

function gradLines({ goal, roadmap }: RoadInput): RoadLine[] {
  const near = nearDepartments([roadmap.slots.primary, roadmap.slots.secondary, roadmap.slots.minor, ...roadmap.additions.map((a) => a.unit)]).map((d) => d.name);
  return [
    { year: 1, text: t.grad.master(near), from: t.grad.masterFrom },
    { year: 2, text: t.grad.finish, from: t.grad.finishFrom },
    ...(goal ? [{ year: 3, text: t.grad.then(goal), from: t.goalFrom }, { year: 5, text: t.goalLine(goal), from: t.goalFrom }] : []),
  ];
}

/** 다른 길을 고르며 넣었던 직접 할 일(비교과와 자격증은 어느 길에서나 쓸모가 있어 둔다) */
function dropsOf(roadmap: Roadmap, id: RoadId): RoadView['drops'] {
  if (!roadmap.afterRoad || roadmap.afterRoad === id) return [];
  const own = id === 'grad' ? OWN.map((x) => x.name) : [t.grad.pick, t.grad.submit];
  const mine = (i: PlanItem) => (id === 'job' && (isApply(i) || (i.kind === 'custom' && !!i.graduate))) || own.some((n) => named(n)(i));
  return roadmap.terms.flatMap((x) => x.items.flatMap((i, index) => (i.kind !== 'credits' && i.kind !== 'course' && i.status === 'planned' && mine(i) ? [{ key: `${x.term}:${index}`, name: i.name }] : [])));
}

export function buildRoad(id: RoadId, input: RoadInput): RoadView {
  const { student, roadmap } = input;
  const now = student.completedTerms + 1;
  const { steps, why } = id === 'job' ? { steps: jobSteps(input, now), why: null } : gradSteps(input, now);
  steps.sort((a, b) => a.term - b.term);
  const lines = id === 'job' ? jobLines(input, steps) : gradLines(input);
  const fresh = steps.filter((s) => s.state === 'new').length;
  const same = JSON.stringify(roadmap.afterGraduation.map((a) => [a.year, a.text])) === JSON.stringify(lines.map((l) => [l.year, l.text]));
  return { id, steps, lines, fresh, drops: dropsOf(roadmap, id), why, chosen: roadmap.afterRoad === id && same && fresh === 0 };
}

const put = (r: Roadmap, term: number, item: PlanItem): Roadmap => ({
  ...r,
  terms: (r.terms.some((x) => x.term === term) ? r.terms.map((x) => (x.term === term ? { ...x, items: [...x.items, item] } : x)) : [...r.terms, { term, items: [item] }]).sort((a, b) => a.term - b.term),
});

/** 고른 길을 로드맵에 넣는다: 다른 길의 할 일을 빼고, 없는 준비를 그 학기에 넣고, 졸업 뒤 5년을 바꾼다. 원본은 바꾸지 않는다 */
export function takeRoad(roadmap: Roadmap, view: RoadView): Roadmap {
  const gone = new Set(view.drops.map((d) => d.key));
  let r: Roadmap = { ...roadmap, terms: roadmap.terms.map((x) => ({ ...x, items: x.items.filter((_, i) => !gone.has(`${x.term}:${i}`)) })) };
  for (const s of view.steps) if (s.item) r = put(r, s.term, s.item);
  return { ...r, afterRoad: view.id, afterFor: undefined, afterGraduation: view.lines.map(({ year, text }) => ({ year, text })) };
}
