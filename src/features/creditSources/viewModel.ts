// 학점 출처(K-MOOC, 외부사이버, 타대학 학점교류, 상상더학기, 내가그린학기) 화면 값.
// 계산은 lib/engine/credit-sources.ts·lib/roadmap/check.ts·lib/change/fill.ts가 하고, 여기서는 문장(content/ko.ts)과 표시 값만 만든다.
import { ko } from '../../content/ko';
import type { CreditFillPlan, FillMethod } from '../../lib/change';
import { creditSources, type CreditSourceRule, type CreditSources, type OtherSourceId } from '../../lib/curriculum/credit-sources';
import type { EligibilityReason, Report } from '../../lib/engine';
import type { PlanProblem } from '../../lib/roadmap';
import { gpaText } from '../gpa';

const s = ko.sources;

export const sourceName = (id: string): string => s.name[id] ?? id;

/** 자격 까닭 한 줄 */
export function reasonText(r: EligibilityReason): string {
  switch (r.kind) {
    case 'overtime':
      return s.reason.overtime(r.from);
    case 'term-before':
      return s.reason.termBefore(r.term, r.from);
    case 'term-consult':
      return s.reason.termConsult(r.from);
    case 'gpa':
      return s.reason.gpa(gpaText(r.gpa), r.min.toFixed(1));
    case 'gpa-unknown':
      return s.reason.gpaUnknown(r.min.toFixed(1));
    case 'on-leave':
      return s.reason.onLeave;
    case 'not-second-term':
      return s.reason.notSecondTerm;
    case 'summer-graduation':
      return s.reason.summerGraduation;
    case 'leave-next':
      return s.reason.leaveNext;
    case 'min-terms':
      return s.reason.minTerms(r.need, r.done);
  }
}

type SourceProblem = Extract<PlanProblem, { kind: 'source-over-limit' | 'source-ineligible' | 'source-condition' | 'over-seasonal-cap' }>;

/** 로드맵 점검의 학점 출처 문제 한 줄 */
export function sourceProblemText(p: SourceProblem): string {
  switch (p.kind) {
    case 'source-over-limit':
      return ko.plan.problem['source-over-limit'](sourceName(p.source), s.scope[p.scope] ?? p.scope, p.credits, p.limit, p.name);
    case 'source-ineligible':
      return ko.plan.problem['source-ineligible'](sourceName(p.source), p.reasons.map(reasonText), p.name);
    case 'source-condition':
      return ko.plan.problem['source-condition'](sourceName(p.source), p.reasons.map(reasonText));
    case 'over-seasonal-cap':
      return ko.plan.problem['over-seasonal-cap'](p.credits, p.cap);
  }
}

export interface SourceChip {
  source: OtherSourceId;
  text: string;
  /** 어느 카드에 붙일지: liberal 교양 카드, free 일반선택, major 전공 */
  where: 'liberal' | 'free' | 'major';
}

const ORDER: OtherSourceId[] = ['kmooc', 'cyber', 'exchange', 'imagine-summer', 'my-semester'];

/** 이수 현황 카드의 출처별 학점 칩. 영역(교양·일반선택·전공)마다 따로 만든다 */
export function sourceChips(report: Pick<Report, 'bySource'>, data: CreditSources = creditSources()): SourceChip[] {
  const out: SourceChip[] = [];
  for (const id of ORDER) {
    const t = report.bySource[id];
    if (!t) continue;
    const rule = data.sources.find((x) => x.id === id);
    for (const where of ['liberal', 'free', 'major'] as const) {
      const n = t[where];
      const pending = where === 'liberal' || (where === 'free' && t.liberal === 0) ? t.pending : 0;
      if (n === 0 && pending === 0) continue;
      const label = where === 'liberal' && id === 'kmooc' ? rule?.recognitionLabel : where === 'free' ? '일반선택' : where === 'major' ? '전공' : undefined;
      out.push({ source: id, where, text: s.chip(sourceName(id), n, pending, label) });
    }
  }
  return out;
}

export interface SourceCard {
  id: OtherSourceId;
  name: string;
  url: string;
  /** 원문 Q&A(질문으로 찾기)로 가는 주소 */
  qaHref: string;
  facts: string[];
  limits: string[];
  eligibility: string[];
  timing: string[];
  steps: string[];
  conflicts: { title: string; values: string[]; used: string }[];
  /** 원문에 직접 적히지 않아 학교 확인이 필요한 값 */
  unverified: boolean;
  office: string;
}

function limitLines(r: CreditSourceRule): string[] {
  const l = r.limits;
  const out: string[] = [];
  if (l.perCourse !== undefined) out.push(`과목당 ${l.perCourse}학점`);
  if (l.perTerm !== undefined) out.push(`학기당 ${l.perTerm}학점`);
  if (l.perSeason !== undefined) out.push(`계절학기 ${l.perSeason}학점`);
  if (l.perSummer !== undefined) out.push(`여름 최대 ${l.perSummer}학점`);
  if (l.withSecondTerm !== undefined) out.push(`2학기와 합쳐 ${l.withSecondTerm}학점 이내`);
  if (l.total !== undefined) out.push(`재학 중 ${l.total}학점${l.totalWithInHouse ? `(본교 개발 강좌 포함 ${l.totalWithInHouse})` : ''}`);
  if (l.graduatingTerm !== undefined) out.push(`졸업예정학기 ${l.graduatingTerm}학점`);
  if (r.earlyEmployed) out.push(`조기취업·창업자: 과목당 ${r.earlyEmployed.perCourse}, 학기당 ${r.earlyEmployed.perTerm}, 재학 중 ${r.earlyEmployed.total}학점`);
  for (const t of r.tracks ?? []) out.push(`${t.name}: ${s.mySemesterRange(t.perTerm.min, t.perTerm.max, t.total)}`);
  return out;
}

/** 제도 카드(이수 현황 아래, 로드맵 메뉴 도움말). 원문 Q&A 해당 문단으로 잇는다 */
export function sourceCards(data: CreditSources = creditSources()): SourceCard[] {
  return data.sources.map((r) => ({
    id: r.id,
    name: r.name,
    url: r.url,
    // 질문으로 찾기는 상담 화면의 탭(V-2, 옛 /questions)
    qaHref: `/consult?tab=questions&q=${encodeURIComponent(r.qaQuery)}`,
    facts: [
      s.recognition(r.recognitionLabel),
      `${r.grading === 'pf' ? s.gpaOut : s.gpaIn}${r.gpaVerified ? '' : `(${s.unverified})`}`,
      `${r.insideTermCap ? s.insideCap : s.outsideCap}${r.insideTermCapVerified ? '' : `(${s.unverified})`}`,
      ...r.notes,
    ],
    limits: limitLines(r),
    eligibility: r.eligibility,
    timing: r.timing,
    steps: r.steps,
    conflicts: r.conflicts.map((c) => ({ title: s.conflict(c.topic), values: c.values.map((v) => `${v.where}: ${v.text}`), used: s.used(c.used) })),
    unverified: r.conflicts.length > 0 || !r.gpaVerified || !r.insideTermCapVerified,
    office: s.office(r.office),
  }));
}

export interface FillMethodView {
  id: FillMethod['id'];
  name: string;
  detail: string;
  fills: string;
  usable: string | null;
  /** 전공을 채울 수 없는 방법(K-MOOC 등)이면 그 말을 따로 */
  noMajor: string | null;
  unverified: boolean;
}

export interface FillViewModel {
  needed: boolean;
  lead: string;
  areas: string | null;
  methods: FillMethodView[];
  result: string | null;
  regularOnly: string | null;
  basis: string;
}

/** 졸업 내비·트랙 바꾸면?의 "학점 채우는 방법" */
export function buildFillViewModel(plan: CreditFillPlan): FillViewModel {
  const f = s.fill;
  const a = plan.areas;
  return {
    needed: plan.needed,
    lead: plan.needed ? f.lead(plan.gap, plan.regularCapacity) : f.enough,
    areas: plan.remaining > 0 ? f.areas(a.major, a.liberal, a.free, a.other) : null,
    methods: plan.methods.map((m) => ({
      id: m.id,
      name: f.method[m.id],
      detail: f.detail[m.id](m.extra),
      fills: f.fills(m.fills.major, m.fills.liberal, m.fills.free, m.majorNeedsApproval),
      usable: plan.needed && m.usable > 0 ? f.usable(m.usable) : null,
      noMajor: m.fills.major ? null : f.noMajor,
      unverified: m.unverified,
    })),
    result: plan.needed ? f.result(plan.withMethods.label, plan.withMethods.gapLeft) : null,
    regularOnly: plan.needed ? f.regularOnly(plan.regularOnly.label) : null,
    basis: f.basis,
  };
}
