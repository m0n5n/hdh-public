'use client';

// 화면 머리·바닥의 기준 한 줄과 첫 화면이 쓰는 교육과정 기준 값(AF-1 휴대폰 성능).
// 빌드 때 서버가 센다(./siteBasis.server.ts → src/app/layout.tsx). 처음 방문자 화면은 교육과정 자료를 받지 않고 이 값만 쓴다.
import { createContext, useContext } from 'react';

export interface SiteBasis {
  /** 자료 목록에서 가장 최근 확인일(YYYY-MM-DD, features/sources/basisDate.ts) */
  updatedAt: string;
  /** 자료마다 확인일이 다르면 바닥에 "자료별 기준일 보기" 링크 */
  mixedDates: boolean;
  /** 규칙 데이터가 다루는 가장 이른 학번(공통 규칙 판의 years.from 가운데 가장 작은 값) */
  fromYear: number;
  /** 로그인 전 기본 학생(체험 상태의 기본값)에게 적용한 교육과정 학번 */
  admissionYear: number;
  /** 로그인 전 기본 학생이 학과 소속인가(메뉴 문구: 트랙 / 학과) */
  isDept: boolean;
}

export const SiteBasisCtx = createContext<SiteBasis | null>(null);

export function useSiteBasis(): SiteBasis {
  const b = useContext(SiteBasisCtx);
  if (!b) throw new Error('SiteBasis가 필요합니다(src/app/layout.tsx)');
  return b;
}
