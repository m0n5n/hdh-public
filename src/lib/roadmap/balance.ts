// 자동 배치 고르기(AM-1): 앞 학기부터 채운 배치(auto-plan.ts)의 과목 묶음은 그대로 두고, 학기만 옮기거나 맞바꿔 학기마다 고르게 한다.
// 과목을 더하거나 빼지 않고 처음 배치가 쓴 마지막 학기를 넘기지 않으므로, 졸업 시기와 남은 학점은 처음 배치와 같다.
//
// 꼭 지킬 것: 개설 학기, 학기 한도, 공식 선수과목(부르는 쪽이 allowed · requires로 넘긴다), 학생이 고른 과목(fixed)은 그 학기에 그대로.
// 지키려고 애쓸 것(앞의 것이 먼저): ③ 한 학기 전공기초·전공필수 4과목 이하 ④ 이수 학년보다 두 학년 이상 이르지 않게 ⑤ 이어지는 과목은 앞 편부터(AN-1) ⑥ 학기 학점을 고르게.
// 그다음은 마지막 학기에 필수를 남기지 않기, 이수 학년에 가깝게, 처음 배치에서 덜 움직이기. 같은 입력이면 늘 같은 결과(난수 없음).
import { EARLY_YEARS, gradeOfTerm } from '../curriculum/course-year';

/** 한 학기 전공기초·전공필수의 권장 상한. 진단(review.ts)도 이 수를 넘으면 "몰려 있어요"라고 한다 */
export const REQUIRED_PER_TERM = 4;

export interface Unit {
  /** 지금 학기 순번 */
  term: number;
  credits: number;
  /** 전공기초·전공필수 */
  required: boolean;
  /** 2026년 시간표의 이수 학년. 자료가 없으면 null */
  year: number | null;
  /** 갈 수 있는 학기(개설 학기). 고정 과목은 지금 학기 하나 */
  allowed: readonly number[];
  /** 이 과목보다 앞 학기에 있어야 하는 다른 칸(배열 순번) */
  requires: readonly number[];
  /** 되도록 이 과목보다 앞 학기에 둘 칸(Ⅰ → Ⅱ, 수업계획서의 권장 선수과목). 지키지 못해도 배치는 된다 */
  after?: readonly number[];
}

export interface BalanceTerm {
  term: number;
  cap: number;
}

// 앞 조건 하나를 어기는 값이 뒤 조건을 모두 어긴 값보다 크게 둔다(과목 40개 · 학기 12개 · 학기 21학점 안에서)
const W_HEAVY = 1e9;
const W_EARLY = 1e7;
const W_ORDER = 1e6;
const W_LEVEL = 1e3;
/** 이수 학년보다 한 학년 이른 것(2학년 과목을 1학년에). 학점 고르기보다 앞서지만, 한 학기가 눈에 띄게 비면서까지 지키지는 않는다(D-058) */
const W_SOON = 3e4;
const W_LAST_REQUIRED = 5e3;
const W_YEAR = 20;
const W_MOVE = 1;

const isEarly = (u: Unit, term: number) => u.year !== null && u.year - gradeOfTerm(term) >= EARLY_YEARS;
/** 앞 두 학년에서만 본다: 3학년이 4학년 과목을 듣는 것은 흔하고, 막으면 다음 학기가 고를 칸으로만 찬다 */
const isSoon = (u: Unit, term: number) => gradeOfTerm(term) <= 2 && u.year !== null && u.year > gradeOfTerm(term);

/** 칸마다 새 학기 순번을 돌려준다(입력은 바꾸지 않는다) */
export function balanceUnits(units: readonly Unit[], terms: readonly BalanceTerm[]): number[] {
  const at = units.map((u) => u.term);
  if (terms.length < 2 || units.length === 0) return at;
  const capOf = new Map(terms.map((t) => [t.term, t.cap]));
  const last = terms[terms.length - 1].term;
  const credits = new Map(terms.map((t) => [t.term, 0]));
  const required = new Map(terms.map((t) => [t.term, 0]));
  units.forEach((u) => {
    credits.set(u.term, (credits.get(u.term) ?? 0) + u.credits);
    if (u.required) required.set(u.term, (required.get(u.term) ?? 0) + 1);
  });
  const waiting = units.map((_, i) => units.flatMap((u, j) => (u.requires.includes(i) ? [j] : [])));

  // 학기 하나의 값과 칸 하나의 값을 더한 것이 전체 값이라, 옮길 때 바뀌는 두 학기와 그 칸만 다시 센다
  const termCost = (term: number, c: number, r: number) => Math.max(0, r - REQUIRED_PER_TERM) * W_HEAVY + c * c * W_LEVEL + (term === last ? r * W_LAST_REQUIRED : 0);
  const unitCost = (u: Unit, term: number) => (isEarly(u, term) ? W_EARLY : isSoon(u, term) ? W_SOON : 0) + (u.year === null ? 0 : Math.abs(u.year - gradeOfTerm(term)) * W_YEAR) + Math.abs(term - u.term) * W_MOVE;
  /** 선수과목 순서: 먼저 들을 칸은 앞 학기에, 이 칸을 기다리는 칸은 뒤 학기에. swap은 함께 옮기는 칸과 그 칸의 새 학기 */
  const ordered = (i: number, term: number, swap?: { j: number; term: number }) => {
    const where = (k: number) => (swap && k === swap.j ? swap.term : at[k]);
    return units[i].requires.every((r) => where(r) < term) && waiting[i].every((w) => where(w) > term);
  };
  /** 권장 순서(after)의 짝: [앞에 둘 칸, 뒤에 둘 칸] */
  const pairs = units.flatMap((u, i) => (u.after ?? []).filter((a) => a !== i).map((a) => [a, i] as const));
  const pairsOf = units.map((_, i) => pairs.filter((p) => p.includes(i)));
  /** i(와 맞바꿀 j)를 옮기면 줄어드는 권장 순서 어긋남의 값 */
  const orderGain = (i: number, to: number, j: number | null) => {
    const mine = j === null ? pairsOf[i] : [...pairsOf[i], ...pairsOf[j].filter((p) => !p.includes(i))];
    if (mine.length === 0) return 0;
    const next = (k: number) => (k === i ? to : k === j ? at[i] : at[k]);
    return mine.reduce((a, [x, y]) => a + (at[x] >= at[y] ? 1 : 0) - (next(x) >= next(y) ? 1 : 0), 0) * W_ORDER;
  };
  const can = (i: number, term: number) => units[i].allowed.includes(term);

  // 가장 많이 나아지는 한 걸음을 되풀이한다. 값이 걸음마다 줄어들어 반드시 끝난다(걸음 수 한도는 안전장치)
  for (let step = 0; step < units.length * 6; step++) {
    let best: { gain: number; i: number; to: number; j: number | null } | null = null;
    const consider = (gain: number, i: number, to: number, j: number | null) => {
      if (gain > 0 && (!best || gain > best.gain)) best = { gain, i, to, j };
    };
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const from = at[i];
      const cFrom = credits.get(from)!;
      const rFrom = required.get(from)!;
      const now = termCost(from, cFrom, rFrom) + unitCost(u, from);
      const ru = u.required ? 1 : 0;
      for (const { term: to } of terms) {
        if (to === from || !can(i, to)) continue;
        const cTo = credits.get(to)!;
        const rTo = required.get(to)!;
        const before = now + termCost(to, cTo, rTo);
        if (cTo + u.credits <= capOf.get(to)! && ordered(i, to)) {
          consider(before - termCost(from, cFrom - u.credits, rFrom - ru) - termCost(to, cTo + u.credits, rTo + ru) - unitCost(u, to) + orderGain(i, to, null), i, to, null);
        }
        for (let j = i + 1; j < units.length; j++) {
          const v = units[j];
          if (at[j] !== to || !can(j, from)) continue;
          const d = u.credits - v.credits;
          if (cTo + d > capOf.get(to)! || cFrom - d > capOf.get(from)!) continue;
          const rd = ru - (v.required ? 1 : 0);
          const gain = before + unitCost(v, to) - termCost(from, cFrom - d, rFrom - rd) - termCost(to, cTo + d, rTo + rd) - unitCost(u, to) - unitCost(v, from) + orderGain(i, to, j);
          if (gain <= 0 || (best && gain <= (best as { gain: number }).gain)) continue;
          if (ordered(i, to, { j, term: from }) && ordered(j, from, { j: i, term: to })) consider(gain, i, to, j);
        }
      }
    }
    if (!best) break;
    const { i, to, j } = best as { gain: number; i: number; to: number; j: number | null };
    const shift = (k: number, next: number) => {
      const u = units[k];
      const prev = at[k];
      credits.set(prev, credits.get(prev)! - u.credits);
      credits.set(next, credits.get(next)! + u.credits);
      if (u.required) {
        required.set(prev, required.get(prev)! - 1);
        required.set(next, required.get(next)! + 1);
      }
      at[k] = next;
    };
    const from = at[i];
    shift(i, to);
    if (j !== null) shift(j, from);
  }
  return at;
}
