'use client';

// 로드맵의 "한 장으로 내보내기"가 포트폴리오 화면에 넘기는 표시(RM-3): "로드맵 한 장" 보기로 열어 달라. 포트폴리오가 한 번 읽고 지운다.
// 저장하지 않는다(이번 방문 동안 메모리, 새 저장 키 없음).
let pending = false;

export function requestOnePage() {
  pending = true;
}

export function takeOnePageRequest(): boolean {
  const r = pending;
  pending = false;
  return r;
}

// 로드맵 고르기의 "새로 만들기"(AL-2): 관리 화면을 새 로드맵 만들기 칸부터 보이게
let wantNew = false;

export function requestNewRoadmap() {
  wantNew = true;
}

export function takeNewRoadmapRequest(): boolean {
  const r = wantNew;
  wantNew = false;
  return r;
}
