// 상담 준비 카드 값 모으기(useConsult.ts → T-2에서 떼어 냄). 상담 준비 화면과 로그인 전 첫 화면의 카드 조각이 같은 함수를 쓴다.
// 계산은 lib/consult·lib/change·lib/roadmap. 상대 경로만 쓴다(테스트가 바로 가져온다).
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { Assessment } from '../../lib/engine';
import { checkChange, plannedRequest, type ChangeCheck, type ChangeRequest } from '../../lib/change';
import { buildCard, collectSignals, type ConsultCard } from '../../lib/consult';
import { checkRoadmap, isAttending, withCombination, type Roadmap } from '../../lib/roadmap';
import { basisAssessment } from '../status/basis';

/**
 * 상담 준비 카드. changeReq는 트랙 바꾸면? 화면에서 넘긴 바꾸기(없으면 바꾸려는 계획 plannedChange).
 * 바꾸려는 계획과 같은 바꾸기면 "바꾸려는 계획" 신호로 센다
 */
export function consultCardOf(input: { student: Student; assessment: Assessment; representative: Roadmap; cur: Curriculum; changeReq?: ChangeRequest | null }): ConsultCard {
  const { student, assessment, representative, cur } = input;
  const planned = plannedRequest(student);
  const changeReq = input.changeReq ?? planned;
  let change: ChangeCheck | null = null;
  try {
    change = changeReq ? checkChange(student, changeReq, cur) : null;
  } catch {
    change = null;
  }
  const roadmapCheck = checkRoadmap(student, representative, cur);
  const plannedChange = !!planned && !!change && change.request.type === 'slot' && change.request.unit === planned.unit;
  const creditsOf = (code: string) => cur.catalog.get(code)?.credits ?? 3;
  const signals = collectSignals({ completedTerms: student.completedTerms, attending: isAttending(student, representative), assessment, roadmap: roadmapCheck, change, creditsOf, plannedChange });
  // AC-1 "답은 하나": 카드의 남은 학점·총학점은 홈·졸업요건과 같은 판정(이번 학기 수강 중 포함, features/status/basis.ts)으로,
  // 졸업 학기는 대표 로드맵 점검(홈·졸업 내비와 같은 값)으로 적는다. 예전에는 직전 학기 기준이라 홈(49학점)과 카드(64학점)가 달랐다.
  // 위험 신호(signals)는 그대로 성적이 나온 기록으로 센다(규칙을 바꾸지 않는다)
  const shown = basisAssessment(withCombination(student, representative), representative, cur).assessment;
  const card = buildCard({ student, assessment: shown, cur, roadmap: representative, roadmapCheck, signals });
  if (!card.credits || roadmapCheck.combinationError) return card;
  return { ...card, credits: { ...card.credits, graduationTerm: roadmapCheck.graduationTerm } };
}
