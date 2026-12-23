// 진로 로드맵 목표 머리(RM-1) 화면 값: "목표: ○○" + 결론 한 문장(졸업 시기 + 목표 준비 정도), 자동 배치 제안 한 줄.
// 졸업 판정은 점검판(checkPanel.ts)의 outcome, 목표 준비는 lib/career goalLinks, 자동 배치는 autoPlan.ts 결과를 그대로 받는다. 여기서는 문장만 만든다.
import { ko } from '../../content/ko';
import type { GoalLinks, RoadmapGoal } from '../../lib/career';
import { degreeText } from '../navigate/viewModel';
import type { AutoPlanScreen } from './autoPlan';
import type { CheckPanelView } from './checkPanel';

const g = ko.roadmapGoal;

export interface GoalHeadView {
  hasGoal: boolean;
  /** 대응표에 있는 직무라 과목·자격증·비교과와 이을 수 있는지 */
  linked: boolean;
  /** "목표: ○○" 또는 목표를 고르라는 문장 */
  title: string;
  /** 결론 한 문장. 화면에서 졸업 시기를 말하는 곳은 여기 하나다 */
  conclusion: string;
  tone: 'ok' | 'warn';
  /** 목표 준비 정도(연결 자료가 있을 때만) */
  prep: { total: number; done: number; planned: number; missing: number } | null;
  /** 결론 아래 보조 한 줄(연결 자료 없음, 목표 없이도 쓸 수 있음) */
  note: string | null;
}

/** 졸업 시기 문장(목표 준비를 붙이기 전) */
export function graduationSentence(outcome: CheckPanelView['outcome'], fallback: string): string {
  if (!outcome) return fallback;
  if (outcome.complete) return g.ok(outcome.date);
  return outcome.later ? g.later(outcome.later, outcome.reason ?? '', outcome.more) : g.hard(outcome.date, outcome.reason ?? '', outcome.more);
}

/** 목표 준비 한 줄: "목표 준비 13개 · 마침 0 · 로드맵에 있음 7 · 없음 6". 머리·진단·홈이 함께 쓴다 */
export const prepLine = (p: { total: number; done: number; planned: number; missing: number }): string => g.prep(p.total, p.done, p.planned, p.missing);

export function buildGoalHead(input: { goal: RoadmapGoal; links: GoalLinks | null; panel: Pick<CheckPanelView, 'outcome' | 'headline' | 'verdict'>; /** 목표 준비 자료를 아직 받지 못했을 때(다 받았으면 null) */ waiting?: 'loading' | 'failed' | null }): GoalHeadView {
  const { goal, links, panel } = input;
  const base = graduationSentence(panel.outcome, panel.headline);
  const tone = panel.verdict.tone;
  if (goal.kind === 'none') return { hasGoal: false, linked: false, title: g.emptyTitle, conclusion: base, tone, prep: null, note: g.noGoalSub };
  if (goal.kind === 'text') return { hasGoal: true, linked: false, title: g.title(goal.text), conclusion: base, tone, prep: null, note: g.textOnly };
  const prep = links && links.total > 0 ? { total: links.total, done: links.done, planned: links.planned, missing: links.missing } : null;
  return {
    hasGoal: true,
    linked: true,
    title: g.title(goal.job.name),
    // AC-1: 결론은 졸업 시기 한 문장, 목표 준비는 아래 한 줄에 세 숫자로(전체 = 마침 + 로드맵에 있음 + 없음). 진단·홈과 같은 글자
    conclusion: base,
    tone,
    prep,
    note: input.waiting ? (input.waiting === 'loading' ? g.prepLoading : g.prepFailed) : prep ? prepLine(prep) : g.prepNone,
  };
}

export interface AutoProposalView {
  /** 제안 한 줄. 내 로드맵의 결론과 다른 말을 하는 것처럼 보이지 않게 "자동으로 …하면"으로 쓴다 */
  text: string;
  /** 펼치기 버튼 글자("차이 18곳 보기" / "자동 배치 보기") */
  open: string;
  /** "이대로 바꾸기"를 보일지(자동 배치가 되고 내 로드맵과 다를 때) */
  canAdopt: boolean;
  diff: number;
}

/** 자동 배치 제안: 내 로드맵의 졸업 학기(outcome)와 자동 배치 안의 졸업 학기를 견줘 한 줄로 */
export function autoProposal(screen: Pick<AutoPlanScreen, 'plan' | 'diff'>, outcome: CheckPanelView['outcome']): AutoProposalView {
  const p = g.proposal;
  const diff = screen.diff.count;
  const open = diff > 0 ? p.diff(diff) : p.open;
  const v = screen.plan.verdict;
  if (!v.ok) return { text: p.hard, open: p.open, canAdopt: false, diff };
  const date = degreeText(v.graduation);
  const mineTerm = outcome ? (outcome.complete ? outcome.term : (outcome.laterTerm ?? outcome.term)) : null;
  let text: string;
  if (outcome?.complete) text = mineTerm !== null && v.graduation.term < mineTerm ? p.earlier(date) : diff > 0 ? p.same : p.identical;
  else text = mineTerm !== null && v.graduation.term < mineTerm ? p.fillEarlier(date) : p.fill(date);
  return { text, open, canAdopt: diff > 0, diff };
}
