// 전공 설계(/design) 화면 값(#75): 학과 소속 학생이 학과 전공을 이수하는 세 가지 방식(심화전공 / 학과 전공 + 부전공 / 학과 전공 + 제2전공)을
// 계산 엔진(assess)으로 센 값. 화면 컴포넌트는 그리기만 한다. 학과 소속이 아니면 계산하지 않는다(트랙제 학생은 안내문만 본다).
// 트랙 추천(/explore) 화면 값(AL-1): 점수와 근거는 lib/recommend가 세고, 여기서는 순서대로 줄과 문장을 만든다.
// 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { majors } from '../../content/majors';
import { roadmapGoal } from '../../lib/career';
import { changeTargets } from '../../lib/change';
import { openMajorEntries, type Directory } from '../../lib/curriculum/directory';
import { BundleError, matchInVersion, nearestUnitVersion, type Curriculum } from '../../lib/curriculum/load';
import type { Student, Unit } from '../../lib/curriculum/schema';
import { applyChange, assess, hasPassed, passedCodes, type Assessment, type Change } from '../../lib/engine';
import { itemRatios, partnerFits, rankTracks, REC_KEYS, recommendTracks, type PartnerFit, type RecKey, type Recommendation, type RecWeights, type TrackCandidate } from '../../lib/recommend';
import { graduationCalendar, inProgressOf, withCombination, type Roadmap } from '../../lib/roadmap';
import { courseName, unitName } from '../names';

export type DesignOptionId = 'deep' | 'convergence-2' | 'convergence-1';
export const DESIGN_OPTION_IDS: readonly DesignOptionId[] = ['deep', 'convergence-2', 'convergence-1'];

/** 단추로 바로 고르는 추천 수. 나머지는 이름으로 찾는다 */
export const DESIGN_SHOWN = 5;

const DESC: Record<DesignOptionId, string> = { deep: '학과 전공 하나를 깊게', 'convergence-2': '학과 전공 + 부전공', 'convergence-1': '학과 전공 + 제2전공' };

export interface DesignPick {
  id: string;
  name: string;
  /** 왜 권하는지: 과목표에서 센 값 하나 */
  why: string;
}
/** 전공 설계에서 고를 수 있는 것(D-079): 추천 몇 개와, 찾아서 고르는 전부 */
export interface DesignChoices {
  partners: DesignPick[];
  mds: DesignPick[];
  /** 학생이 이미 고른 것을 뺀 모든 전공(트랙 · 학과)과 모든 마이크로디그리 */
  allPartners: Unit[];
  allMds: Unit[];
}

const pickOf = (cur: Curriculum, f: PartnerFit): DesignPick => ({
  id: f.unitId,
  name: unitName(cur, f.unitId),
  why: whyPartner(f),
});
function whyPartner(f: PartnerFit): string {
  const t = majors.partner;
  if (f.taken > 0) return t.taken(f.taken);
  if (f.shared > 0) return t.shared(f.shared);
  return f.career && f.career.matched > 0 ? t.career(f.career.matched, f.career.total) : t.apart;
}

/**
 * 추천 순서는 과목표에서 센 값으로만 정한다(lib/recommend의 partnerFits). 전공 추천은 학교가 전공 선택 대상으로 안내하는 48개 안에서만 하고,
 * 최근 시간표에 없는 전공은 권하지 않는다. 찾아서 고르는 목록에는 모두 있다(트랙 바꾸면?과 같은 목록)
 */
export function designChoices(input: { student: Student; cur: Curriculum; directory: Directory; keywords?: readonly string[] | null }): DesignChoices {
  const { student, cur, directory } = input;
  const keywords = input.keywords ?? null;
  const allPartners = changeTargets(student, cur, 'slot');
  const allMds = changeTargets(student, cur, 'md');
  const open = new Set(openMajorEntries(directory, 'secondary').map((e) => e.unitId));
  const top = (units: Unit[]) => partnerFits(student, cur, units, keywords).slice(0, DESIGN_SHOWN).map((f) => pickOf(cur, f));
  return { partners: top(allPartners.filter((u) => open.has(u.id) && !directory.byUnit.get(u.id)?.notice)), mds: top(allMds), allPartners, allMds };
}

export interface DesignOption {
  id: DesignOptionId;
  name: string;
  desc: string;
  x: Assessment;
}
export interface DesignMd {
  id: string;
  name: string;
  /** 첫 줄: 얼마나 들었고 얼마나 남았는지(계산할 수 없는 과정이면 그 까닭) */
  progress: string;
  notes: string[];
}

export interface DesignView {
  /** 계산에 쓴 함께 이수할 전공. 고른 것이 없으면 첫 추천, 추천도 없으면 null */
  partner: DesignPick | null;
  /** 단추로 보일 전공: 추천에 없는 것을 찾아 골랐으면 맨 앞에 더한다 */
  partners: DesignPick[];
  /** 더한 마이크로디그리. 없으면 null */
  md: DesignMd | null;
  mds: DesignPick[];
  /** 맨 앞 = 지금(심화전공). 조합을 만들 수 없는 방식은 빠진다 */
  options: DesignOption[];
  /** 어느 방식을 골라도 졸업 시기가 같은지. 다르면 "어느 쪽을 골라도"라고 말하지 않는다 */
  sameGraduation: boolean;
}

const picked = (cur: Curriculum, student: Student, id: string | null | undefined, shown: DesignPick[], all: Unit[], keywords: readonly string[] | null): DesignPick | null => {
  const unit = all.find((u) => u.id === id);
  if (!unit) return null;
  return shown.find((p) => p.id === id) ?? { id: unit.id, name: unit.name, why: whyPartner(partnerFits(student, cur, [unit], keywords)[0] ?? { unitId: unit.id, taken: 0, shared: 0, career: null }) };
};
const withPicked = (shown: DesignPick[], p: DesignPick | null): DesignPick[] => (p && !shown.some((x) => x.id === p.id) ? [p, ...shown] : shown);

/** 마이크로디그리 하나의 줄: 학점은 계산 엔진, 나머지는 과목표에서 센 값. 과정마다 과목이 달라 같은 말을 붙이지 않는다 */
function mdView(cur: Curriculum, student: Student, unit: Unit, x: Assessment): DesignMd {
  const report = x.report.additions.find((a) => a.unitId === unit.id)!;
  const version = nearestUnitVersion(unit, student.admissionYear).version;
  const passed = passedCodes(cur, student);
  const left = version.courses.filter((c) => !hasPassed(cur, passed, c.code));
  const major = cur.units.get(student.slots.primary);
  const inMajor = major ? left.filter((c) => matchInVersion(cur, nearestUnitVersion(major, student.admissionYear).version, c.code)).length : 0;
  const unknown = version.uncodedCourses.length;
  const t = majors.md;
  return {
    id: unit.id,
    name: unit.name,
    progress: version.courses.length === 0 ? t.cannot(report.required) : t.progress(report.earned, report.required, report.remainingCourses),
    notes: [
      ...(report.remaining > 0 && left.length > 0 ? [inMajor > 0 ? t.inMajor(inMajor) : t.outside] : []),
      ...(unknown > 0 ? [t.unknown(unknown)] : []),
      ...(unit.md && t.apply[unit.md.type] ? [t.apply[unit.md.type]] : []),
    ],
  };
}

/**
 * 세 가지 방식의 판정. 학과 소속이 아니면 null(계산하지 않는다).
 * 조합 오류(BundleError)가 나는 방식은 목록에서 빼고, 다른 오류는 그대로 던진다.
 */
export function buildDesign(input: { student: Student; cur: Curriculum; isDept: boolean; choices: DesignChoices; keywords?: readonly string[] | null; partner?: string | null; md?: string | null }): DesignView | null {
  const { student, cur, choices } = input;
  if (!input.isDept) return null;
  const keywords = input.keywords ?? null;
  const partner = picked(cur, student, input.partner, choices.partners, choices.allPartners, keywords) ?? choices.partners[0] ?? null;
  const mdUnit = choices.allMds.find((u) => u.id === input.md) ?? null;
  const additions: Change['additions'] = [...student.additions.filter((a) => a.type === 'md'), ...(mdUnit ? [{ type: 'md' as const, unit: mdUnit.id }] : [])];
  const options = DESIGN_OPTION_IDS.flatMap((id): DesignOption[] => {
    if (id !== 'deep' && !partner) return [];
    const change: Change =
      id === 'deep' ? { program: 'deep', additions } : id === 'convergence-2' ? { program: 'convergence-2', slots: { minor: partner!.id }, additions } : { program: 'convergence-1', slots: { secondary: partner!.id }, additions };
    try {
      const x = assess(applyChange(student, change), cur);
      return [{ id, name: x.report.programName, desc: DESC[id], x }];
    } catch (e) {
      if (e instanceof BundleError) return [];
      throw e;
    }
  });
  return {
    partner,
    partners: withPicked(choices.partners, partner),
    md: mdUnit && options.length > 0 ? mdView(cur, student, mdUnit, options[0].x) : null,
    mds: withPicked(choices.mds, picked(cur, student, input.md, choices.mds, choices.allMds, keywords)),
    options,
    sameGraduation: new Set(options.map((o) => o.x.graduation.graduationTerm)).size <= 1,
  };
}

// ---------- 트랙 추천(AL-1) ----------

/** 처음에 보이는 후보 수. 지금 트랙은 순위가 낮아도 늘 보이고 나머지는 접는다 */
export const REC_SHOWN = 5;

export interface RecommendBase {
  result: Recommendation;
  /** 목표 직무 이름. 없으면 null */
  goal: string | null;
}

/** 센 결과(비중과 상관없는 부분). 후보마다 졸업 시기를 세므로 비중을 바꿀 때 다시 부르지 않는다 */
export function recommendBase(input: { student: Student; roadmap: Roadmap; cur: Curriculum; directory: Directory; fallbackJobId?: string }): RecommendBase {
  const { student, roadmap, cur } = input;
  const goal = roadmapGoal(roadmap, input.fallbackJobId);
  const exclude = new Set([...cur.units.keys()].filter((id) => input.directory.byUnit.get(id)?.notice));
  return {
    result: recommendTracks(student, cur, { keywords: goal.kind === 'job' ? goal.job.keywords : null, inProgress: inProgressOf(student, roadmap), exclude }),
    goal: goal.kind === 'job' ? goal.job.name : null,
  };
}

export interface RecommendTag {
  text: string;
  tone: 'blue' | 'warn' | 'gray';
}
export interface RecommendItem {
  key: RecKey;
  label: string;
  /** 근거 값(예: "21 / 39학점"). 셀 수 없으면 그 까닭("아직 들은 과목이 없어요") */
  text: string;
  /** 막대 0~100. 셀 수 없으면 null */
  percent: number | null;
}
export interface RecommendRow {
  id: string;
  rank: number;
  name: string;
  score: number;
  tags: RecommendTag[];
  items: RecommendItem[];
  why: string;
  warn: boolean;
}
export interface StarterRow {
  id: string;
  name: string;
  tags: RecommendTag[];
  match: string | null;
  basics: string;
}
export type RecommendView =
  | { kind: 'ranked'; best: string; gap: string | null; basis: string; rows: RecommendRow[]; more: RecommendRow[] }
  | { kind: 'starter'; title: string; basis: string; rows: StarterRow[] };

const r = ko.recommend;

function roleTag(role: TrackCandidate['role'], student: Student): RecommendTag[] {
  if (!role) return [];
  // 1학년(트랙을 고르기 전)은 "희망", 그 뒤는 "현재"
  return [{ text: r.role(ko.slotLabel.track[role], student.completedTerms < 2), tone: 'blue' }];
}

function whyOf(c: TrackCandidate): string {
  const { earned, pending } = c.linked;
  const parts = [earned === 0 ? r.why.none : pending >= earned ? r.why.allPending(earned) : r.why.linked(earned)];
  if (pending > 0 && pending < earned) parts.push(r.why.pending(pending));
  const g = c.graduation;
  if (!c.role) {
    parts.push(g.term > g.termBefore ? r.why.later(g.term - g.termBefore) : g.term < g.termBefore ? r.why.earlier(g.termBefore - g.term) : r.why.same);
    if (c.verdict === 'not-now') parts.push(r.why.notNow);
  }
  return parts.join(' · ');
}

/** 비중으로 순서를 매긴 화면 값. 계산(base)은 그대로 두고 비중만 바꿔 다시 부른다 */
export function buildRecommend(base: RecommendBase, weights: RecWeights, student: Student, roadmap: Roadmap, cur: Curriculum): RecommendView {
  const { result, goal } = base;
  if (result.kind === 'starter')
    return {
      kind: 'starter',
      title: r.starter.title,
      basis: goal ? r.starter.byGoal(goal) : r.starter.noGoal,
      rows: result.tracks.map((t) => ({
        id: t.unitId,
        name: unitName(cur, t.unitId),
        tags: roleTag(t.role, student),
        match: t.career ? r.starter.match(t.career.matched, t.career.total) : null,
        basics: t.basics.length > 0 ? r.starter.basics(t.basics.map((c) => courseName(cur, c))) : r.starter.basicsDone,
      })),
    };
  const s = withCombination(student, roadmap);
  const rows = rankTracks(result.candidates, weights).map((c, i): RecommendRow => {
    const ratio = itemRatios(c);
    const degree = graduationCalendar(s, c.graduation.term).degree;
    const text: Record<RecKey, string> = {
      linked: r.linked(c.linked.earned, c.linked.required),
      grade: c.grade ? r.average(c.grade.average) : r.noCourse,
      career: c.career ? r.matched(c.career.matched, c.career.total) : r.noGoal,
      graduation: r.left(c.graduation.remaining, ko.nav.degree(degree.year, degree.month)),
    };
    return {
      id: c.unitId,
      rank: i + 1,
      name: unitName(cur, c.unitId),
      score: c.score,
      tags: [...roleTag(c.role, student), ...(c.planned ? [{ text: r.planned, tone: 'warn' as const }] : [])],
      items: REC_KEYS.map((key) => ({ key, label: r.items[key], text: text[key], percent: ratio[key] === null ? null : Math.round(ratio[key]! * 100) })),
      why: whyOf(c),
      warn: !c.role && (c.linked.earned === 0 || c.graduation.term > c.graduation.termBefore || c.verdict === 'not-now'),
    };
  });
  const roles = new Set(result.candidates.flatMap((c) => (c.role ? [c.unitId] : [])));
  const shown = rows.filter((x) => x.rank <= REC_SHOWN || roles.has(x.id));
  return {
    kind: 'ranked',
    best: rows[0].name,
    gap: rows[1] ? r.gap(rows[1].name, rows[0].score - rows[1].score) : null,
    basis: r.basis(student.records.length, goal),
    rows: shown,
    more: rows.filter((x) => !shown.includes(x)),
  };
}
