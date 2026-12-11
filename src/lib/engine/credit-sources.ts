// 정규 수강신청 말고 학점을 받는 제도의 계산: K-MOOC 이수 시간 → 학점, 제도별 한도, 자격.
// 규칙은 src/data/rules/credit-sources.json(lib/curriculum/credit-sources.ts). 학기 순번·평점·휴학 여부는 인자로 받는다(오늘 날짜를 읽지 않는다).
import { creditSources, sourceRule, type CreditSourceRule, type CreditSources } from '../curriculum/credit-sources';

/**
 * K-MOOC 이수 시간으로 받는 학점(6241 "이수시간에 따른 학점 인정시간"). 동영상 시간(분)이나 학습인정시간(시간) 가운데 적은 쪽으로 판단한다.
 * 1학점 = 375분·15시간, 2학점 = 750분·30시간, 3학점 = 1,125분·45시간. 모자라면 0.
 */
export function kmoocCreditsFor(time: { videoMinutes?: number; studyHours?: number }, data: CreditSources = creditSources()): number {
  const table = sourceRule('kmooc', data).hours ?? [];
  let best = 0;
  for (const row of table) {
    const byVideo = time.videoMinutes === undefined || time.videoMinutes >= row.videoMinutes;
    const byStudy = time.studyHours === undefined || time.studyHours >= row.studyHours;
    if ((time.videoMinutes !== undefined || time.studyHours !== undefined) && byVideo && byStudy) best = Math.max(best, row.credits);
  }
  return best;
}

export interface KmoocLimits {
  perCourse: number;
  perTerm: number;
  total: number;
  /** 졸업예정학기에 인정하는 최대 학점 */
  graduatingTerm: number;
  /** 조기취업·창업자 한도를 쓴 값인지 */
  earlyEmployed: boolean;
}

/**
 * K-MOOC 한도. 계산은 6241 학점인정 기준 표 값(과목당 3, 학기당 3, 재학 중 3, 본교 개발 강좌를 들으면 재학 중 6)을 쓴다.
 * 본문 문장(과목당 1학점, 학기당 1학점)과 다르다는 것은 규칙 파일 conflicts에 있다(화면에 "학교 확인 필요").
 * 조기취업·창업자를 고르면 과목당 3, 학기당 6, 재학 중 12.
 */
export function kmoocLimits(opts: { earlyEmployed?: boolean; anyInHouse?: boolean } = {}, data: CreditSources = creditSources()): KmoocLimits {
  const r = sourceRule('kmooc', data);
  const l = r.limits;
  if (opts.earlyEmployed && r.earlyEmployed) return { ...r.earlyEmployed, graduatingTerm: l.graduatingTerm ?? r.earlyEmployed.perTerm, earlyEmployed: true };
  return {
    perCourse: l.perCourse ?? 3,
    perTerm: l.perTerm ?? 3,
    total: opts.anyInHouse ? (l.totalWithInHouse ?? l.total ?? 3) : (l.total ?? 3),
    graduatingTerm: l.graduatingTerm ?? 3,
    earlyEmployed: false,
  };
}

/** 제도를 고를 수 없거나 조건이 붙는 까닭. 문장은 화면(content/ko.ts)이 만든다 */
export type EligibilityReason =
  /** 초과학기(9학기 이상)라 K-MOOC 인정 신청 불가 */
  | { kind: 'overtime'; term: number; from: number }
  /** 학점교류 자격 학기(3~7학기) 앞 */
  | { kind: 'term-before'; term: number; from: number }
  /** 학점교류 8학기 이상: 졸업에 꼭 필요할 때만(담당자 상담) */
  | { kind: 'term-consult'; term: number; from: number }
  /** 평점 기준 미달 */
  | { kind: 'gpa'; gpa: number; min: number }
  /** 평점을 아직 모름(성적 기록 없음) */
  | { kind: 'gpa-unknown'; min: number }
  /** 휴학 중(또는 그 방학 뒤 휴학 예정) */
  | { kind: 'on-leave' }
  /** 상상더학기: 2학기가 아님 */
  | { kind: 'not-second-term' }
  /** 상상더학기: 하계 졸업(수료) 예정자(8학기차 이상) */
  | { kind: 'summer-graduation'; term: number }
  /** 상상더학기: 2학기 휴학 예정자 */
  | { kind: 'leave-next' }
  /** 참가에 필요한 이수 학기 미달 */
  | { kind: 'min-terms'; need: number; done: number };

export interface Eligibility {
  /** false면 그 제도를 고를 수 없다(로드맵에는 넣되 점검이 알린다) */
  ok: boolean;
  /** 막지는 않지만 알릴 조건(8학기 이상 상담 등) */
  reasons: EligibilityReason[];
}

/** 이 학기를 마친 뒤부터 초과학기(9학기 이상, 등록금납부 6244) */
const OVERTIME_FROM = 9;

/** K-MOOC: 초과학기자는 인정 신청 불가 */
export function kmoocEligibility(term: number): Eligibility {
  return term >= OVERTIME_FROM ? { ok: false, reasons: [{ kind: 'overtime', term, from: OVERTIME_FROM }] } : { ok: true, reasons: [] };
}

/**
 * 타대학 학점교류 자격(6240): 3~7학기 재학생, 평균 평점 3.0 이상, 휴학생 제외. 8학기 이상은 졸업에 꼭 필요할 때만(막지 않고 상담 안내).
 * term은 그 학기의 재학 학기 순번(계절학기는 바로 앞 정규 학기 순번), gpa는 그 학기 직전까지의 평점.
 */
export function exchangeEligibility(input: { term: number; gpa: number | null; onLeave: boolean }, data: CreditSources = creditSources()): Eligibility {
  const e = sourceRule('exchange', data).exchangeEligibility ?? { fromTerm: 3, toTerm: 7, minGpa: 3, consultFromTerm: 8 };
  const reasons: EligibilityReason[] = [];
  let ok = true;
  if (input.term < e.fromTerm) {
    reasons.push({ kind: 'term-before', term: input.term, from: e.fromTerm });
    ok = false;
  } else if (input.term >= e.consultFromTerm) reasons.push({ kind: 'term-consult', term: input.term, from: e.consultFromTerm });
  if (input.gpa === null) reasons.push({ kind: 'gpa-unknown', min: e.minGpa });
  else if (input.gpa < e.minGpa) {
    reasons.push({ kind: 'gpa', gpa: input.gpa, min: e.minGpa });
    ok = false;
  }
  if (input.onLeave) {
    reasons.push({ kind: 'on-leave' });
    ok = false;
  }
  return { ok, reasons };
}

/**
 * 상상더학기 자격(6223): 2학기 등록 예정 재학생. 하계 졸업(수료) 예정자(8학기차 이상)와 2학기 휴학 예정자는 제외.
 * semester는 상상더학기를 붙일 학기(2학기여야 함), prevTerm은 바로 앞 1학기의 재학 학기 순번.
 * summerGraduation은 앞 1학기를 마치고 졸업(수료)할 예정인지, leaveNext는 앞 1학기를 마치고 휴학할 예정인지.
 */
export function imagineEligibility(input: { semester: 1 | 2; prevTerm: number; summerGraduation: boolean; leaveNext: boolean }): Eligibility {
  const reasons: EligibilityReason[] = [];
  if (input.semester !== 2) reasons.push({ kind: 'not-second-term' });
  if (input.summerGraduation && input.prevTerm >= 8) reasons.push({ kind: 'summer-graduation', term: input.prevTerm });
  if (input.leaveNext) reasons.push({ kind: 'leave-next' });
  return { ok: reasons.length === 0, reasons };
}

/** 상상더학기 한도: 여름 최대 9학점, 2학기와 합쳐 그 학기 한도(18) 이내 */
export function imagineLimits(data: CreditSources = creditSources()): { perSummer: number; withSecondTerm: number } {
  const l = sourceRule('imagine-summer', data).limits;
  return { perSummer: l.perSummer ?? 9, withSecondTerm: l.withSecondTerm ?? data.termCap.base };
}

/** P/F로만 성적을 주는 제도(K-MOOC, 내가그린학기)는 등급을 적어도 평점에 넣지 않는다 */
export function countsInGpa(rule: Pick<CreditSourceRule, 'gpa'> | null): boolean {
  return rule?.gpa ?? true;
}
