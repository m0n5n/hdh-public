// 대학원 갈까?(/grad) 화면 값: 계산(lib/grad, 졸업 내비 lib/roadmap/critical-path) → 화면에 보일 문장과 카드.
// 숫자(평점, 학기 순번, 교수 수)는 계산·데이터 값 그대로 쓰고, 문장은 content/ko.ts로 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { Report } from '../../lib/engine/evaluate';
import {
  combinedEligibility,
  combinedRules,
  finishWithin,
  gradData,
  gradFields,
  graduateCoursesOf,
  hasFailOrNp,
  nearDepartments,
  type CheckStatus,
  type FinishStatus,
  type GradData,
  type GradDepartment,
  type Overall,
  type TrackEligibility,
} from '../../lib/grad';
import { calendarLabel, calendarOf, criticalPath, withCombination, type CriticalPath, type Roadmap } from '../../lib/roadmap';

const g = ko.grad;
type Tone = 'ok' | 'warn' | 'info';

export interface UnitFacts {
  unitId: string;
  name: string;
  mine: boolean;
  /** 교수소개 자료를 맞춘 단위면 값, 아니면 null */
  professors: string | null;
  ranks: string | null;
  fields: string[];
  labSites: string | null;
  facultyPage: string | null;
  facultyLinkText: string;
}

export interface DeptCard {
  id: string;
  name: string;
  field: string;
  mine: boolean;
  units: UnitFacts[];
  otherNear: string | null;
  /** 가까운 학부 단위가 하나도 없을 때 */
  noNear: string | null;
}

export interface TrackRow {
  id: string;
  name: string;
  mode: string;
  overall: Overall;
  overallText: string;
  tone: Tone;
  applyText: string;
  applyRaw: string;
  gpaText: string;
  gpaTone: Tone;
  finishText: string;
  finishTone: Tone;
  finishReasons: string[];
  facts: string;
  enrollText: string;
  early: { title: string; lines: { text: string; tone: Tone }[]; note: string } | null;
}

export interface GradViewModel {
  lead: { text: string; detail: string; tone: 'normal' | 'warn' };
  myUnits: { unitId: string; role: string; name: string; linked: boolean }[];
  near: DeptCard[];
  tracks: TrackRow[];
  blockedText: string | null;
  common: { relatedOnly: string; excluded: string; apply: string; period: string; benefits: string[] };
  graduate: { lead: string; done: boolean; items: string[]; note: string; how: string };
  fields: { field: string; cards: DeptCard[] }[];
  departmentCount: number;
  special: string[];
  links: { text: string; url: string }[];
  basis: string;
}

const okTone = (s: CheckStatus | FinishStatus): Tone => (s === 'ok' || s === 'yes' ? 'ok' : s === 'short' || s === 'no' ? 'warn' : 'info');
const gpaStr = (n: number) => n.toFixed(2).replace(/0$/, '');
const statusWord = (s: CheckStatus | FinishStatus): string => (s === 'ok' || s === 'yes' ? g.early.ok : s === 'short' || s === 'no' ? g.early.short : s === 'conditional' ? g.early.conditional : g.early.unknown);
const overallTone = (o: Overall): Tone => (o === 'now' || o === 'on-track' ? 'ok' : o === 'check' ? 'info' : 'warn');

/** 학생의 전공 자리(제1·제2트랙, 학과 전공·제2전공·부전공) */
function myUnitsOf(student: Student, cur: Curriculum, data: GradData) {
  const kind = (id: string) => cur.units.get(id)?.kind;
  const label = (role: 'primary' | 'secondary' | 'minor', id: string) => (kind(student.slots.primary) === 'track' ? ko.slotLabel.track : ko.slotLabel.other)[role] ?? (kind(id) ?? '');
  const out: { unitId: string; role: string; name: string; linked: boolean }[] = [];
  const push = (role: 'primary' | 'secondary' | 'minor', id: string | undefined) => {
    if (!id || out.some((x) => x.unitId === id)) return;
    out.push({ unitId: id, role: label(role, id), name: cur.units.get(id)?.name ?? id, linked: data.departments.some((d) => d.nearUnits.includes(id)) });
  };
  push('primary', student.slots.primary);
  push('secondary', student.slots.secondary);
  push('minor', student.slots.minor);
  for (const a of student.additions) if (a.type === 'minor') push('minor', a.unit);
  return out;
}

export function deptCard(d: GradDepartment, cur: Curriculum, mine: ReadonlySet<string>, data: GradData = gradData()): DeptCard {
  const units: UnitFacts[] = d.nearUnits.map((id) => {
    const f = data.faculty.get(id);
    const name = cur.units.get(id)?.name ?? id;
    return {
      unitId: id,
      name,
      mine: mine.has(id),
      professors: f ? g.professors(f.professors) : null,
      ranks: f ? f.ranks.map((r) => `${r.rank} ${r.count}`).join(', ') : null,
      fields: f?.fields ?? [],
      labSites: f && f.withLabSite > 0 ? g.labSites(f.withLabSite) : null,
      facultyPage: f?.facultyPage ?? null,
      facultyLinkText: g.facultyLink(name),
    };
  });
  return {
    id: d.id,
    name: d.name,
    field: d.field,
    mine: d.nearUnits.some((u) => mine.has(u)),
    units,
    otherNear: d.nearUnmatched.length > 0 ? g.otherNear(d.nearUnmatched) : null,
    noNear: d.nearUnits.length === 0 && d.nearUnmatched.length === 0 ? g.noNear : null,
  };
}

function trackRow(e: TrackEligibility, student: Student): TrackRow {
  const cal = calendarLabel(calendarOf(student, e.apply.term));
  const calText = `${cal.slice(0, 4)}년 ${cal.slice(5)}학기`;
  const min = gpaStr(e.gpa.min);
  const gpaText = e.gpa.now === null ? g.gpaUnknown(min) : e.gpa.status === 'ok' ? g.gpaOk(e.gpa.now.toFixed(2), min) : g.gpaShort(e.gpa.now.toFixed(2), min, (e.gpa.gap ?? 0).toFixed(2));
  const finishText = g.finish[e.finish.status](e.finish.within);
  const early = e.earlyGraduation
    ? {
        title: g.early.title,
        lines: [
          { text: g.early.terms(statusWord(e.earlyGraduation.terms)), tone: okTone(e.earlyGraduation.terms) },
          { text: g.early.gpa(statusWord(e.earlyGraduation.gpa), gpaStr(e.earlyGraduation.gpaMin)), tone: okTone(e.earlyGraduation.gpa) },
          { text: g.early.noFail(statusWord(e.earlyGraduation.noFail)), tone: okTone(e.earlyGraduation.noFail) },
          { text: g.early.seasonal(e.earlyGraduation.seasonalCheck), tone: 'info' as Tone },
        ],
        note: g.early.note,
      }
    : null;
  return {
    id: e.track.id,
    name: e.track.name,
    mode: e.track.mode,
    overall: e.overall,
    overallText: g.overall[e.overall],
    tone: overallTone(e.overall),
    applyText: g.apply(e.apply.term, calText, e.apply.termsUntil),
    applyRaw: e.track.applyText,
    gpaText,
    gpaTone: okTone(e.gpa.status),
    finishText,
    finishTone: okTone(e.finish.status),
    finishReasons: [...e.finish.reasons.map((r) => g.finishReason[r]), ...(e.finish.average !== null && e.finish.status !== 'yes' ? [g.average(e.finish.average)] : [])],
    facts: g.trackFacts(gpaStr(e.track.graduateGpa), e.track.researchPlans),
    enrollText: e.track.enrollText,
    early,
  };
}

export interface GradInput {
  student: Student;
  report: Report;
  roadmap: Roadmap;
  cur: Curriculum;
  transfer?: boolean;
  international?: boolean;
  /** 테스트에서 졸업 내비 결과를 바꿔 넣을 때. 없으면 criticalPath(targetTerm 7·8)로 계산한다 */
  nav?: { 7: CriticalPath | null; 8: CriticalPath | null };
}

const navOf = (input: GradInput, within: 7 | 8): CriticalPath | null => {
  if (input.nav) return input.nav[within];
  if (input.student.completedTerms >= within) return null;
  try {
    return criticalPath(input.student, input.roadmap, input.cur, { targetTerm: within });
  } catch {
    return null;
  }
};

/** 결론 문장에 쓸 트랙: 지금 지원할 수 있는 트랙 → 지금 기준 지원 가능 → 확인 필요 순으로 첫 트랙 */
function bestOf(rows: TrackRow[]): TrackRow | null {
  for (const o of ['now', 'on-track', 'check'] as Overall[]) {
    const hit = rows.find((r) => r.overall === o);
    if (hit) return hit;
  }
  return null;
}

/** 학석사연계과정 세 트랙의 자격(로드맵의 "졸업하고 뭘 할까요?"도 같은 값을 쓴다) */
export function gradEligibility(input: GradInput): TrackEligibility[] {
  const { student, report } = input;
  const finish = { 7: finishWithin(navOf(input, 7), report, student.completedTerms, 7), 8: finishWithin(navOf(input, 8), report, student.completedTerms, 8) };
  return combinedEligibility({
    currentTerm: student.completedTerms + 1,
    gpaExact: report.gpaExact,
    transfer: !!input.transfer,
    international: !!input.international,
    finish,
    hasFailOrNp: hasFailOrNp(student.records, student.customRecords),
  });
}

export function buildGradViewModel(input: GradInput, data: GradData = gradData()): GradViewModel {
  const { student, roadmap, cur } = input;
  const rules = combinedRules();
  const combo = withCombination(student, roadmap);
  const myUnits = myUnitsOf(student, cur, data);
  const mine = new Set(myUnits.map((u) => u.unitId));
  const near = nearDepartments([...mine], data).map((d) => deptCard(d, cur, mine, data));
  const elig = gradEligibility(input);
  const tracks = elig.map((e) => trackRow(e, combo));
  const best = bestOf(tracks);
  const gc = graduateCoursesOf(roadmap, rules);
  const fields = gradFields(data).map((field) => ({ field, cards: data.departments.filter((d) => d.field === field).map((d) => deptCard(d, cur, mine, data)) }));
  return {
    lead: { text: g.lead(near.length, best ? g.bestTrack(best.name, best.overallText, best.overall === 'check') : null), detail: g.leadDetail, tone: near.length === 0 ? 'warn' : 'normal' },
    myUnits,
    near,
    tracks,
    blockedText: elig.some((e) => e.blocked.length > 0) ? g.blockedText : null,
    common: { relatedOnly: rules.common.relatedOnly, excluded: rules.common.excludedText, apply: g.applyHow(rules.common.apply, rules.common.contact), period: g.periodNote, benefits: rules.benefits },
    graduate: {
      lead: g.graduateLead(gc.count, gc.credits, gc.target.courses, gc.target.credits),
      done: gc.done,
      items: gc.items.map((i) => `${i.name} ${i.credits}학점`),
      note: g.graduateNote,
      how: g.graduateHow,
    },
    fields,
    departmentCount: data.departments.length,
    special: data.specialSchools,
    links: [
      { text: g.sourceCombined, url: rules.url },
      { text: g.sourceGeneral, url: data.pages.general },
      { text: g.sourceSpecial, url: data.pages.special },
      { text: g.sourceEarly, url: rules.earlyGraduation.url },
    ],
    basis: g.basis(data.collectedAt),
  };
}

/** 트랙 카드·진로 화면의 "대학원과 이어져요" 칩을 붙일지 */
export { linksToGrad } from '../../lib/grad';
