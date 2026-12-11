// 사이트가 찾은 위험 신호: 판정 결과(engine), 로드맵 점검(roadmap), 트랙 바꾸면?(change)에서 고른다.
// 신호마다 물어볼 곳(상담 길찾기 주제)과 공유 범위가 정해져 있다. 문장과 질문은 화면 값(features/consult/viewModel)이 만든다.
import type { ChangeCheck } from '../change';
import type { Assessment } from '../engine/assess';
import type { RoadmapCheck } from '../roadmap/check';
import { regularTermsLeft } from '../roadmap/regular';
import type { TopicId } from './data';

export type RiskSignal =
  /** 지금 조합에서 전공으로 인정되지 않아 일반선택으로 넘어간 학점 */
  | { kind: 'converted-to-free'; credits: number; count: number }
  /** 트랙(전공)을 바꾸면 일반선택으로 넘어가는 학점 */
  | { kind: 'change-converted'; toUnit: string; credits: number }
  /** 트랙(전공)을 바꾸면 졸업이 늦어짐 */
  | { kind: 'change-later'; toUnit: string; extraTerms: number; label: string }
  /** 선택필수교양 영역을 덜 채움 */
  | { kind: 'liberal-areas'; done: number; min: number }
  /** 교양필수 묶음을 덜 채움 */
  | { kind: 'liberal-required'; groups: string[] }
  /** 로드맵대로면 한 학기에 기본 한도보다 많이 들어야 함 */
  | { kind: 'heavy-term'; term: number; credits: number; cap: number; onTime: boolean }
  /** 로드맵대로면 8학기보다 늦게 졸업 */
  | { kind: 'delayed'; label: string; delayedTerms: number }
  /** 로드맵에 최근 시간표에 열리지 않은 과목이 있음 */
  | { kind: 'not-recently-offered'; term: number; code: string; lastTerm: string | null }
  /** 로드맵에 그 학기에는 열리지 않는 과목이 있음 */
  | { kind: 'not-offered'; term: number; code: string; semester: 1 | 2 }
  /** 로드맵에 먼저 들을 과목 없이 넣은 과목이 있음 */
  | { kind: 'prerequisite'; term: number; code: string; requires: string }
  /** 비교과포인트를 남은 학기 안에 채우기 빠듯함 */
  | { kind: 'extracurricular-tight'; remaining: number; termsLeft: number; perTermCap: number }
  /** 평점이 졸업 기준보다 낮음 */
  | { kind: 'gpa-low'; value: number; min: number }
  /** 바꾸려는 전공의 과목을 일반선택으로 들어, 전공으로 인정되는지 확인해야 함(트랙 바꾸면?의 pending) */
  | { kind: 'change-pending'; toUnit: string; credits: number }
  /** 다음 트랙변경 신청이 신청 가능 학기의 마지막(예: 3~7학기 가운데 7학기)이라 마지막 기회일 수 있음 */
  | { kind: 'change-last-chance'; toUnit: string; term: number };
export type RiskKind = RiskSignal['kind'];

/** 공유 범위. 학생이 고른 범위만 공유 링크에 담긴다 */
export const SHARE_SCOPES = ['credits', 'roadmap', 'extracurricular', 'questions'] as const;
export type ShareScope = (typeof SHARE_SCOPES)[number];

/** 신호 → 물어볼 곳(상담 길찾기 주제) */
export const SIGNAL_TOPIC: Record<RiskKind, TopicId> = {
  'converted-to-free': 'category',
  'change-converted': 'track',
  'change-later': 'track',
  'liberal-areas': 'course-plan',
  'liberal-required': 'course-plan',
  'heavy-term': 'registration',
  delayed: 'graduation',
  'not-recently-offered': 'course-plan',
  'not-offered': 'course-plan',
  prerequisite: 'course-plan',
  'extracurricular-tight': 'extracurricular',
  'gpa-low': 'study',
  'change-pending': 'track',
  'change-last-chance': 'track',
};

/** 신호가 들어가는 공유 범위(학생이 그 범위를 골라야 링크에 담긴다) */
export const SIGNAL_SCOPE: Record<RiskKind, ShareScope> = {
  'converted-to-free': 'credits',
  'change-converted': 'credits',
  'change-later': 'credits',
  'liberal-areas': 'credits',
  'liberal-required': 'credits',
  'heavy-term': 'roadmap',
  delayed: 'roadmap',
  'not-recently-offered': 'roadmap',
  'not-offered': 'roadmap',
  prerequisite: 'roadmap',
  'extracurricular-tight': 'extracurricular',
  'gpa-low': 'credits',
  'change-pending': 'credits',
  'change-last-chance': 'credits',
};

/** 보여 줄 순서(앞이 더 급함) */
const ORDER: RiskKind[] = ['change-last-chance', 'change-pending', 'change-converted', 'change-later', 'delayed', 'heavy-term', 'gpa-low', 'converted-to-free', 'liberal-required', 'liberal-areas', 'not-offered', 'prerequisite', 'not-recently-offered', 'extracurricular-tight'];

export interface SignalInput {
  completedTerms: number;
  /** 이번 학기를 수강 중인지(대표 로드맵의 isAttending). 남은 학기 수는 regularTermsLeft 하나로 센다(V-1). 없으면 false */
  attending?: boolean;
  assessment: Assessment;
  /** 대표 로드맵 점검 결과(없으면 로드맵 신호를 찾지 않는다) */
  roadmap?: RoadmapCheck | null;
  /** 트랙 바꾸면? 화면에서 본 결과(없으면 바꾸기 신호를 찾지 않는다) */
  change?: ChangeCheck | null;
  /** 과목 학점(교과목 사전) */
  creditsOf: (code: string) => number;
  /** 학생이 이 바꾸기를 하려고 마음먹었는지(Student.plannedChange). 그때만 "마지막 기회" 신호를 낸다 */
  plannedChange?: boolean;
}

/** 한 종류의 신호가 너무 많이 나오지 않게 로드맵 과목 신호는 종류마다 2개까지 */
const PER_KIND = 2;

export function collectSignals(input: SignalInput): RiskSignal[] {
  const { assessment, roadmap, change, completedTerms, creditsOf } = input;
  const r = assessment.report;
  const out: RiskSignal[] = [];

  const converted = r.issues.flatMap((i) => (i.kind === 'converted-to-free' ? [i.code] : []));
  if (converted.length > 0) out.push({ kind: 'converted-to-free', credits: converted.reduce((s, c) => s + creditsOf(c), 0), count: converted.length });

  if (change?.credits && change.credits.convertedCredits > 0) out.push({ kind: 'change-converted', toUnit: change.toUnit.name, credits: change.credits.convertedCredits });
  if (change?.credits && change.credits.pendingCredits > 0) out.push({ kind: 'change-pending', toUnit: change.toUnit.name, credits: change.credits.pendingCredits });
  // 신청은 다음 학기에 적용되므로, 다음 학기(지금 + 1)가 신청 가능 학기의 끝이면 마지막 기회일 수 있다(학사운영팀 확인)
  const window = change?.route === 'track-change' ? change.conditions.find((c) => c.kind === 'enrolled-term') : undefined;
  if (input.plannedChange && change && window?.kind === 'enrolled-term' && window.status === 'met' && window.current >= window.to) out.push({ kind: 'change-last-chance', toUnit: change.toUnit.name, term: window.to });
  if (change?.graduation && change.graduation.extraTerms > 0) out.push({ kind: 'change-later', toUnit: change.toUnit.name, extraTerms: change.graduation.extraTerms, label: change.graduation.label });

  const lib = r.liberalDetail;
  if (lib && !lib.done) {
    const groups = lib.required.filter((g) => !g.done).map((g) => g.label);
    if (groups.length > 0) out.push({ kind: 'liberal-required', groups });
    if (lib.distribution && lib.distribution.needAreas > 0) out.push({ kind: 'liberal-areas', done: lib.distribution.doneAreas, min: lib.distribution.minAreas });
  }

  if (r.gpa.ok === false && r.gpa.value !== null) out.push({ kind: 'gpa-low', value: r.gpa.value, min: r.gpa.min });

  const termsLeft = regularTermsLeft(completedTerms, input.attending ?? false);
  const ex = r.extracurricular;
  // 남은 학기를 다 써야(또는 그보다 더 써야) 채울 수 있으면 빠듯하다고 본다
  if (ex.remaining > 0 && termsLeft > 0 && ex.minTermsNeeded >= termsLeft) out.push({ kind: 'extracurricular-tight', remaining: ex.remaining, termsLeft, perTermCap: ex.perTermCap });

  if (roadmap && !roadmap.combinationError) {
    if (roadmap.delayedTerms > 0) out.push({ kind: 'delayed', label: roadmap.graduationLabel, delayedTerms: roadmap.delayedTerms });
    const count: Partial<Record<RiskKind, number>> = {};
    const push = (s: RiskSignal) => {
      if ((count[s.kind] ?? 0) >= PER_KIND) return;
      if (out.some((o) => o.kind === s.kind && 'code' in o && 'code' in s && o.code === s.code)) return;
      count[s.kind] = (count[s.kind] ?? 0) + 1;
      out.push(s);
    };
    for (const t of roadmap.terms) {
      if (t.past) continue;
      for (const p of t.problems) {
        if (p.kind === 'over-credit-cap') push({ kind: 'heavy-term', term: p.term, credits: p.credits, cap: p.cap, onTime: roadmap.delayedTerms === 0 });
        else if (p.kind === 'not-recently-offered') push({ kind: 'not-recently-offered', term: p.term, code: p.code, lastTerm: p.offering.lastTerm ?? null });
        else if (p.kind === 'not-offered') push({ kind: 'not-offered', term: p.term, code: p.code, semester: p.semester });
        else if (p.kind === 'prerequisite') push({ kind: 'prerequisite', term: p.term, code: p.code, requires: p.requires });
      }
    }
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** 신호를 같은 종류끼리 구별하는 열쇠(질문 고치기·칩에 쓴다) */
export function signalKey(s: RiskSignal): string {
  return 'code' in s ? `${s.kind}:${s.code}` : 'term' in s ? `${s.kind}:${s.term}` : s.kind;
}
