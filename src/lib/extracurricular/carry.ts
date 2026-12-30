// 학기마다 인정되는 비교과포인트와 이월.
// 학교 규정(비교과 포인트 https://hansung.ac.kr/hansung/6220/subview.do, FAQ https://hansung.ac.kr/hansung/6148/subview.do):
// - 한 학기에 인정되는 포인트는 perTermCap(200)까지다. 8학기 차(졸업 학기)·수료생·초과학기생은 finalTermCap(400)까지다
//   (비교과_포인트_규정_2026.md 2, 2026 HS 학생성공 비교과 교육과정 가이드북). 재학 학기 순번이 finalTermFrom(8) 이상이면 400으로 센다.
// - 최대 인정 포인트를 넘겨 취득하면 넘는 포인트는 carryOverCap(200)까지 바로 다음 학기로 넘어가고 나머지는 사라진다.
//   (FAQ: 3학년 1학기 500점 → 2학기로 200점 이월, 100점 소멸)
// - 넘어온 포인트가 그 학기 인정분을 먼저 채운다. 그 학기 활동으로 다시 넘는 포인트는 또 다음 학기로 넘어간다.
//   (FAQ: 200점을 넘겨받은 3학년 2학기에 300점 → 4학년 1학기로 200점 이월, 100점 소멸)
// - 이월은 학기 순번 기준(1학기 → 2학기, 2학기 → 다음 해 1학기). 휴학하면 복학 첫 학기에 반영된다. 그래서 재학 학기 순번으로 센다.

export interface TermPoints {
  /** 재학 학기 순번 */
  term: number;
  /** 그 학기 활동으로 받는(받을) 포인트 */
  earned: number;
}

export interface TermRecognition extends TermPoints {
  /** 앞 학기에서 넘어온 포인트 */
  carriedIn: number;
  /** 이 학기에 인정되는 포인트(넘어온 포인트 포함, termCap 이하) */
  recognized: number;
  /** 다음 학기로 넘어가는 포인트 */
  carriedOut: number;
  /** 사라지는 포인트 */
  lost: number;
  /** lost 가운데 넘겨받을 다음 학기가 없어 사라지는 포인트(마지막 학기) */
  noNextTerm: number;
}

export interface PointRules {
  perTermCap: number;
  /** 이 학기 순번부터는 finalTermCap까지 인정(8학기 차, 초과학기). 없으면 모든 학기 perTermCap */
  finalTermFrom?: number;
  finalTermCap?: number;
  /** 다음 학기로 넘길 수 있는 최대 포인트. 0이면 이월 없음 */
  carryOverCap: number;
}

/** 그 학기(재학 학기 순번)에 인정되는 최대 포인트 */
export function termCap(rules: PointRules, term: number): number {
  return rules.finalTermFrom !== undefined && rules.finalTermCap !== undefined && term >= rules.finalTermFrom ? rules.finalTermCap : rules.perTermCap;
}

/**
 * 남은 포인트를 학기마다 인정 한도까지 받을 때 걸리는 학기 수. 8학기째부터 한도가 달라 남은 점수를 한도로 나누지 않고 학기를 하나씩 센다.
 * used: 첫 학기 한도 가운데 이미 찬 만큼(넘어온 포인트)
 */
export function termsForPoints(rules: PointRules, remaining: number, completedTerms: number, used = 0): number {
  let left = remaining;
  let terms = 0;
  while (left > 0) {
    terms += 1;
    left -= Math.max(0, termCap(rules, completedTerms + terms) - (terms === 1 ? used : 0));
  }
  return terms;
}

/**
 * terms: 학기 순번 순서대로, 빠진 학기 없이(활동이 없는 학기는 earned 0으로) 넣는다.
 * carryIn: 첫 학기에 넘어오는 포인트(지난 학기에 한도를 넘겨 둔 포인트).
 * 마지막 학기에서 넘어갈 포인트는 받을 학기가 없으므로 사라진 것으로 센다.
 */
export function recognizePoints(terms: TermPoints[], rules: PointRules, carryIn = 0): TermRecognition[] {
  let incoming = Math.min(carryIn, rules.carryOverCap);
  return terms.map((t, i) => {
    const cap = termCap(rules, t.term);
    const fromCarry = Math.min(incoming, cap);
    const fromOwn = Math.min(t.earned, cap - fromCarry);
    const excess = t.earned - fromOwn;
    const last = i === terms.length - 1;
    const carriedOut = last ? 0 : Math.min(excess, rules.carryOverCap);
    const noNextTerm = last ? Math.min(excess, rules.carryOverCap) : 0;
    // 넘어온 포인트가 한 학기 인정 한도보다 많으면(이월 한도 > 학기 한도인 규칙) 넘는 만큼은 사라진다.
    const lost = excess - carriedOut + (incoming - fromCarry);
    const row: TermRecognition = { ...t, carriedIn: incoming, recognized: fromCarry + fromOwn, carriedOut, lost, noNextTerm };
    incoming = carriedOut;
    return row;
  });
}

/** first부터 last까지 빠진 학기 없이 채운 학기 목록 */
export function consecutiveTerms(first: number, last: number, earnedOf: (term: number) => number): TermPoints[] {
  const out: TermPoints[] = [];
  for (let term = first; term <= last; term++) out.push({ term, earned: earnedOf(term) });
  return out;
}

