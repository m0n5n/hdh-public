// 졸업 내비게이션 화면 값: 계산(lib/roadmap/critical-path.ts) → 화면에 보일 문장과 타임라인 배치.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { calendarLabel, calendarOf, withCombination, type CriticalNode, type CriticalPath, type GraduationCalendar, type Roadmap } from '../../lib/roadmap';

export type ChipKind = 'one-year' | 'late' | 'check' | 'no-offering' | 'unplanned';
export interface NavChip {
  kind: ChipKind;
  text: string;
  tone: 'danger' | 'warn' | 'info';
}

export interface NavNodeRow {
  id: string;
  code: string;
  name: string;
  sourceText: string;
  credits: number;
  offeredText: string;
  windowText: string;
  plannedText: string;
  slackText: string;
  chips: NavChip[];
  requiresText: string | null;
  recommendedText: string | null;
  /** 여유 0이거나 늦은 과목: 강조 */
  emphasize: boolean;
  /** "로드맵에 넣기"를 보일지(아직 계획하지 않았거나 계획한 학기가 늦을 때) */
  canAdd: boolean;
}

export interface TimelineCell {
  id: string;
  name: string;
  col: number;
  row: number;
  emphasize: boolean;
  /** 로드맵에 계획한 학기에 놓였는지(아니면 가장 이른 학기에 점선으로) */
  planned: boolean;
}

export interface NavViewModel {
  degreeText: string;
  degreeShort: string;
  band: { lead: string; oneYear: string; late: string | null; next: string; tone: 'ok' | 'warn' };
  lead: { text: string; detail: string; tone: 'ok' | 'warn' };
  targetText: string;
  rows: NavNodeRow[];
  timeline: { columns: { term: number; label: string; semester: 1 | 2 }[]; cells: TimelineCell[]; edges: { from: string; to: string; kind: 'official' | 'recommended' }[]; rows: number };
  load: { text: string; status: string; tone: 'ok' | 'warn' } | null;
  overtime: { text: string; url: string } | null;
  degreeNote: { text: string; url: string };
  oneYearCount: number;
  basis: string;
}

const n = ko.nav;

export const degreeText = (g: GraduationCalendar): string => n.degree(g.degree.year, g.degree.month);
export const degreeShort = (g: GraduationCalendar): string => n.monthLabel(g.degree.year, g.degree.month);

function nodeName(cur: Curriculum, node: CriticalNode): string {
  const course = cur.catalog.get(node.code)?.name ?? node.code;
  return node.group ? `${node.group}(${course})` : course;
}

function chipsOf(node: CriticalNode): NavChip[] {
  const out: NavChip[] = [];
  if (node.late) out.push({ kind: 'late', text: n.lateChip(node.delayTerms), tone: 'danger' });
  if (node.oneYear) out.push({ kind: 'one-year', text: n.oneYearChip, tone: 'danger' });
  if (node.noOffering) out.push({ kind: 'no-offering', text: n.noOfferingChip, tone: 'warn' });
  else if (node.recentOffering) out.push({ kind: 'check', text: n.checkChip, tone: 'warn' });
  if (node.planned === null) out.push({ kind: 'unplanned', text: n.unplannedChip, tone: 'info' });
  return out;
}

export function buildNavViewModel(nav: CriticalPath, student: Student, roadmap: Roadmap, cur: Curriculum): NavViewModel {
  const s = withCombination(student, roadmap);
  const termText = (t: number | null) => (t === null ? '-' : n.termText(calendarLabel(calendarOf(s, t))));
  const nameOf = (id: string) => {
    const node = nav.nodes.find((x) => x.id === id);
    return node ? nodeName(cur, node) : (cur.catalog.get(id)?.name ?? id);
  };
  const oneYear = nav.nodes.filter((x) => x.oneYear).length;
  const deg = degreeText(nav.graduation);

  const rows: NavNodeRow[] = nav.nodes.map((node) => ({
    id: node.id,
    code: node.code,
    name: nodeName(cur, node),
    sourceText: node.source === 'liberal' ? n.sourceLiberal(node.group ?? '') : node.source === 'prerequisite' ? n.sourcePrerequisite : n.sourceMajor(node.unitNames, node.category ?? ''),
    credits: node.credits,
    offeredText: n.offered(node.offered),
    windowText: n.window(termText(node.earliest), termText(node.latest)),
    plannedText: node.planned === null ? n.notPlanned : n.planned(termText(node.planned)),
    slackText: n.slack(node.slack),
    chips: chipsOf(node),
    requiresText: node.requires.length > 0 ? n.requires(node.requires.map(nameOf)) : null,
    recommendedText: node.recommendedRequires.length > 0 ? n.recommended(node.recommendedRequires.map((c) => cur.catalog.get(c)?.name ?? c)) : null,
    emphasize: node.oneYear || node.late,
    canAdd: node.planned === null || node.late,
  }));

  // 타임라인: 지금 학기부터 졸업 학기(또는 마지막으로 들을 학기)까지. 과목은 들을 학기에 놓고, 선수과목과 같은 줄에 두려고 해 본다
  const lastCol = Math.max(nav.graduation.term, ...nav.nodes.map((x) => x.effective ?? x.earliest ?? 0));
  const columns = Array.from({ length: Math.max(1, lastCol - nav.firstTerm + 1) }, (_, i) => nav.firstTerm + i).map((t) => {
    const c = calendarOf(s, t);
    return { term: t, label: n.termText(calendarLabel(c)), semester: c.semester };
  });
  const used = new Map<number, Set<number>>();
  const cells: TimelineCell[] = [];
  const order = [...nav.nodes].sort((a, b) => (a.effective ?? a.earliest ?? 99) - (b.effective ?? b.earliest ?? 99));
  for (const node of order) {
    const term = node.effective ?? node.earliest;
    if (term === null) continue;
    const col = term - nav.firstTerm;
    const taken = used.get(col) ?? new Set<number>();
    const prefer = node.requires.map((r) => cells.find((c) => c.id === r)?.row).find((r) => r !== undefined && !taken.has(r));
    let row = prefer ?? 0;
    if (prefer === undefined) while (taken.has(row)) row++;
    taken.add(row);
    used.set(col, taken);
    cells.push({ id: node.id, name: nodeName(cur, node), col, row, emphasize: node.oneYear || node.late, planned: node.planned !== null && node.planned === node.effective });
  }
  const edges = nav.edges.filter((e) => cells.some((c) => c.id === e.from) && cells.some((c) => c.id === e.to));

  const load = nav.load
    ? {
        text: n.load(nav.load.average, nav.load.terms, nav.load.remaining),
        status: nav.load.level === 'ok' ? n.loadOk(nav.load.cap) : nav.load.level === 'extended' ? n.loadExtended(nav.load.cap, nav.load.extendedCap) : n.loadOver(nav.load.extendedCap, nav.load.seasonalMax),
        tone: nav.load.level === 'ok' ? ('ok' as const) : ('warn' as const),
      }
    : null;

  const mustNow = nav.mustNow.map(nameOf);
  const warn = nav.delayTerms > 0 || oneYear > 0 || mustNow.length > 0;
  return {
    degreeText: deg,
    degreeShort: degreeShort(nav.graduation),
    band: { lead: n.bandLead(deg), oneYear: n.bandOneYear(oneYear), late: nav.delayTerms > 0 ? n.bandLate(nav.delayTerms) : null, next: n.bandNext(mustNow), tone: warn ? 'warn' : 'ok' },
    lead: { text: n.lead(deg, oneYear, nav.delayTerms), detail: n.leadDetail, tone: nav.delayTerms > 0 ? 'warn' : 'ok' },
    targetText: n.target(termText(nav.targetTerm)),
    rows,
    timeline: { columns, cells, edges, rows: Math.max(1, ...cells.map((c) => c.row + 1)) },
    load,
    overtime: nav.graduation.overtime ? { text: n.overtime, url: n.overtimeUrl } : null,
    degreeNote: { text: n.degreeNote, url: n.degreeUrl },
    oneYearCount: oneYear,
    basis: n.basis,
  };
}

/** 로드맵을 고친 뒤 "경로 다시 계산" 한 줄. 이전 값이 없거나 같으면 지금 경로만 */
export function recalcText(before: GraduationCalendar | null, after: GraduationCalendar): { text: string; changed: boolean } {
  const a = degreeShort(after);
  if (!before) return { text: n.recalcSame(a), changed: false };
  const b = degreeShort(before);
  return b === a ? { text: n.recalcSame(a), changed: false } : { text: n.recalc(b, a), changed: true };
}
