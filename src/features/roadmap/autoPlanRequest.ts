'use client';

// 다른 화면(트랙 바꾸면?·졸업 내비·이수 현황)의 "이 기준으로 남은 학기 자동 배치 보기 ›"가 넘기는 기준. 로드맵 화면이 한 번 읽고 지운다.
// 저장하지 않는다(이번 방문 동안 메모리, 새 저장 키 없음).
import type { AutoBasisId, ChangeRequest } from '@/lib/change';

export interface AutoPlanRequest {
  basis: AutoBasisId;
  /** "바꾸면" 기준을 바꿀 계획(plannedChange) 대신 이 요청으로 */
  request?: ChangeRequest | null;
}

let pending: AutoPlanRequest | null = null;

export function requestAutoPlan(r: AutoPlanRequest) {
  pending = r;
}

export function takeAutoPlanRequest(): AutoPlanRequest | null {
  const r = pending;
  pending = null;
  return r;
}
