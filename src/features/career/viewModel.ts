// 진로 목표 패키지(/career) 화면 값. 고르기와 배치는 lib/career가 하고, 여기서는 문장만 만든다.
import { careerGoal } from '../../content/careerGoal';
import { ko } from '../../content/ko';
import type { CareerPackage, MatchReason, PackagePlan, Placement } from '../../lib/career';
import type { Student } from '../../lib/curriculum/schema';
import { calendarLabel, calendarOf, withCombination, type Roadmap } from '../../lib/roadmap';

const c = ko.careerPack;
/** 수업 스타일 태그 이름(수업 스타일 화면과 같은 글자) */
const TAG_NAME: Record<string, string> = ko.courseStyle.tag as unknown as Record<string, string>;

export interface CareerItem {
  key: string;
  name: string;
  sub: string;
  /** 들었어요·로드맵에 있어요·완료 */
  mark: string | null;
}
export interface CareerViewModel {
  badge: string;
  badgeNote: string;
  lead: string;
  keywords: string;
  careers: { unitName: string; lines: string[]; source: string }[];
  courses: CareerItem[];
  certs: CareerItem[];
  /** 자격증이 어디서 왔는지: 내 조합의 소개 페이지, 또는 다른 전공의 소개 페이지 */
  certsSub: string;
  /** 맞는 자격증이 없을 때의 한 줄 */
  certsEmpty: string;
  programs: CareerItem[];
  operated: CareerItem[];
  grad: CareerItem[];
}

const reasonText = (r: MatchReason): string => (r.kind === 'name' ? c.matchName(r.keyword) : r.kind === 'tag' ? c.matchTag(TAG_NAME[r.tag] ?? r.tag) : r.unitName);

export function buildCareerViewModel(pkg: CareerPackage): CareerViewModel {
  const count = pkg.courses.length + pkg.certs.length + pkg.programs.length + pkg.grad.length;
  return {
    badge: c.badge,
    badgeNote: c.badgeNote,
    lead: count > 0 ? c.lead(pkg.job.name, count) : c.leadEmpty(pkg.job.name),
    keywords: c.keywords(pkg.job.keywords),
    careers: pkg.careers,
    courses: pkg.courses.map((x) => ({ key: x.code, name: x.name, sub: [x.unitName, x.reasons.map(reasonText).join(', ')].filter(Boolean).join(' · '), mark: x.passed ? c.passed : x.planned ? c.inPlan : null })),
    certs: pkg.certs.map((x) => ({ key: x.id, name: x.name, sub: x.elsewhere ? careerGoal.certListed(x.listedBy) : x.listedBy.length > 0 ? x.listedBy.join(', ') : ko.careerPack.certOwn, mark: null })),
    certsSub: pkg.certs.some((x) => x.elsewhere) ? careerGoal.certsOther : careerGoal.certsSub,
    certsEmpty: pkg.listedCerts.length > 0 ? careerGoal.certsListed(pkg.listedCerts) : careerGoal.certsEmpty,
    programs: pkg.programs.map((x) => ({ key: x.id, name: x.name, sub: `${x.points}점 · ${x.reasons.map(reasonText).join(', ')}`, mark: x.done ? c.passed : null })),
    operated: pkg.operated.map((x) => ({ key: x.id, name: x.name, sub: x.points === null ? x.term : `${x.term} · ${x.points}점`, mark: null })),
    grad: pkg.grad.map((g) => ({ key: g.id, name: g.name, sub: g.field, mark: null })),
  };
}

/** 미리보기 한 줄 */
export interface PreviewLine {
  text: string;
  placed: boolean;
  notes: string[];
}

export function buildPreview(plan: PackagePlan, student: Student, roadmap: Pick<Roadmap, 'program' | 'slots' | 'additions' | 'leaves'>): { lines: PreviewLine[]; added: number; empty: boolean } {
  const s = withCombination(student, roadmap);
  const tn = (t: number) => ko.nav.termText(calendarLabel(calendarOf(s, t)));
  const line = (p: Placement): PreviewLine => {
    if (p.kind === 'course') return p.term === null ? { text: c.placeCourseNone(p.name), placed: false, notes: [] } : { text: c.placeCourse(p.name, tn(p.term)), placed: true, notes: [] };
    if (p.kind === 'program') return p.term === null ? { text: c.placeProgramNone(p.name), placed: false, notes: [] } : { text: c.placeProgram(p.name, tn(p.term), p.points), placed: true, notes: [] };
    if (p.kind === 'prep') return { text: careerGoal.placePrep(p.name, tn(p.term)), placed: true, notes: [] };
    if (p.kind === 'drop') return { text: careerGoal.placeDrop(p.name, tn(p.term)), placed: true, notes: [] };
    if (p.term === null || !p.round || !p.examDate) return { text: c.placeCertNone(p.name), placed: false, notes: [] };
    const notes = p.conflicts.filter((k) => k.kind === 'exam-period').map((k) => (k.kind === 'exam-period' ? c.certConflict(k.period === 'midterm' ? c.midterm : c.final) : ''));
    if (p.alternative) notes.push(c.certAlternative(p.alternative.round, p.alternative.examDate));
    return { text: c.placeCert(p.name, p.round, p.examDate, tn(p.term)), placed: true, notes };
  };
  const lines = plan.placements.map(line);
  return { lines, added: plan.added, empty: plan.placements.length === 0 };
}
