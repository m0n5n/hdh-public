// 선 아이콘. 모두 24×24 격자, 선 굵기 1.75, 둥근 끝. 색은 글자색(currentColor)을 따른다.
// 글자 기호(◉ ▤ ✓ ›)나 이모지 대신 이 파일의 아이콘만 쓴다(D-010). 뜻은 옆의 글자가 전하므로 화면 낭독기에는 숨긴다.
import type { ReactNode } from 'react';

const PATHS = {
  /** 진로 로드맵: 굽은 길과 두 지점 */
  roadmap: (
    <>
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="6" r="2" />
      <path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" />
    </>
  ),
  /** 이수 현황: 길이가 다른 막대 */
  credits: (
    <>
      <path d="M4 6h16" />
      <path d="M4 12h11" />
      <path d="M4 18h7" />
    </>
  ),
  /** 통합 검색(M-4): 돋보기 */
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5" />
    </>
  ),
  /** 도움 됐어요(M-4): 엄지 위 */
  'thumb-up': <path d="M7 11v9H4v-9h3Zm0 0 4-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7" />,
  /** 아쉬워요(M-4): 엄지 아래 */
  'thumb-down': <path d="M7 13V4H4v9h3Zm0 0 4 7a2 2 0 0 0 2-2v-4h5a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 16.8 4H7" />,
  /** 비교과·자격증: 메달 */
  award: (
    <>
      <circle cx="12" cy="9" r="5" />
      <path d="M9 13.5 7.5 21l4.5-2.5 4.5 2.5-1.5-7.5" />
    </>
  ),
  /** 소식(다음 작업에서 쓸 자리) */
  news: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  /** 알림함(M-2): 종 */
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  /** 홈(M-2): 지붕과 문 */
  home: (
    <>
      <path d="M4 11 12 4l8 7" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  /** 설정(M-2): 조절 막대 세 줄 */
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.25" />
      <circle cx="12" cy="12" r="1.25" />
      <circle cx="19" cy="12" r="1.25" />
    </>
  ),
  community: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5" />
      <path d="M17.5 14.5A6 6 0 0 1 21 20" />
    </>
  ),
  portfolio: (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5" />
      <path d="M10 13h6" />
      <path d="M10 17h4" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7" />
      <path d="M12 17h.01" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11" />
      <path d="M9 12h11" />
      <path d="M9 18h11" />
      <path d="M4.5 6h.01" />
      <path d="M4.5 12h.01" />
      <path d="M4.5 18h.01" />
    </>
  ),
  /** 되돌리기(M-6): 왼쪽으로 돌아가는 화살표 */
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </>
  ),
  /** 다시하기(M-6) */
  redo: (
    <>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H10a6 6 0 0 0 0 12h3" />
    </>
  ),
  /** 오프라인(M-6): 끊긴 신호 */
  offline: (
    <>
      <path d="M2 8.8a15 15 0 0 1 4.2-2.7" />
      <path d="M10.7 5.1A15 15 0 0 1 22 8.8" />
      <path d="M5 12.6a10 10 0 0 1 5.2-2.5" />
      <path d="M8.5 16.4a5 5 0 0 1 7 0" />
      <path d="M12 20h.01" />
      <path d="m3 3 18 18" />
    </>
  ),
  swap: (
    <>
      <path d="M4 8h14" />
      <path d="m15 5 3 3-3 3" />
      <path d="M20 16H6" />
      <path d="m9 13-3 3 3 3" />
    </>
  ),
  /** 학사일정: 달력 */
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16" />
      <path d="M8.5 3.5v4" />
      <path d="M15.5 3.5v4" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11" />
      <path d="m7.5 11 4.5 4.5 4.5-4.5" />
      <path d="M5 20h14" />
    </>
  ),
  star: <path d="m12 4 2.5 5.1 5.5.8-4 3.9.9 5.6-4.9-2.6-4.9 2.6.9-5.6-4-3.9 5.5-.8z" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  /** 전체 메뉴(D-017 휴대폰 ☰): 가로선 셋 */
  menu: (
    <>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </>
  ),
  x: (
    <>
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6" />
      <path d="M12 7.5h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4 3 20h18z" />
      <path d="M12 10v5" />
      <path d="M12 17.5h.01" />
    </>
  ),
  'chevron-right': <path d="m9 5 7 7-7 7" />,
  'arrow-right': <path d="M5 12h14M13 6l6 6-6 6" />,
  'chevron-left': <path d="m15 5-7 7 7 7" />,
  'chevron-down': <path d="m5 9 7 7 7-7" />,
  'chevron-up': <path d="m5 15 7-7 7 7" />,
  external: (
    <>
      <path d="M14 5h5v5" />
      <path d="M19 5 10 14" />
      <path d="M18 14v5H5V6h5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** 아이콘 크기는 세 가지(D-013): 16 칩·글자 옆 · 20 버튼·목록 · 24 하단 메뉴·큰 배지. 선 굵기는 1.75 하나 */
export type IconSize = 16 | 20 | 24;

/**
 * 채움 모양(D-014): 예전 하단 탭의 고른 아이콘(D-017에서 하단 탭을 없앰). 같은 윤곽을 글자색으로 채우고 안쪽 선은 카드색으로 판다.
 * 탭 다섯 개(홈·계획·확인·활동·도움)의 아이콘만 있고, 없는 아이콘은 선 모양 그대로
 */
const FILLED: Partial<Record<IconName, ReactNode>> = {
  home: (
    <>
      <path d="M4 11 12 4l8 7v9H4Z" fill="currentColor" />
      <path d="M10 20v-5h4v5" className="stroke-card" />
    </>
  ),
  roadmap: (
    <>
      <path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" strokeWidth="2.5" />
      <circle cx="6" cy="18" r="2.75" fill="currentColor" />
      <circle cx="18" cy="6" r="2.75" fill="currentColor" />
    </>
  ),
  credits: (
    <>
      <rect x="3" y="4.25" width="18" height="3.5" rx="1.75" fill="currentColor" />
      <rect x="3" y="10.25" width="13" height="3.5" rx="1.75" fill="currentColor" />
      <rect x="3" y="16.25" width="9" height="3.5" rx="1.75" fill="currentColor" />
    </>
  ),
  award: (
    <>
      <path d="M9 13.5 7.5 21l4.5-2.5 4.5 2.5-1.5-7.5" fill="currentColor" />
      <circle cx="12" cy="9" r="5.5" fill="currentColor" />
      <circle cx="12" cy="9" r="2" className="stroke-card" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="currentColor" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7" className="stroke-card" />
      <path d="M12 17h.01" className="stroke-card" />
    </>
  ),
};

export function Icon({ name, size = 20, className = '', filled = false }: { name: IconName; size?: IconSize; className?: string; /** 채움 모양(D-014, 예전 하단 탭의 고른 아이콘. D-017부터 화면에서는 쓰지 않음) */ filled?: boolean }) {
  const shape = filled ? (FILLED[name] ?? PATHS[name]) : PATHS[name];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`flex-none ${className}`}>
      {shape}
    </svg>
  );
}
