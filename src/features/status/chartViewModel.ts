// 이수 현황의 차트 값(D-014): 학기별 학점 막대(이수 진하게 / 계획 옅게, 전공·교양·일반선택 3색, 막대 끝 숫자, 학기 한도).
// 지난 학기는 엔진이 졸업 학점에 넣은 기록(report.trace.entries)을 학기별로 모으고, 앞으로 학기는 대표 로드맵의 칸을 센다.
// 새 계산은 없다: 엔진·점검(checkRoadmap)이 낸 값을 학기별로 나눠 담기만 한다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { Report } from '../../lib/engine';
import type { TraceTarget } from '../../lib/engine/trace';
import { calendarLabel, calendarOf, type Roadmap, type RoadmapCheck } from '../../lib/roadmap';

export type CreditPart = 'major' | 'liberal' | 'free';
export const CREDIT_PARTS: readonly CreditPart[] = ['major', 'liberal', 'free'];

export interface TermCreditBar {
  term: number;
  /** 짧은 학기 이름(예: "24-1") */
  label: string;
  /** 지난 학기(이수, 진하게) / 앞으로 학기(계획, 옅게) */
  past: boolean;
  parts: Record<CreditPart, number>;
  total: number;
  /** 그 학기의 수강신청 한도(앞으로 학기만). 지난 학기는 null */
  cap: number | null;
  /** 화면 낭독기용 한 줄 */
  aria: string;
}

export interface TermCreditsChart {
  bars: TermCreditBar[];
  /** 세로축 최대(막대 합과 한도 가운데 큰 값) */
  max: number;
  /** 지난 학기 이수 합 · 앞으로 계획 합 */
  earned: number;
  planned: number;
}

const partOfTarget = (to: TraceTarget): CreditPart => (to.area === 'liberal' ? 'liberal' : to.area === 'free' ? 'free' : 'major');
const partOfArea = (area: 'primary' | 'secondary' | 'minor' | 'liberal' | 'free'): CreditPart => (area === 'liberal' ? 'liberal' : area === 'free' ? 'free' : 'major');
const short = (label: string): string => label.replace(/^\d{2}(\d{2})-(\d)$/, '$1-$2');
const zero = (): Record<CreditPart, number> => ({ major: 0, liberal: 0, free: 0 });

export function buildTermCreditsChart(student: Student, roadmap: Pick<Roadmap, 'terms'>, report: Pick<Report, 'trace'>, check: Pick<RoadmapCheck, 'terms'>, cur: Curriculum): TermCreditsChart {
  const c = ko.charts;
  const bars: TermCreditBar[] = [];
  // 지난 학기: 졸업 학점에 들어간 기록(성적표 과목·직접 입력 과목)을 학기 이름으로 모은다. 로드맵 칸에서 더한 학점(adjustment)은 학기가 없어 빼고, 앞으로 학기에서 센다
  const byLabel = new Map<string, Record<CreditPart, number>>();
  for (const e of report.trace.entries) {
    if (!e.term || e.kind === 'adjustment') continue;
    const p = byLabel.get(e.term) ?? zero();
    p[partOfTarget(e.to)] += e.credits;
    byLabel.set(e.term, p);
  }
  const pastLabels = [...byLabel.keys()].sort();
  const termOf = new Map<string, number>();
  for (let n = 1; n <= student.completedTerms; n++) termOf.set(calendarLabel(calendarOf(student, n)), n);
  pastLabels.forEach((label, i) => {
    const parts = byLabel.get(label)!;
    const total = parts.major + parts.liberal + parts.free;
    bars.push({ term: termOf.get(label) ?? i + 1, label: short(label), past: true, parts, total, cap: null, aria: c.termAria(short(label), total, parts.major, parts.liberal, parts.free, true) });
  });

  // 앞으로 학기: 대표 로드맵의 칸(접은 것 빼고). 과목은 교과목 사전의 학점, 학점 칸·직접 입력 과목은 적은 학점
  for (const t of check.terms) {
    if (t.term <= student.completedTerms) continue;
    const items = roadmap.terms.find((rt) => rt.term === t.term)?.items ?? [];
    const parts = zero();
    for (const it of items) {
      if ('status' in it && it.status === 'dropped') continue;
      if (it.kind === 'course') parts[partOfArea(it.area)] += cur.catalog.get(it.code)?.credits ?? 0;
      else if (it.kind === 'credits') parts[partOfArea(it.area)] += it.credits;
      else if (it.kind === 'custom' && !it.graduate) parts[it.recognition === 'liberal' ? 'liberal' : it.recognition === 'major-request' && it.majorApproved ? 'major' : 'free'] += it.credits;
    }
    const total = parts.major + parts.liberal + parts.free;
    const label = short(calendarLabel(calendarOf(student, t.term)));
    bars.push({ term: t.term, label, past: false, parts, total, cap: t.creditCap, aria: c.termAria(label, total, parts.major, parts.liberal, parts.free, false) });
  }
  const max = Math.max(1, ...bars.map((b) => Math.max(b.total, b.cap ?? 0)));
  return {
    bars,
    max,
    earned: bars.filter((b) => b.past).reduce((a, b) => a + b.total, 0),
    planned: bars.filter((b) => !b.past).reduce((a, b) => a + b.total, 0),
  };
}
