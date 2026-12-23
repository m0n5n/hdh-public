// 전공 설계(/design) 화면 값(#75): 학과 소속 학생이 학과 전공을 이수하는 세 가지 방식(심화전공 / 학과 전공 + 부전공 / 학과 전공 + 제2전공)을
// 계산 엔진(assess)으로 센 값. 화면 컴포넌트는 그리기만 한다. 학과 소속이 아니면 계산하지 않는다(트랙제 학생은 안내문만 본다).
// 트랙 추천(/explore) 화면 값(AL-1): 점수와 근거는 lib/recommend가 세고, 여기서는 순서대로 줄과 문장을 만든다.
// 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { roadmapGoal } from '../../lib/career';
import type { Directory } from '../../lib/curriculum/directory';
import { BundleError, type Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { applyChange, assess, type Assessment, type Change } from '../../lib/engine';
import { itemRatios, rankTracks, REC_KEYS, recommendTracks, type RecKey, type Recommendation, type RecWeights, type TrackCandidate } from '../../lib/recommend';
import { graduationCalendar, inProgressOf, withCombination, type Roadmap } from '../../lib/roadmap';
import { courseName, unitName } from '../names';

export type DesignOptionId = 'deep' | 'convergence-2' | 'convergence-1';
export const DESIGN_OPTION_IDS: readonly DesignOptionId[] = ['deep', 'convergence-2', 'convergence-1'];

/** 함께 이수할 전공 후보(프로토타입: 세 트랙) */
export const DESIGN_PARTNERS = [
  ['track-bigdata', '빅데이터트랙'],
  ['track-econ-fin', '경제금융투자트랙'],
  ['track-biz-econ', '기업ㆍ경제분석트랙'],
] as const;
export type DesignPartnerId = (typeof DESIGN_PARTNERS)[number][0];

const DESC: Record<DesignOptionId, string> = { deep: '학과 전공 하나를 깊게', 'convergence-2': '학과 전공 + 부전공', 'convergence-1': '학과 전공 + 제2전공' };

/** 학생이 이미 고른 전공은 후보에서 뺀다(같은 전공을 두 번 고르면 규칙 묶음을 만들 수 없다) */
export function designPartners(student: Pick<Student, 'slots'>): readonly (readonly [DesignPartnerId, string])[] {
  const mine = new Set<string>(Object.values(student.slots).filter((x): x is string => !!x));
  return DESIGN_PARTNERS.filter(([id]) => !mine.has(id));
}

export interface DesignOption {
  id: DesignOptionId;
  name: string;
  desc: string;
  x: Assessment;
}

export interface DesignView {
  partners: readonly (readonly [DesignPartnerId, string])[];
  /** 계산에 쓴 함께 이수할 전공(고른 것이 후보에 없으면 첫 후보) */
  partner: DesignPartnerId | null;
  /** 맨 앞 = 지금(심화전공). 조합을 만들 수 없는 방식은 빠진다 */
  options: DesignOption[];
}

/**
 * 세 가지 방식의 판정. 학과 소속이 아니면 null(계산하지 않는다).
 * 조합 오류(BundleError)가 나는 방식은 목록에서 빼고, 다른 오류는 그대로 던진다.
 */
export function buildDesign(input: { student: Student; cur: Curriculum; isDept: boolean; partner?: string | null; withMd?: boolean }): DesignView | null {
  const { student, cur } = input;
  if (!input.isDept) return null;
  const partners = designPartners(student);
  const partner = partners.find(([id]) => id === input.partner)?.[0] ?? partners[0]?.[0] ?? null;
  const md: Change['additions'] = input.withMd ? [{ type: 'md', unit: 'md-privacy' }] : [];
  const options = DESIGN_OPTION_IDS.flatMap((id): DesignOption[] => {
    if (id !== 'deep' && !partner) return [];
    const change: Change =
      id === 'deep' ? { program: 'deep', additions: md } : id === 'convergence-2' ? { program: 'convergence-2', slots: { minor: partner! }, additions: md } : { program: 'convergence-1', slots: { secondary: partner! }, additions: md };
    try {
      const x = assess(applyChange(student, change), cur);
      return [{ id, name: x.report.programName, desc: DESC[id], x }];
    } catch (e) {
      if (e instanceof BundleError) return [];
      throw e;
    }
  });
  return { partners, partner, options };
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
