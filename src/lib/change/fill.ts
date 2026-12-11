// "학점 채우는 방법": 남은 학점이 정규 학기(기본 한도)만으로 모자랄 때, 학교 제도로 어디까지 채울 수 있는지 센다.
// 규칙은 src/data/rules/credit-sources.json과 common.json registration(계절학기 6학점). 문장은 만들지 않는다(features가 content/ko.ts로).
// 졸업 내비와 트랙 바꾸면?이 graduationOutlook 결과에 붙여 쓴다.
import { creditSources, sourceRule, type CreditSources } from '../curriculum/credit-sources';
import type { Student } from '../curriculum/schema';
import { kmoocLimits } from '../engine/credit-sources';
import { NORMAL_TERMS, termLabel } from '../engine/graduation';
import type { GraduationOutlook } from './index';

export type FillMethodId = 'seasonal' | 'exchange-seasonal' | 'kmooc' | 'cyber' | 'imagine-summer' | 'my-semester';

export interface FillMethod {
  id: FillMethodId;
  /** 정규 학기 기본 한도 밖에서 더 들을 수 있는 학점(남은 정규 학기 동안). 학기 한도 안 제도는 0 */
  extra: number;
  /** 지금 모자란 학점 가운데 이 방법으로 채울 수 있는 학점(채울 수 있는 영역만 센다) */
  usable: number;
  /** 이 방법으로 채울 수 있는 영역. 전공은 학과 승인(전공 인정 요청)이 있어야 하면 majorNeedsApproval */
  fills: { major: boolean; liberal: boolean; free: boolean };
  majorNeedsApproval: boolean;
  /** 학기 한도(수강신청 학점) 안에서 세는지 */
  insideCap: boolean;
  /** 다른 방법과 한도를 함께 쓰는지(학점교류 계절은 계절학기 6학점 안) */
  sharedWith: FillMethodId | null;
  /** 원문 값이 서로 달라 학교 확인이 필요한 제도 */
  unverified: boolean;
}

export interface CreditFillPlan {
  /** 정규 학기(기본 한도)만으로 모자라는지 */
  needed: boolean;
  remaining: number;
  regularCapacity: number;
  /** 정규 학기만으로 모자란 학점 */
  gap: number;
  /** 모자란 학점의 영역(전공·교양·일반선택, other는 졸업 130학점만 모자란 몫이라 어느 영역이든 됨) */
  areas: { major: number; liberal: number; free: number; other: number };
  methods: FillMethod[];
  /** 계절학기와 K-MOOC를 다 쓰면 남는 학점과 그때의 졸업 학기 */
  withMethods: { gapLeft: number; graduationTerm: number; label: string; delayedTerms: number };
  /** 정규 학기 기본 한도로만 들을 때의 졸업 학기 */
  regularOnly: { graduationTerm: number; label: string; delayedTerms: number };
}

const at = (term: number) => ({ graduationTerm: term, label: termLabel(term), delayedTerms: term - NORMAL_TERMS });

/**
 * outlook(lib/change graduationOutlook)의 남은 학점으로 "학점 채우는 방법"을 센다.
 * 계절학기(여름·겨울 각 6, 타대학 학점교류 계절 포함)와 K-MOOC(학기 한도 밖, 자율교양만)만 학기 한도 밖 학점을 더한다.
 * 외부사이버·상상더학기·내가그린학기는 학기 한도 안이라 학기 수를 줄이지 않고, 채울 수 있는 영역만 알린다.
 */
export function creditFillPlan(outlook: GraduationOutlook, student: Pick<Student, 'customRecords' | 'earlyEmployed'>, rules: CreditSources = creditSources()): CreditFillPlan {
  const report = outlook.assessment.report;
  const remaining = outlook.remainingCredits;
  const terms = outlook.regularTerms.length;
  const regularCapacity = terms * outlook.cap;
  const gap = Math.max(0, remaining - regularCapacity);
  const liberalGap = Math.max(0, report.liberal.required - report.liberal.earned, report.liberalDetail?.gapCredits ?? 0);
  const freeGap = Math.max(0, report.free.required - report.free.earned);
  const major = report.remaining.majorCredits;
  const other = Math.max(0, remaining - (major + liberalGap + freeGap));
  const areas = { major, liberal: liberalGap, free: freeGap, other };

  // K-MOOC: 남은 정규 학기 학기당 한도, 재학 중 한도에서 이미 받은 학점을 뺀다. 초과학기(9학기 이상)는 인정 신청 불가라 정규 학기만 센다
  const anyInHouse = (student.customRecords ?? []).some((c) => c.source === 'kmooc' && c.inHouse);
  const k = kmoocLimits({ earlyEmployed: student.earlyEmployed, anyInHouse }, rules);
  const kUsed = (student.customRecords ?? []).filter((c) => c.source === 'kmooc').reduce((a, c) => a + c.credits, 0);
  const kExtra = Math.max(0, Math.min(k.perTerm * terms, k.total - kUsed));
  const seasonalExtra = outlook.seasons * outlook.seasonalMax;
  const exchange = sourceRule('exchange', rules);

  const usableFor = (fills: FillMethod['fills'], extra: number) =>
    Math.min(extra, (fills.major ? areas.major : 0) + (fills.liberal ? areas.liberal : 0) + (fills.free ? areas.free : 0) + areas.other, gap);
  const method = (id: FillMethodId, extra: number, fills: FillMethod['fills'], o: Partial<FillMethod> = {}): FillMethod => ({
    id,
    extra,
    usable: usableFor(fills, extra),
    fills,
    majorNeedsApproval: false,
    insideCap: extra === 0,
    sharedWith: null,
    unverified: false,
    ...o,
  });
  const all = { major: true, liberal: true, free: true };
  const methods: FillMethod[] = [
    method('seasonal', seasonalExtra, all),
    method('exchange-seasonal', Math.min(seasonalExtra, outlook.seasons * (exchange.limits.perSeason ?? 0)), all, { majorNeedsApproval: true, sharedWith: 'seasonal', insideCap: false }),
    method('kmooc', kExtra, { major: false, liberal: true, free: false }, { insideCap: false, unverified: sourceRule('kmooc', rules).conflicts.length > 0 }),
    { ...method('cyber', 0, { major: false, liberal: true, free: false }), usable: 0, unverified: true },
    { ...method('imagine-summer', 0, all), usable: 0 },
    { ...method('my-semester', 0, all, { majorNeedsApproval: true }), usable: 0 },
  ];

  // K-MOOC를 먼저 교양·남은 몫에 쓰고, 나머지를 계절학기로 채운다(둘은 한도가 따로다)
  const kUse = Math.min(kExtra, areas.liberal + areas.other, gap);
  const sUse = Math.min(seasonalExtra, gap - kUse);
  const gapLeft = gap - kUse - sUse;
  const done = outlook.completedTerms;
  const byRegular = Math.max(NORMAL_TERMS, done + Math.ceil(remaining / outlook.cap));
  const byMethods = gapLeft > 0 ? Math.max(NORMAL_TERMS, done + terms + Math.ceil(gapLeft / outlook.cap)) : Math.max(NORMAL_TERMS, done + terms);
  return {
    needed: gap > 0,
    remaining,
    regularCapacity,
    gap,
    areas,
    methods,
    withMethods: { gapLeft, ...at(Math.min(byRegular, byMethods)) },
    regularOnly: at(byRegular),
  };
}
