// K-MOOC 한 칸의 화면 값(AF-5): 로드맵 과목 줄의 부제 · 오른쪽 학점, 과목 시트의 시간 입력 · 단계 · 인정 순서.
// 학점은 lib/roadmap/kmooc.ts(kmoocEstimate)가 정하고, 여기서는 문장만 만든다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { creditSources, sourceRule, type CreditSources } from '../../lib/curriculum/credit-sources';
import { KMOOC_STEPS, kmoocCountsIn, kmoocEstimate, kmoocPending, kmoocStepOf, type KmoocEstimate, type KmoocStep, type PlanItem } from '../../lib/roadmap';

type CustomItem = Extract<PlanItem, { kind: 'custom' }>;
const k = ko.kmooc;

export interface KmoocItemView {
  step: KmoocStep;
  estimate: KmoocEstimate;
  /** 과목 줄 부제: "자율교양 · 예상 1학점 · 심의 전 · P/F · 수강신청 학점 미포함" */
  sub: string;
  /** 과목 줄 오른쪽: "예상 1학점" */
  right: string;
  /** 시간을 몰라 1학점으로 어림했을 때만 "시간을 넣으면 정확해져요" */
  hint: string | null;
  /** 이 단계가 어느 기준에 세어지는지 */
  counts: string;
  steps: { id: KmoocStep; label: string }[];
  /** 지금 입력된 시간(단위와 값). 둘 다 있으면 동영상 분 */
  time: { unit: 'minutes' | 'hours'; value: number } | null;
  inHouse: boolean;
  /** 시간표: "1학점 375분 · 15시간 · 2학점 …" */
  table: string;
  procedure: string[];
  office: string;
  deadline: string;
  limits: string;
  url: string;
}

export function kmoocItemView(item: CustomItem, rules: CreditSources = creditSources()): KmoocItemView {
  const step = kmoocStepOf(item);
  const estimate = kmoocEstimate(item, rules);
  const pending = kmoocPending(step);
  const rule = sourceRule('kmooc', rules);
  const hours = rule.hours ?? [];
  const first = hours[0];
  const sub = estimate.basis === 'below' && first ? k.subBelow(first.videoMinutes, first.studyHours) : k.sub(estimate.credits, pending);
  const counts = kmoocCountsIn(step, 'now') ? k.counts.now : kmoocCountsIn(step, 'current') ? k.counts.current : k.counts.plan;
  return {
    step,
    estimate,
    sub,
    right: k.right(estimate.credits, pending),
    hint: estimate.basis === 'default' ? k.timeHint : null,
    counts,
    steps: KMOOC_STEPS.map((id) => ({ id, label: k.step[id] })),
    time: item.videoMinutes !== undefined ? { unit: 'minutes', value: item.videoMinutes } : item.studyHours !== undefined ? { unit: 'hours', value: item.studyHours } : null,
    inHouse: !!item.inHouse,
    table: k.table(hours.map((h) => k.tableRow(h.credits, h.videoMinutes, h.studyHours)).join(' · ')),
    procedure: rule.steps ?? [],
    office: rule.office ?? '',
    deadline: k.deadline,
    limits: k.limits,
    url: rule.url,
  };
}

/** 시간 입력 → 칸 바꾸기. 빈 값이면 시간을 지운다(학점을 적어 둔 칸은 시간으로 다시 정하도록 credits 0) */
export function withKmoocTime(item: CustomItem, unit: 'minutes' | 'hours', raw: string): CustomItem {
  const { videoMinutes: _v, studyHours: _h, ...rest } = item;
  void _v;
  void _h;
  const n = raw.trim() === '' ? null : Number(raw);
  if (n === null || !Number.isFinite(n) || n < 0) return { ...rest, credits: 0 };
  return unit === 'minutes' ? { ...rest, credits: 0, videoMinutes: Math.floor(n) } : { ...rest, credits: 0, studyHours: n };
}
