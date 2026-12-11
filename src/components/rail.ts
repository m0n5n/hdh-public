'use client';

// AF-2 휴대폰 전용 옆으로 넘기는 줄(.hdh-m-rail · .hdh-m-chips): 휴대폰에서만 스크롤되는 영역이라 키보드로도 넘길 수 있게 초점을 받는다.
// PC에서는 그냥 목록이라 초점 자리를 더하지 않는다.
import { useMedia } from './depth';

export function useRailFocus(): { tabIndex?: number } {
  return useMedia('(max-width: 767.98px)') ? { tabIndex: 0 } : {};
}
