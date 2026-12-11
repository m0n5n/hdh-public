// 계절학기 규칙 값(AF-5, src/data/rules/seasonal.json). auto-plan · check가 함께 쓴다(seasonal.ts와 따로 두어 서로 가져오는 고리를 막는다)
import seasonalJson from '../../data/rules/seasonal.json';

/** 이 학기(순번)를 마친 뒤 방학의 계절학기를 들을 수 있는 마지막 학기: 8학기 이내 재학생 · 휴학생 */
export const SEASONAL_ELIGIBLE_TERMS: number = seasonalJson.eligibleTerms;
/** 한 계절학기 최대 학점(규칙 데이터 값. 교육과정 공통 규칙 seasonalMaxCredits와 같다) */
export const SEASONAL_MAX_CREDITS: number = seasonalJson.maxCredits;

/** afterTerm학기 뒤 계절학기를 들을 수 있는지 */
export const seasonalEligible = (afterTerm: number): boolean => afterTerm <= SEASONAL_ELIGIBLE_TERMS;
