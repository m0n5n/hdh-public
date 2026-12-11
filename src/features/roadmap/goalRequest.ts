'use client';

// 다른 화면(옛 진로 목표 패키지 주소 /career, 홈·도움의 링크)이 "로드맵의 목표 시트를 열어 달라"고 넘기는 표시. 로드맵 화면이 한 번 읽고 지운다.
// 저장하지 않는다(이번 방문 동안 메모리, 새 저장 키 없음). autoPlanRequest.ts와 같은 방식.
let pending = false;

export function requestGoalSheet() {
  pending = true;
}

export function takeGoalSheetRequest(): boolean {
  const r = pending;
  pending = false;
  return r;
}
