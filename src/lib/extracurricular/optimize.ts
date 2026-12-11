// 비교과 포인트 최적 조합. plan.ts(점수 순으로 앞 학기부터 채움)는 그대로 두고, 학생이 고른 목표에 맞춰 프로그램 묶음을 따로 고른다.
// 계산 규칙(정수계획 라이브러리 없이):
// 1) 한성인재인증 목표: 영역마다 지정 프로그램 2개(서로 다른 이름)와 영역 포인트를 채우는 프로그램을 탐욕으로 고른다(회차 적은 것, 같으면 id 순).
// 2) 부족한 역량 목표: 부족한 역량마다 그 역량을 키우는 프로그램이 하나도 없으면 하나를 넣는다.
// 3) 졸업 포인트 목표: 학기마다 남은 인정 한도 안에서 남은 포인트를 채우는 배낭 문제 DP(5포인트 단위, 학교 프로그램 포인트가 모두 5의 배수).
//    비용 = 시간 아끼기 목표면 회차 수 × 10, 아니면 프로그램 하나에 10. 시험 기간과 운영 기간이 겹치면 +5(감점만, 막지 않음),
//    부족한 역량 목표면 그 역량을 키우는 프로그램 −3. 자격증(교외)은 비용을 크게 두어 프로그램만으로 모자랄 때만 들어간다.
// 4) 교환 개선: 고른 프로그램을 같은 학기에서 포인트가 같거나 많고 비용이 더 낮은 프로그램으로 바꿀 수 있으면 바꾼다.
// 한 학기에는 인정 한도(cap − filled)를 넘겨 넣지 않으므로 이월로 사라지는 포인트가 없다. 같은 입력이면 늘 같은 답이다(동점은 id 순).
// 역량별 포인트는 프로그램 포인트를 핵심역량 지수(%)대로 나눈 값으로 어림한다(지수가 없으면 역량 수로 똑같이 나눔). 학교가 역량 포인트를 나누는 방식은 확인 필요.
import { z } from 'zod';
import sessionsJson from '../../data/extracurricular/sessions.json';
import type { ExCatalog } from './load';
import { isEligible } from './recommend';
import type { ExProgram, Period } from './schema';
import { matchDesignated } from './talent';

// ---------- 회차 수 자료 ----------
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SessionFileSchema = z.object({
  asOf: DateSchema,
  items: z.record(
    z.string(),
    z.object({
      sessions: z.number().int().min(1).optional(),
      runs: z.array(z.object({ no: z.string(), sessions: z.number().int().min(1), operate: z.object({ from: DateSchema, to: DateSchema }).nullable() })),
      weights: z.record(z.string(), z.number().min(0).max(100)).optional(),
    }),
  ),
});
export type SessionInfo = z.infer<typeof SessionFileSchema>['items'][string];
export interface SessionData {
  asOf: string;
  byId: Map<string, SessionInfo>;
}

export function parseSessions(raw: unknown): SessionData {
  const r = SessionFileSchema.safeParse(raw);
  if (!r.success) throw new Error(`비교과 회차 자료 형식 오류: extracurricular/sessions.json\n${z.prettifyError(r.error)}`);
  return { asOf: r.data.asOf, byId: new Map(Object.entries(r.data.items)) };
}
let cachedSessions: SessionData | null = null;
export const loadSessions = (): SessionData => (cachedSessions ??= parseSessions(sessionsJson));

// ---------- 입력과 결과 ----------
export const OPTIMIZE_GOALS = ['points', 'talent', 'competency', 'time'] as const;
export type OptimizeGoal = (typeof OPTIMIZE_GOALS)[number];

/** DP의 포인트 단위 */
export const POINT_UNIT = 5;
export const COST = { perProgram: 10, perSession: 10, examOverlap: 5, weakBonus: 3, cert: 1000 } as const;

export interface OptTerm {
  /** 재학 학기 순번. 휴학 학기는 앞 학기 순번 + 0.5처럼 부르는 쪽이 정한다 */
  term: number;
  semester: 1 | 2;
  grade: number;
  /** 이 학기 인정 한도(휴학 학기는 휴학 중 한도) */
  cap: number;
  /** 이미 찬 인정분(넘어온 포인트 + 그대로 두는 계획) */
  filled: number;
  /** 이 학기에 그대로 두는 프로그램 id */
  keptIds: string[];
  /** 휴학 학기: 학교가 인정하는 프로그램만(교외 자격증은 넣지 않는다) */
  leave?: boolean;
  /** 달력 학기(운영 기간이 정해진 프로그램을 그 학기에만 넣는다). 없으면 열리는 학기로만 본다 */
  calendar?: { year: number; semester: 1 | 2 };
  /** 이 학기의 시험 기간(중간·기말) */
  examPeriods?: Period[];
}

export interface OptCandidate {
  id: string;
  name: string;
  kind: 'program' | 'cert';
  points: number;
  /** 시간 비용(회차 수). 자료가 없으면 1 */
  sessions: number;
  sessionsKnown: boolean;
  /** 역량 id → 비율(%) 합 100 */
  weights: Record<string, number>;
  /** program일 때만 */
  program?: ExProgram;
  /** 영역 id → 이 프로그램과 이름이 맞는 지정 프로그램 이름 */
  designated: Record<string, string>;
}

export interface TalentGoalArea {
  id: string;
  competencies: string[];
  /** 지금 영역 포인트(그대로 두는 계획 포함) */
  points: number;
  pointsNeeded: number;
  /** 이미 맞은 지정 프로그램 이름 */
  matched: string[];
  programsNeeded: number;
}

export interface OptimizeInput {
  candidates: OptCandidate[];
  terms: OptTerm[];
  /** 졸업 기준까지 그대로 두는 계획으로도 모자란 포인트 */
  need: number;
  goals: ReadonlySet<OptimizeGoal>;
  /** 이미 마쳤거나 그대로 두는 프로그램 id(다시 해도 되는 프로그램이 아니면 넣지 않는다) */
  used: ReadonlySet<string>;
  talent: TalentGoalArea[];
  /** 채울 부족한 역량 id */
  weak: string[];
  /** 오늘(YYYY-MM-DD). 신청이 끝난 운영분은 넣지 않는다 */
  today: string;
}

export type OptReason =
  | { kind: 'talent-program'; area: string; designated: string }
  | { kind: 'talent-points'; area: string }
  | { kind: 'competency'; competencies: string[] }
  | { kind: 'points' }
  | { kind: 'cert' };

export interface OptPick {
  term: number;
  id: string;
  name: string;
  kind: 'program' | 'cert';
  points: number;
  sessions: number;
  sessionsKnown: boolean;
  examOverlap: boolean;
  reasons: OptReason[];
}

export interface OptimizeResult {
  picks: OptPick[];
  /** 졸업 포인트 목표에서 채우지 못한 포인트 */
  left: number;
  /** 한성인재인증 목표에서 채우지 못한 영역 id */
  talentUnmet: string[];
}

// ---------- 후보 만들기 ----------
/** 역량 비율: 핵심역량 지수가 있으면 그것을 합 100으로, 없으면 역량 수로 똑같이 */
export function weightsOf(p: Pick<ExProgram, 'id' | 'competencies'>, sessions: SessionData): Record<string, number> {
  const w = sessions.byId.get(p.id)?.weights;
  const sum = w ? Object.values(w).reduce((a, v) => a + v, 0) : 0;
  if (w && sum > 0) return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, (v / sum) * 100]));
  return Object.fromEntries(p.competencies.map((c) => [c, 100 / p.competencies.length]));
}

/**
 * 프로그램 목록 → 후보(포인트 0, 외국인 유학생 대상은 뺀다). id 순.
 * units를 주면 특정 트랙·학과와 이어진 프로그램(p.units)은 그 단위 학생일 때만 넣는다(대상 자격, HDH 가정 — 확인 필요).
 */
export function programCandidates(catalog: ExCatalog, sessions: SessionData = loadSessions(), units?: readonly string[]): OptCandidate[] {
  return catalog.programs
    .filter((p) => p.points > 0 && !p.international && (!units || p.units.length === 0 || p.units.some((u) => units.includes(u))))
    .map((p) => {
      const info = sessions.byId.get(p.id);
      const designated: Record<string, string> = {};
      for (const a of catalog.talent.areas) {
        const d = matchDesignated(p.name, a.programs.map((x) => x.name));
        if (d) designated[a.id] = d;
      }
      return {
        id: p.id,
        name: p.name,
        kind: 'program' as const,
        points: p.points,
        sessions: info?.sessions ?? 1,
        sessionsKnown: info?.sessions !== undefined,
        weights: weightsOf(p, sessions),
        program: p,
        designated,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** 그 역량 묶음에 들어가는 포인트(비율대로) */
export const areaShare = (c: Pick<OptCandidate, 'points' | 'weights'>, competencies: readonly string[]): number =>
  (c.points * competencies.reduce((a, k) => a + (c.weights[k] ?? 0), 0)) / 100;

const overlaps = (a: Period, b: Period) => a.from <= b.to && b.from <= a.to;

/** 날짜 → 달력 학기(3~8월 1학기, 9~2월 2학기. 1·2월은 앞 해 2학기) */
export function calendarTermOf(date: string): { year: number; semester: 1 | 2 } {
  const [y, m] = date.split('-').map(Number);
  if (m >= 3 && m <= 8) return { year: y, semester: 1 };
  return m >= 9 ? { year: y, semester: 2 } : { year: y - 1, semester: 2 };
}

/** 이 학기에 넣을 수 있는지. 운영 기간이 정해진 프로그램은 그 달력 학기에 신청이 끝나지 않았을 때만 */
export function availableIn(c: OptCandidate, t: OptTerm, today: string): boolean {
  if (c.kind === 'cert') return !t.leave;
  const p = c.program!;
  if (!isEligible(p, t.semester, t.grade)) return false;
  if (p.runPeriod && t.calendar) {
    const run = calendarTermOf(p.runPeriod.from);
    if (run.year === t.calendar.year && run.semester === t.calendar.semester) {
      const closes = p.applyPeriod?.to ?? p.runPeriod.to;
      if (closes < today) return false;
    }
  }
  return true;
}

export const examOverlapIn = (c: OptCandidate, t: OptTerm): boolean => {
  const run = c.program?.runPeriod;
  if (!run || !t.calendar) return false;
  const rt = calendarTermOf(run.from);
  if (rt.year !== t.calendar.year || rt.semester !== t.calendar.semester) return false;
  return (t.examPeriods ?? []).some((e) => overlaps(run, e));
};

// ---------- 계산 ----------
export function optimizeActivities(input: OptimizeInput): OptimizeResult {
  const { goals, today } = input;
  const terms = [...input.terms].sort((a, b) => a.term - b.term);
  const room = new Map(terms.map((t) => [t.term, Math.max(0, t.cap - t.filled)]));
  const inTerm = new Map(terms.map((t) => [t.term, new Set(t.keptIds)]));
  const usedNow = new Set(input.used);
  const picks: OptPick[] = [];
  const weak = goals.has('competency') ? input.weak : [];
  const covers = (c: OptCandidate) => weak.filter((w) => (c.weights[w] ?? 0) > 0);

  const costOf = (c: OptCandidate, t: OptTerm): number => {
    if (c.kind === 'cert') return COST.cert;
    let cost = goals.has('time') ? c.sessions * COST.perSession : COST.perProgram;
    if (examOverlapIn(c, t)) cost += COST.examOverlap;
    if (covers(c).length > 0) cost -= COST.weakBonus;
    return cost;
  };
  const canUse = (c: OptCandidate, t: OptTerm): boolean =>
    availableIn(c, t, today) && !inTerm.get(t.term)!.has(c.id) && (!usedNow.has(c.id) || (c.kind === 'program' && c.program!.repeatable)) && c.points <= (room.get(t.term) ?? 0);

  const place = (c: OptCandidate, t: OptTerm, reasons: OptReason[]) => {
    picks.push({ term: t.term, id: c.id, name: c.name, kind: c.kind, points: c.points, sessions: c.kind === 'cert' ? 0 : c.sessions, sessionsKnown: c.kind !== 'cert' && c.sessionsKnown, examOverlap: examOverlapIn(c, t), reasons });
    room.set(t.term, (room.get(t.term) ?? 0) - c.points);
    inTerm.get(t.term)!.add(c.id);
    usedNow.add(c.id);
  };
  /** 가장 이른 학기에 넣는다. 넣지 못하면 false */
  const placeEarliest = (c: OptCandidate, reasons: OptReason[]): boolean => {
    const t = terms.find((x) => canUse(c, x));
    if (!t) return false;
    place(c, t, reasons);
    return true;
  };
  const programs = input.candidates.filter((c) => c.kind === 'program');
  const earliestCost = (c: OptCandidate) => {
    const t = terms.find((x) => canUse(c, x));
    return t ? costOf(c, t) : Infinity;
  };

  // 1) 한성인재인증
  const talent = input.talent.map((a) => ({ ...a, matched: [...a.matched] }));
  if (goals.has('talent')) {
    for (const a of talent) {
      while (a.matched.length < a.programsNeeded) {
        const best = programs
          .filter((c) => c.designated[a.id] && !a.matched.includes(c.designated[a.id]))
          .map((c) => ({ c, cost: earliestCost(c) }))
          .filter((x) => x.cost < Infinity)
          .sort((x, y) => x.cost - y.cost || y.c.points - x.c.points || x.c.id.localeCompare(y.c.id))[0];
        if (!best || !placeEarliest(best.c, [{ kind: 'talent-program', area: a.id, designated: best.c.designated[a.id] }])) break;
        a.matched.push(best.c.designated[a.id]);
        for (const b of talent) b.points += areaShare(best.c, b.competencies);
      }
    }
    for (const a of talent) {
      let guard = 0;
      while (a.points < a.pointsNeeded && guard++ < 50) {
        const best = programs
          .map((c) => ({ c, share: areaShare(c, a.competencies), cost: earliestCost(c) }))
          .filter((x) => x.share > 0 && x.cost < Infinity)
          .sort((x, y) => y.share / Math.max(1, y.cost) - x.share / Math.max(1, x.cost) || x.c.id.localeCompare(y.c.id))[0];
        if (!best || !placeEarliest(best.c, [{ kind: 'talent-points', area: a.id }])) break;
        for (const b of talent) b.points += areaShare(best.c, b.competencies);
      }
    }
  }

  // 2) 부족한 역량
  for (const w of weak) {
    if (picks.some((p) => (input.candidates.find((c) => c.id === p.id)?.weights[w] ?? 0) > 0)) continue;
    const best = programs
      .filter((c) => (c.weights[w] ?? 0) > 0)
      .map((c) => ({ c, cost: earliestCost(c) }))
      .filter((x) => x.cost < Infinity)
      .sort((x, y) => x.cost - y.cost || (y.c.weights[w] ?? 0) - (x.c.weights[w] ?? 0) || x.c.id.localeCompare(y.c.id))[0];
    if (best) placeEarliest(best.c, [{ kind: 'competency', competencies: covers(best.c) }]);
  }

  // 3) 졸업 포인트: 학기마다 배낭 문제 DP
  let left = Math.max(0, input.need - picks.reduce((a, p) => a + p.points, 0));
  if (goals.has('points')) {
    for (const t of terms) {
      if (left <= 0) break;
      const cap = Math.floor((room.get(t.term) ?? 0) / POINT_UNIT);
      const target = Math.min(cap, Math.ceil(left / POINT_UNIT));
      if (cap <= 0) continue;
      const items = input.candidates.filter((c) => c.points % POINT_UNIT === 0 && canUse(c, t));
      const chosen = knapsack(items.map((c) => ({ w: c.points / POINT_UNIT, cost: costOf(c, t) })), cap, target);
      for (const i of chosen) {
        const c = items[i];
        place(c, t, [c.kind === 'cert' ? { kind: 'cert' } : covers(c).length > 0 ? { kind: 'competency', competencies: covers(c) } : { kind: 'points' }]);
        left -= c.points;
      }
    }
    left = Math.max(0, left);

    // 4) 교환 개선(졸업 포인트로만 고른 것)
    for (const p of picks) {
      if (!p.reasons.every((r) => r.kind === 'points')) continue;
      const t = terms.find((x) => x.term === p.term)!;
      const cur = input.candidates.find((c) => c.id === p.id)!;
      const curCost = costOf(cur, t);
      const free = (room.get(t.term) ?? 0) + p.points;
      const better = programs
        .filter((c) => c.id !== p.id && c.points >= p.points && c.points <= free && availableIn(c, t, today) && !inTerm.get(t.term)!.has(c.id) && (!usedNow.has(c.id) || c.program!.repeatable))
        .map((c) => ({ c, cost: costOf(c, t) }))
        .filter((x) => x.cost < curCost)
        .sort((x, y) => x.cost - y.cost || x.c.points - y.c.points || x.c.id.localeCompare(y.c.id))[0];
      if (!better) continue;
      inTerm.get(t.term)!.delete(p.id);
      if (!input.used.has(p.id) && !picks.some((q) => q !== p && q.id === p.id)) usedNow.delete(p.id);
      room.set(t.term, free - better.c.points);
      inTerm.get(t.term)!.add(better.c.id);
      usedNow.add(better.c.id);
      Object.assign(p, { id: better.c.id, name: better.c.name, points: better.c.points, sessions: better.c.sessions, sessionsKnown: better.c.sessionsKnown, examOverlap: examOverlapIn(better.c, t) });
    }
  }

  const talentUnmet = goals.has('talent') ? talent.filter((a) => a.matched.length < a.programsNeeded || a.points < a.pointsNeeded).map((a) => a.id) : [];
  return { picks: picks.sort((a, b) => a.term - b.term || a.id.localeCompare(b.id)), left, talentUnmet };
}

/**
 * 0/1 배낭: 무게 합이 cap 이하이면서 target 이상인 묶음 가운데 비용이 가장 낮은 것(같으면 무게가 작은 것).
 * target에 닿을 수 없으면 무게가 가장 큰 묶음(같으면 비용이 낮은 것). 같은 비용이면 앞 항목을 먼저 쓴 묶음이 남는다.
 */
export function knapsack(items: readonly { w: number; cost: number }[], cap: number, target: number): number[] {
  const INF = Number.POSITIVE_INFINITY;
  const best: number[] = Array(cap + 1).fill(INF);
  best[0] = 0;
  const take: boolean[][] = items.map(() => Array(cap + 1).fill(false));
  items.forEach((it, i) => {
    if (it.w <= 0) return;
    for (let u = cap; u >= it.w; u--) {
      const v = best[u - it.w] + it.cost;
      if (v < best[u]) {
        best[u] = v;
        take[i][u] = true;
      }
    }
  });
  let pick = -1;
  for (let u = Math.max(0, target); u <= cap; u++) if (best[u] < INF && (pick < 0 || best[u] < best[pick])) pick = u;
  if (pick < 0) for (let u = cap; u >= 0; u--) if (best[u] < INF) {
    pick = u;
    break;
  }
  if (pick <= 0) return [];
  const out: number[] = [];
  let u = pick;
  for (let i = items.length - 1; i >= 0 && u > 0; i--) {
    if (take[i][u]) {
      out.push(i);
      u -= items[i].w;
    }
  }
  return out.sort((a, b) => a - b);
}
