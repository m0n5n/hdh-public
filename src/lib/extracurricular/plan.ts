// 졸업 기준(800포인트)까지 남은 비교과포인트를 앞으로 다닐 학기에 맞춤 프로그램으로 나눠 채운다.
// 학기 인정 한도(200포인트, 8학기 차부터 400포인트) 안에서 짠다. 이월(carry.ts)을 써도 한 학기에 인정되는 최대치는 같아서, 일부러 한도를 넘겨
// 다음 학기로 보내는 계획은 만들지 않는다. 이미 넘어온 포인트는 그 학기의 planned에 넣어 받는다(roadmap/draft.ts).
import { isEligible, type Recommendation } from './recommend';

export interface FutureTerm {
  /** 학기 순번(1학년 1학기 = 1) */
  term: number;
  semester: 1 | 2;
  /** 학년(1~4) */
  grade: number;
  /** 이미 찬 인정 한도: 앞 학기에서 넘어온 포인트 + 이미 계획한 포인트 */
  planned: number;
  /** 이 학기에 이미 계획한 프로그램 id */
  programIds: string[];
}

export interface PlanPick {
  term: number;
  programId: string;
  points: number;
}

export interface PointPlan {
  picks: PlanPick[];
  /** 프로그램으로 채우지 못한 포인트 */
  left: number;
}

/** 학기 목표를 넘어도 되는 폭. 이보다 더 넘기는 프로그램은 건너뛰고 다음 프로그램을 본다 */
export const TARGET_SLACK = 10;

/**
 * ranked: 점수 순 프로그램(rankPrograms). need: 아직 계획하지 않은 포인트. perTermCap: 학기 한도(숫자 또는 학기 순번 → 한도).
 * used: 로드맵에 이미 있는 프로그램 id(이미 마친 프로그램은 rankPrograms가 걸러 둔다).
 * 1) 학기마다 남은 포인트를 남은 학기 수로 나눈 만큼(10점 단위 올림)을 목표로, 점수가 높은 프로그램부터 넣는다.
 *    목표를 TARGET_SLACK보다 많이 넘기는 프로그램은 건너뛴다. 이때는 계획에 같은 프로그램을 두 번 넣지 않는다.
 * 2) 그래도 모자라면 학기 한도까지 한 번 더 채우고, 이때는 다시 해도 되는 프로그램(repeatable)을 다시 넣을 수 있다.
 * 어느 단계에서든 남은 포인트를 TARGET_SLACK보다 많이 넘기는 프로그램은 건너뛴다.
 * 포인트가 0인 프로그램과 외국인 유학생 대상 프로그램은 넣지 않는다.
 */
export function planPoints(ranked: Recommendation[], terms: FutureTerm[], need: number, perTermCap: number | ((term: number) => number), used: ReadonlySet<string> = new Set()): PointPlan {
  const capOf = (term: number) => (typeof perTermCap === 'number' ? perTermCap : perTermCap(term));
  const picks: PlanPick[] = [];
  const usedNow = new Set(used);
  const sums = new Map(terms.map((t) => [t.term, Math.min(t.planned, capOf(t.term))]));
  const inTerm = new Map(terms.map((t) => [t.term, new Set(t.programIds)]));
  let left = need;

  const fill = (t: FutureTerm, target: number, allowRepeat: boolean) => {
    for (const r of ranked) {
      const sum = sums.get(t.term) ?? 0;
      if (sum >= target || left <= 0) return;
      const p = r.program;
      if (p.points <= 0 || p.international || !isEligible(p, t.semester, t.grade)) continue;
      if (inTerm.get(t.term)?.has(p.id)) continue;
      if (usedNow.has(p.id) && !(allowRepeat && p.repeatable)) continue;
      if (sum + p.points > capOf(t.term)) continue;
      // 남은 포인트를 TARGET_SLACK보다 많이 넘기는 프로그램은 건너뛴다(더 작은 프로그램으로 채운다).
      if (p.points - left > TARGET_SLACK) continue;
      if (!allowRepeat && sum > 0 && sum + p.points > target + TARGET_SLACK) continue;
      picks.push({ term: t.term, programId: p.id, points: p.points });
      sums.set(t.term, sum + p.points);
      inTerm.get(t.term)?.add(p.id);
      usedNow.add(p.id);
      left -= p.points;
    }
  };

  const ordered = [...terms].sort((a, b) => a.term - b.term);
  ordered.forEach((t, i) => {
    if (left <= 0) return;
    const share = Math.ceil(left / (ordered.length - i) / 10) * 10;
    fill(t, Math.min(capOf(t.term), (sums.get(t.term) ?? 0) + share), false);
  });
  for (const t of ordered) if (left > 0) fill(t, capOf(t.term), true);

  return { picks: picks.sort((a, b) => a.term - b.term), left: Math.max(0, left) };
}
