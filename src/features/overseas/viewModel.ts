// 해외 프로그램 화면 값: 로드맵 안의 "해외 프로그램이 졸업에 주는 영향"과 "나에게 맞는 해외 프로그램" 비교.
// 계산은 lib/roadmap/overseas.ts(checkOverseas, compareOverseas), 문장은 content/ko.ts.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Area } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine/graduation';
import type { NoticeData } from '../../lib/notices';
import {
  bucketOfArea,
  termRulesOf,
  type Bucket,
  type Eligibility,
  type OverseasCheck,
  type OverseasData,
  type OverseasFit,
  type OverseasItem,
  type OverseasProgram,
  type OverseasWarning,
  type Roadmap,
} from '../../lib/roadmap';
import { areaName, courseName } from '../names';

type Tone = 'ok' | 'warn' | 'info';

export function eligibilityText(e: Eligibility): string {
  const t = ko.overseas.eligibility;
  switch (e.kind) {
    case 'terms':
      return t.terms(e.need, e.have, e.ok);
    case 'gpa':
      return t.gpa(e.need, e.have, e.ok);
    case 'language': {
      const options = [...e.options.map((o) => t.languageOption(o.test, o.min)), ...(e.englishProgramOk ? [t.englishProgram] : [])].join(t.or);
      return t.language(options, e.met, e.ok);
    }
    case 'term-after-return':
      return t.termAfterReturn(termLabel(e.lastTerm), e.ok);
    case 'final-term':
      return t.finalTerm(e.ok);
    case 'industry-credits':
      return t.industry(e.limit, e.have, e.ok);
    case 'semester':
      return t.semester(e.need, e.have, e.ok);
  }
}

export function warningText(w: OverseasWarning, cur: Curriculum, roadmap: Pick<Roadmap, 'slots' | 'additions'>): string {
  const t = ko.overseas.warning;
  switch (w.kind) {
    case 'not-eligible':
    case 'eligibility-check':
      return `${w.program}: ${eligibilityText(w.eligibility)}`;
    case 'program-term-max':
      return t.programTermMax(w.program, termLabel(w.term), w.credits, w.max);
    case 'bucket-max':
      return t.bucketMax(w.program, termLabel(w.term), ko.overseas.bucket[w.bucket], w.credits, w.max);
    case 'fixed-changed':
      return t.fixedChanged(w.program);
    case 'bucket-not-allowed':
      return t.bucketNotAllowed(w.program, termLabel(w.term), areaName(cur, roadmap, w.area));
    case 'major-per-unit':
      return t.majorPerUnit(w.program, areaName(cur, roadmap, w.area), w.credits, w.max);
    case 'cap-total':
      return t.capTotal(t.capGroup[w.group], w.credits, w.cap);
    case 'cap-term':
      return t.capTerm(termLabel(w.term), t.capTermGroup[w.group], w.credits, w.cap);
    case 'overlap':
      return t.overlap(termLabel(w.term), w.programs);
  }
}

export interface CreditCell {
  bucket: Bucket;
  label: string;
  value: number;
}
export interface OverseasItemViewModel {
  /** 로드맵 안에서 이 항목을 찾는 값: 넣은 학기와 그 학기 항목 순서 */
  term: number;
  index: number;
  title: string;
  when: string;
  programId: string;
  variantLabel: string | null;
  partnerId: string | null;
  partners: { id: string; label: string }[];
  bases: { id: string; label: string }[];
  basis: string | null;
  majorArea: Area;
  majorAreas: { id: Area; label: string }[];
  terms: { label: string; total: string; passFail: boolean; fixed: boolean; cells: CreditCell[] }[];
  approval: string | null;
  eligibility: { text: string; tone: Tone }[];
  unverified: string[];
  timeline: { date: string | null; title: string; url: string }[];
  selection: string | null;
  guide: string | null;
  returnChecklist: boolean;
}

export interface OverseasPanelViewModel {
  lead: { tone: 'ok' | 'warn'; text: string; detail: string | null };
  numbers: { label: string; value: string; warn: boolean }[];
  warnings: string[];
  moved: string[];
  canApplyMoves: boolean;
  notes: string[];
  badge: { earned: boolean; text: string } | null;
  items: OverseasItemViewModel[];
  checklist: { title: string; steps: string[]; warn: string; source: string } | null;
  basis: string;
}

const toneOf = (ok: boolean | null): Tone => (ok === true ? 'ok' : ok === false ? 'warn' : 'info');

/** 학점 칸 이름. 전공 칸은 학생이 고른 자리(예: "경제금융투자트랙 전공선택") */
const bucketLabel = (bucket: Bucket, majorName: string) => (bucket === 'major' ? `${majorName} ${ko.overseas.bucket.major}` : ko.overseas.bucket[bucket]);

export function buildOverseasPanel(check: OverseasCheck, roadmap: Roadmap, cur: Curriculum, data: OverseasData, notices: NoticeData): OverseasPanelViewModel {
  const before = check.before;
  const after = check.after;
  const delayed = after.graduationTerm > before.graduationTerm;
  const remaining = (c: typeof after) => c.shortfall?.credits ?? 0;
  const majorAreas = (['primary', 'secondary', 'minor'] as const).filter((a) => !!roadmap.slots[a]).map((id) => ({ id, label: areaName(cur, roadmap, id) }));

  const items = check.items.map((r): OverseasItemViewModel => {
    const p = r.placement;
    const program = r.program;
    const item = p.item;
    const index = roadmap.terms.find((t) => t.term === p.startTerm)?.items.indexOf(item) ?? -1;
    const vacation = p.variant?.placement === 'vacation';
    const last = p.terms.at(-1)?.term ?? p.startTerm;
    const when = vacation ? ko.overseas.itemVacation(termLabel(p.startTerm)) : ko.overseas.itemTerm(termLabel(p.startTerm), last > p.startTerm ? termLabel(last) : null);
    const majorArea = (item.terms.flatMap((t) => t.credits).find((c) => bucketOfArea(c.area) === 'major')?.area ?? 'primary') as Area;
    const majorName = areaName(cur, roadmap, majorArea);
    const rules = program ? termRulesOf(program, item.variant, item.basis) : [];
    const noticeOf = (url: string) => notices.notices.find((n) => n.url === url) ?? null;
    return {
      term: p.startTerm,
      index,
      title: item.name,
      when,
      programId: item.programId,
      variantLabel: program?.plan && program.plan.variants.length > 1 ? (p.variant?.label ?? null) : null,
      partnerId: item.partner ?? null,
      partners: program?.plan?.partners ? data.partners.map((x) => ({ id: x.id, label: `${x.country} · ${x.name}` })) : [],
      bases: program?.plan?.bases?.map((b) => ({ id: b.id, label: b.label })) ?? [],
      basis: item.basis ?? null,
      majorArea,
      majorAreas,
      terms: p.terms.map((t, k) => {
        const rule = rules[k];
        const value = (b: Bucket) => t.credits.filter((c) => bucketOfArea(c.area) === b).reduce((a, c) => a + c.credits, 0);
        return {
          label: termLabel(t.term),
          total: ko.overseas.termTotal(termLabel(t.term), t.total, rule?.max ?? t.total),
          passFail: t.passFailCredits > 0,
          fixed: !!rule?.fixed,
          cells: (rule?.buckets ?? []).map((b) => ({ bucket: b, label: bucketLabel(b, majorName), value: value(b) })),
        };
      }),
      approval: program?.plan?.majorApproval ? ko.overseas.approval(program.plan.majorApproval) : null,
      eligibility: r.eligibility.map((e) => ({ text: eligibilityText(e), tone: toneOf(e.ok) })),
      unverified: program?.unverified ?? [],
      timeline: (program?.recentNotices ?? [])
        .map((url) => {
          const n = noticeOf(url);
          return { date: n?.postedAt ?? null, title: n?.title ?? ko.overseas.noticeAt(null), url };
        })
        .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999')),
      selection: program?.csv['선발시기(2026 공지 기준)'] ? ko.overseas.timelineSelect(program.csv['선발시기(2026 공지 기준)']) : null,
      guide: ko.overseas.guide[item.programId === 'visiting' ? 'exchange' : item.programId] ?? null,
      returnChecklist: r.returnChecklist,
    };
  });

  const notes = [
    ...(check.passFailCredits > 0 ? [ko.overseas.passFailNote(check.passFailCredits)] : []),
    ...(check.zeroedPoints > 0 ? [ko.overseas.zeroed(check.zeroedPoints)] : []),
  ];
  const gl = check.globalLeader;
  const common = cur.commons.find((c) => c.overseasCredits)?.overseasCredits;
  return {
    lead: { tone: delayed || check.warnings.some((w) => w.kind !== 'eligibility-check') ? 'warn' : 'ok', text: ko.overseas.lead(before.graduationLabel, after.graduationLabel), detail: check.moved.length > 0 ? ko.overseas.leadDetail : null },
    numbers: [
      { label: ko.overseas.numbers.graduation, value: ko.overseas.arrow(before.graduationLabel, after.graduationLabel), warn: delayed },
      { label: ko.overseas.numbers.remaining, value: ko.overseas.arrow(remaining(before), remaining(after)), warn: remaining(after) > remaining(before) },
      { label: ko.overseas.numbers.overseas, value: ko.overseas.credits(check.credits.total), warn: false },
      { label: ko.overseas.numbers.passFail, value: ko.overseas.credits(check.passFailCredits), warn: false },
    ],
    warnings: check.warnings.map((w) => warningText(w, cur, roadmap)),
    moved: check.moved.map((m) => ko.overseas.moved(courseName(cur, m.code), termLabel(m.from), m.to === null ? null : termLabel(m.to), m.required)),
    canApplyMoves: check.moved.some((m) => m.to !== null),
    notes,
    badge: gl && gl.credits > 0 ? { earned: gl.earned, text: gl.earned ? ko.overseas.globalLeader(gl.credits, gl.need, common?.globalLeaderMajorCredits ?? 0) : ko.overseas.globalLeaderLeft(gl.credits, gl.need) } : null,
    items,
    checklist: items.some((i) => i.returnChecklist) ? { title: ko.overseas.checklistTitle, steps: data.returnSteps, warn: ko.overseas.checklistWarn, source: data.returnStepsSource } : null,
    basis: ko.overseas.basisLine(data.checkedAt),
  };
}

/** 로드맵 칸에 보이는 해외 항목의 한 줄 */
export function overseasItemSub(item: OverseasItem, term: number, program: OverseasProgram | null): string {
  const vacation = program?.plan?.variants.find((v) => v.id === item.variant)?.placement === 'vacation';
  const credits = item.terms.reduce((a, t) => a + t.credits.reduce((b, c) => b + c.credits, 0), 0);
  const when = vacation ? ko.overseas.itemVacation(termLabel(term)) : ko.overseas.itemTerm(termLabel(term), item.terms.length > 1 ? termLabel(term + item.terms.length - 1) : null);
  return ko.overseas.itemSub(when, credits);
}

// ---------- 나에게 맞는 해외 프로그램 ----------
export interface OverseasCompareRow {
  id: string;
  name: string;
  group: string;
  status: OverseasFit['status'];
  statusText: string;
  tone: Tone;
  earliestTerm: number;
  earliest: string;
  reasons: { text: string; tone: Tone }[];
  facts: { label: string; text: string }[];
  unverified: string[];
  source: string;
}

export function buildOverseasCompare(fits: OverseasFit[], data: OverseasData): { rows: OverseasCompareRow[]; others: { name: string; group: string; selection: string; unverified: string[]; notice: string | null }[] } {
  const c = ko.overseas.compare;
  const order: Record<OverseasFit['status'], number> = { ok: 0, later: 1, check: 2, no: 3 };
  const rows = [...fits]
    .sort((a, b) => order[a.status] - order[b.status])
    .map((f) => ({
      id: f.program.id,
      name: f.program.name,
      group: f.program.group,
      status: f.status,
      statusText: f.status === 'later' ? ko.overseas.status.later(termLabel(f.earliestTerm)) : ko.overseas.status[f.status],
      tone: (f.status === 'ok' || f.status === 'later' ? 'ok' : f.status === 'no' ? 'warn' : 'info') as Tone,
      earliestTerm: f.earliestTerm,
      earliest: c.earliest(termLabel(f.earliestTerm)),
      reasons: f.eligibility.map((e) => ({ text: eligibilityText(e), tone: toneOf(e.ok) })),
      facts: [
        { label: c.period, text: f.program.csv['기간'] },
        { label: c.credits, text: f.program.csv['인정학점'] },
        { label: c.cost, text: f.program.csv['비용·혜택'] },
        { label: c.department, text: f.program.department },
      ].filter((x) => x.text),
      unverified: f.program.unverified,
      source: f.program.source,
    }));
  const others = data.programs
    .filter((p) => !p.plan)
    .map((p) => ({ name: p.name, group: p.group, selection: p.csv['선발시기(2026 공지 기준)'], unverified: p.unverified, notice: p.recentNotices.at(-1) ?? null }));
  return { rows, others };
}
