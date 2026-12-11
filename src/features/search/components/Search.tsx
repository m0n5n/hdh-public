'use client';

// 통합 검색 단추(M-4). 검색 시트(SearchSheet.tsx)와 색인은 처음 열 때만 불러온다(M-6: 첫 화면 자바스크립트를 줄인다).
import { lazy, Suspense, useEffect, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';

const SearchSheet = lazy(() => import('./SearchSheet'));
const s = ko.search;
const OPEN_EVENT = 'hdh:search-open';

/** 어디서든 통합 검색을 연다(도움 허브의 찾기 단추 등) */
export function openSearch() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** 위쪽 메뉴의 검색 단추. Shell이 한 번 그린다 */
export function SearchButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="hdh-press flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-box px-2 text-ink lg:min-w-[200px] lg:justify-start lg:border lg:border-field lg:bg-card lg:px-3">
        <Icon name="search" size={20} />
        {/* 휴대폰은 아이콘만 보여 이름을 따로, PC는 보이는 글자(검색 Ctrl K)가 이름 */}
        <span className="sr-only lg:hidden">{s.openLabel}</span>
        <span className="hidden text-caption text-muted lg:inline">{s.open}</span>
        {/* U-2(design.md: 키캡·모노 글꼴 없음): 단축키는 본문 글꼴의 회색 글자로, 오른쪽 끝에 */}
        <kbd className="hidden font-sans text-small text-muted lg:ml-auto lg:inline">{s.shortcut(isMac())}</kbd>
      </button>
      {open && (
        <Suspense fallback={null}>
          <SearchSheet onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
