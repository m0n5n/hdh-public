'use client';

// 홈페이지형 틀(D-017): 학교·기관 홈페이지처럼 위 가로 메뉴(펼침 메뉴) · 경로 · 구역 · 왼쪽 하위 메뉴 · 바닥.
// - SiteHeader  로고(HDH → 홈) · 가로 메뉴 4개(계획 · 현황 · 활동 · 도움, 펼침 메뉴) · 검색 · 알림 · 학생 칩 · 나가기. 휴대폰은 ☰
// - MobileMenu  ☰을 누르면 화면을 덮는 전체 메뉴(4묶음 접이식 목록). 아래에 고정된 막대는 두지 않는다
// - SideNav     묶음 하위 메뉴(PC 1280px 이상 왼쪽 세로 목록). 그보다 좁으면 화면 제목 아래 가로로 미는 한 줄(SubNavRow)
// - SiteFooter  바닥 = 마지막 장면(D-026): 링크 단 · 아주 큰 서비스 이름과 로드맵 길 · 맨 아래 한 줄(기준 · "참고용 · 최종 확인은 학사 안내에서" · 버전)
// 메뉴 구성은 features/hub/siteMenu.ts(= groups.ts)가 정한다. 키보드 동작은 siteMenu.ts의 menuKey(순수 함수)가 정한다.
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { motionMs, useInViewOnce } from '@/components/motion';
import { Icon } from '@/components/icons';
import { LOGO, Tag } from '@/components/ui';
import { ko } from '@/content/ko';
import dynamic from 'next/dynamic';
import { SearchButton } from '@/features/search/components/Search';
import { FOOTER_COLUMNS, GUEST_MENU, RELATED_SITES, UTILITY_LINKS } from '@/features/hub/siteMenu';
import { TOP, TOP_IDS, activeTabOf, moreGroups, tabsOf, topItems, topName, topOf, trackSwitch, type WayTab } from '@/features/hub/wayfinding';
import { openSearch } from '@/features/search/components/Search';
import { useFewMenus } from '@/features/app/simpleView';
import { useSiteBasis } from './siteBasis';
import { screenOfDestination } from './screens';
import { pathOf, useApp, type Destination, type ScreenId } from './appContext';

/** 화면 이동 링크: 주소(href)는 그대로 두어 새 탭 열기·주소 복사가 되고, 보통 누르기는 체험 상태를 지키며 옮긴다 */
function useGoLink() {
  const { go } = useApp();
  return useCallback(
    (s: Destination, after?: () => void) => ({
      href: pathOf(s),
      onClick: (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        after?.();
        go(s);
      },
    }),
    [go],
  );
}

/** 본문 바로 가기(skip link): Tab 첫 번째. 포커스를 받으면 왼쪽 위에 보인다 */
export function SkipLink() {
  return (
    <a href="#main" className="no-print sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[60] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-box focus:bg-card focus:px-4 focus:text-body focus:font-bold focus:text-blue focus:shadow-e2">
      {ko.site.skip}
    </a>
  );
}

/** 알림함 종(T-4): 안 읽은 수를 세려면 알림함 계산(공지·학사일정·자격증·비교과)이 모두 필요해 따로 불러온다.
 *  로그인 전 첫 화면에는 종이 없어 이 묶음을 받지 않는다. 불러오는 동안은 수 없는 종을 같은 크기로 보인다 */
function BellPlaceholder() {
  return (
    <span aria-hidden className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-box text-ink">
      <Icon name="bell" size={24} />
    </span>
  );
}
const Bell = dynamic(() => import('./Bell').then((m) => m.Bell), { ssr: false, loading: () => <BellPlaceholder /> });

/** 로드맵을 처음 완성하기 전(D-078): 위 메뉴와 아래 탭은 홈 · 로드맵만. 나머지는 전체 메뉴(☰)에 그대로 있다 */
const FEW_IDS = TOP_IDS.filter((id) => id === 'home' || id === 'roadmap');

/**
 * 위 메뉴(AC-2, PC 1024px 이상): 누르면 바로 가는 다섯(홈 · 로드맵 · 졸업요건 · 비교과 · 상담). 펼침 없음.
 * 지금 화면이 속한 곳에 밑줄(경로 표시를 대신한다). 구성은 features/hub/wayfinding.ts
 */
function TopMenu() {
  const { screen, tab } = useApp();
  const link = useGoLink();
  const ids = useFewMenus() ? FEW_IDS : TOP_IDS;
  const on = topOf(screen);
  return (
    <nav aria-label={ko.menu.top} className="ml-6 hidden h-full lg:flex" data-top-menu>
      <ul className="flex h-full">
        {ids.map((id) => {
          const cur = on === id;
          return (
            <li key={id} className="flex h-full">
              <a {...link(TOP[id].to)} aria-current={cur ? (tab === TOP[id].to ? 'page' : 'true') : undefined} data-top={id} className={`relative flex h-full min-h-[44px] items-center px-4 text-body font-bold ${cur ? 'text-blue' : 'text-ink hover:text-blue'}`}>
                {topName(id)}
                {cur && <span aria-hidden className="absolute inset-x-4 bottom-0 h-0.5 bg-blue" />}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 휴대폰 아래 고정 탭(AC-2, 1024px 미만): 위 메뉴와 같은 다섯(아이콘 + 이름). 지금 있는 곳은 남색 */
export function BottomTabs() {
  const { screen, tab, signedIn, role } = useApp();
  const link = useGoLink();
  const few = useFewMenus();
  if (!signedIn || role !== 'student') return null;
  const on = topOf(screen);
  return (
    <nav aria-label={ko.way.bottomLabel} className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden" data-bottom-tabs>
      <ul className={`mx-auto grid max-w-[560px] ${few ? 'grid-cols-3' : 'grid-cols-5'}`}>
        {(few ? FEW_IDS : TOP_IDS).map((id) => {
          const cur = on === id;
          return (
            <li key={id}>
              <a {...link(TOP[id].to)} aria-current={cur ? (tab === TOP[id].to ? 'page' : 'true') : undefined} data-top={id} className={`hdh-press flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-small ${cur ? 'font-bold text-blue' : 'font-semibold text-muted'}`}>
                <Icon name={TOP[id].icon} size={24} />
                {topName(id)}
              </a>
            </li>
          );
        })}
        {few && (
          <li>
            <button type="button" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event('hdh:menu-open'))} data-top="menu" className="hdh-press flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-small font-semibold text-muted">
              <Icon name="menu" size={24} />
              {ko.site.allMenu}
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

/**
 * 전체 메뉴(☰, AC-2): 휴대폰은 화면을 덮고, PC는 오른쪽에서 나오는 판. 맨 위에 검색, 그 아래 위 메뉴와 같은 다섯,
 * 그 아래 "더 보기" 묶음 셋(화면마다 한 줄 설명). Esc·닫기 단추·항목 고르기로 닫고, 닫으면 ☰로 포커스가 돌아간다. 열린 동안 Tab은 메뉴 안에서만 돈다
 */
function AllMenu({ onClose, opener }: { onClose: () => void; opener: RefObject<HTMLButtonElement | null> }) {
  const { screen, tab, student, signOut, go } = useApp();
  const basisView = useApp().basisView();
  const link = useGoLink();
  const on = topOf(screen);
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // 닫으면 연 곳으로: 아래 탭의 전체 메뉴로 열었으면 그 단추, 아니면 ☰
    const from = document.activeElement;
    const back = from instanceof HTMLElement && from.dataset.top === 'menu' ? from : opener.current;
    closeBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      back?.focus();
    };
  }, [opener]);
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !box.current) return;
    const all = Array.from(box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter((el) => el.offsetParent !== null);
    if (all.length === 0) return;
    const first = all[0];
    const last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  const row = (to: Destination, name: string, desc: string, here: boolean, key: string) => (
    <li key={key}>
      <a {...link(to, onClose)} aria-current={here ? 'page' : undefined} className={`flex min-h-[52px] flex-col justify-center rounded-box px-3 py-1 ${here ? 'bg-tint' : 'hover:bg-tint2'}`} data-menu-item>
        <span className={`text-body font-bold ${here ? 'text-blue' : 'text-ink'}`} data-menu-name>{name}</span>
        <span className="text-small text-muted" aria-hidden>{desc}</span>
        <span className="sr-only"> · {desc}</span>
      </a>
    </li>
  );
  return (
    <>
      {/* PC: 판 바깥을 누르면 닫는다(키보드는 판 안의 닫기 단추) */}
      <div aria-hidden onClick={onClose} className="no-print fixed inset-0 z-40 hidden bg-ink/40 lg:block" />
      <div ref={box} role="dialog" aria-modal="true" aria-label={ko.site.allMenu} onKeyDown={onKeyDown} className="no-print hdh-sheet fixed inset-0 z-50 overflow-y-auto bg-card lg:left-auto lg:w-[440px] lg:border-l lg:border-line lg:shadow-e3" data-mobile-menu data-all-menu>
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <a {...link('home', onClose)} className="flex min-h-[44px] items-center gap-2" aria-label={`HDH ${ko.site.home}`}>
            {LOGO}
            <span className="text-section text-deep">HDH</span>
          </a>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label={ko.site.closeMenu} className="hdh-press flex h-11 w-11 items-center justify-center rounded-box text-ink">
            <Icon name="x" size={24} />
          </button>
        </div>
        {/* 맨 위에 검색: 누르면 메뉴를 닫고 통합 검색을 연다 */}
        <div className="px-4 pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              window.setTimeout(openSearch, 0);
            }}
            className="hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-box border border-field bg-card px-3 text-left text-body text-muted"
            data-menu-search
          >
            <Icon name="search" size={20} className="flex-none text-ink" />
            {ko.way.menuSearch}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-2 lg:hidden">
          <Tag>
            {student.name} · {basisView.standing}
          </Tag>
          <button
            type="button"
            onClick={() => {
              onClose();
              signOut();
            }}
            className="min-h-[44px] px-2 text-caption font-semibold text-muted"
          >
            {ko.menu.signOut}
          </button>
        </div>
        <nav aria-label={ko.site.allMenu} className="px-4 pb-8 pt-2">
          <ul data-menu-top>{topItems().map((it) => row(it.to, it.name, it.desc, on === it.id, it.id))}</ul>
          <h2 className="mt-4 border-t border-line pt-4 text-caption font-bold text-muted">{ko.way.moreTitle}</h2>
          {moreGroups().map((g) => (
            <section key={g.id} aria-label={g.label} className="mt-2" data-menu-group={g.id}>
              <h3 className="px-3 text-section text-deep">{g.label}</h3>
              <ul>{g.items.map((it) => row(it.to, it.name, it.desc, tab === it.to, `${g.id}-${it.to}`))}</ul>
            </section>
          ))}
          <button type="button" onClick={() => { onClose(); go('inbox'); }} className="mt-2 flex min-h-[48px] w-full items-center px-3 text-left text-body font-semibold text-ink">
            {ko.menu.inbox}
          </button>
        </nav>
      </div>
    </>
  );
}

/**
 * 학생 칩(AC-2, PC): 누르면 내 데이터 · 설정 · 나가기. "나가기"를 메뉴 줄에 따로 두지 않는다.
 * 휴대폰은 이름만 보이고(누를 수 없음) 같은 것이 전체 메뉴 안에 있다
 */
function StudentChip() {
  const { student, signOut, screen } = useApp();
  const basisView = useApp().basisView();
  const link = useGoLink();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  const [seen, setSeen] = useState(screen);
  if (seen !== screen) {
    setSeen(screen);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const f = ko.hub.features;
  return (
    <div ref={wrap} className="relative max-[360px]:hidden" data-student-chip>
      {/* 이름은 한 번만 그린다(PC · 휴대폰 같은 단추). 단추 이름 = 보이는 글자 + "메뉴"(화면 낭독기) */}
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box px-1">
        <Tag>
          {student.name}
          <span className="hidden font-normal text-muted lg:inline">{basisView.standing}</span>
        </Tag>
        <span className="sr-only">{ko.way.chipMenuSuffix}</span>
        <Icon name="chevron-down" size={16} className={`hidden text-muted lg:block ${open ? 'rotate-180' : ''}`} />
      </button>
      <ul id={id} hidden={!open} className="absolute right-0 top-full z-40 min-w-[180px] rounded-box border border-line bg-card py-2 shadow-e2">
        <li>
          <a {...link('my-data', () => setOpen(false))} className="flex min-h-[44px] items-center px-4 text-body text-ink hover:bg-tint2">
            {f.myData.name}
          </a>
        </li>
        <li>
          <a {...link('settings', () => setOpen(false))} className="flex min-h-[44px] items-center px-4 text-body text-ink hover:bg-tint2">
            {f.settings.name}
          </a>
        </li>
        <li className="border-t border-line-soft">
          <button type="button" onClick={signOut} className="flex min-h-[44px] w-full items-center px-4 text-left text-body font-semibold text-ink hover:bg-tint2">
            {ko.menu.signOut}
          </button>
        </li>
      </ul>
    </div>
  );
}

/** 머리(모든 화면 공통, 위에 고정). 유리 막대·그림자 없이 흰 바탕 + 아래 선 */
/**
 * 맨 위 얇은 바로가기 줄(D-023, 대학 사이트의 기본 구성): 왼쪽 한 줄 소개, 오른쪽 서비스 소개·자료 신뢰·업데이트 노트와 사이트맵 단추.
 * PC(1024px 이상)에서만 보인다(휴대폰은 ☰ 전체 메뉴와 바닥이 같은 일을 한다). 사이트맵은 머리 아래에 화면 폭으로 펼쳐져 모든 메뉴를 한 번에 보여 준다
 */
export function UtilityBar() {
  const { screen, signedIn } = useApp();
  const link = useGoLink();
  const u = ko.site.utility;
  // AC-2: 로그인 뒤에는 이 띠를 두지 않는다(링크는 바닥과 전체 메뉴에 있다). 로그인 전 화면에서만 보인다
  // D-080: 첫 화면도 두지 않는다(소개 · 사용법은 바닥 한 줄)
  if (signedIn || screen === 'home') return null;
  return (
    <div className="no-print relative hidden bg-night text-on-night lg:block" data-utility-bar>
      <div className="mx-auto flex h-10 max-w-[1264px] items-center justify-between gap-4 px-8 text-small">
        <p className="text-on-night-muted">{u.about}</p>
        <nav aria-label={u.label}>
          <ul className="flex items-center gap-1">
            {UTILITY_LINKS.map((l) => (
              <li key={l.key}>
                <a {...link(l.screen)} className="inline-flex h-10 items-center px-3 font-semibold text-on-night underline-offset-4 hover:underline">
                  {ko.site.guestMenu[l.key]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}

/** 맨 위로(D-023): 한 화면쯤 내려가면 오른쪽 아래에 나타난다 */
export function TopButton() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 800);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!show) return null;
  return (
    <button type="button" aria-label={ko.site.toTop} title={ko.site.toTop} onClick={() => window.scrollTo({ top: 0, behavior: motionMs('base') === 0 ? 'auto' : 'smooth' })} className="no-print hdh-press fixed bottom-24 right-4 z-20 flex h-12 w-12 items-center justify-center rounded-pill border border-field bg-card text-ink shadow-e2 lg:right-8" data-top-button>
      <Icon name="chevron-up" size={24} />
    </button>
  );
}

export function SiteHeader() {
  const { go, screen, signedIn, signOut, role } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  // 화면이 바뀌면 전체 메뉴를 닫는다
  const [seen, setSeen] = useState(screen);
  if (seen !== screen) {
    setSeen(screen);
    setMenuOpen(false);
  }
  // 검색의 빈 결과에서 "전체 메뉴"를 누르면 연다
  useEffect(() => {
    const onOpen = () => setMenuOpen(true);
    window.addEventListener('hdh:menu-open', onOpen);
    return () => window.removeEventListener('hdh:menu-open', onOpen);
  }, []);
  const student_ = signedIn && role === 'student';
  // D-080: 로그인 전 첫 화면의 머리에는 로고만
  const landing = !signedIn && screen === 'home';
  const homeOf = role === 'admin' ? 'admin' : role === 'advisor' ? 'advisor' : 'home';
  const link = useGoLink();
  // D-022: 스크롤하면 반투명 흰 바탕 + 흐림(globals.css [data-site-header][data-scrolled])
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    // 첫 값은 첫 그리기 뒤 프레임에서 읽는다(AF-1: 그리기 직후 스크롤 위치를 읽으면 배치를 한 번 강제했다)
    const first = requestAnimationFrame(onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  return (
    <header className={`no-print sticky top-0 z-30 border-b bg-card ${scrolled ? 'border-line' : 'border-transparent'}`} data-site-header data-solid data-scrolled={scrolled ? '' : undefined}>
      <div className="mx-auto flex h-16 max-w-[1264px] items-center gap-2 px-4 lg:h-18 lg:px-8" data-guide="site-menu">
        <a
          href={pathOf(homeOf)}
          onClick={(e) => {
            e.preventDefault();
            go(homeOf);
          }}
          className="flex min-h-[44px] flex-none items-center gap-2"
          aria-label={`HDH ${ko.site.home}`}
        >
          {LOGO}
          <span className="text-section text-deep max-[320px]:sr-only">HDH</span>
        </a>
        {student_ && <TopMenu />}
        {/* 로그인 전(D-022): 가운데 메뉴 몇 개. 휴대폰은 바닥의 같은 링크로 간다 */}
        {!signedIn && !landing && (
          <nav aria-label={ko.site.guestNav} className="mx-auto hidden md:block" data-guest-nav>
            <ul className="flex items-center gap-1">
              {GUEST_MENU.map((m) => (
                <li key={m.key}>
                  <a {...link(m.screen)} aria-current={screen === m.screen ? 'page' : undefined} className={`hdh-press inline-flex min-h-[44px] items-center rounded-pill px-4 text-body font-semibold hover:bg-band ${screen === m.screen ? 'text-blue' : 'text-ink'}`}>
                    {ko.site.guestMenu[m.key]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {signedIn && role === 'admin' && <RoleLink screen="admin" label={ko.menu.admin} on={screen === 'admin'} />}
        {signedIn && role === 'advisor' && <RoleLink screen="advisor" label={ko.consult.advisorTitle} on={screen === 'advisor' || screen === 'consult-view'} />}
        <div className="ml-auto flex min-w-0 flex-none items-center gap-1 lg:gap-2">
          {signedIn ? (
            <>
              {student_ && <SearchButton />}
              {student_ && <Bell />}
              {/* AC-2 → AK-1: "?" = 사용법 한 장 */}
              {student_ && (
                <a {...link('how-to-use')} aria-label={ko.way.guide} title={ko.way.guide} className="hdh-press hidden h-11 w-11 items-center justify-center rounded-box text-ink sm:flex" data-guide-link>
                  <Icon name="question" size={24} />
                </a>
              )}
              {student_ ? (
                <StudentChip />
              ) : (
                <>
                  <span className="max-[360px]:hidden">
                    <Tag>{role === 'admin' ? ko.menu.adminUser : ko.consult.advisorUser}</Tag>
                  </span>
                  <button type="button" onClick={signOut} className="min-h-[44px] px-2 text-caption font-semibold text-muted">
                    {ko.menu.signOut}
                  </button>
                </>
              )}
              {student_ && (
                <button ref={opener} type="button" onClick={() => setMenuOpen(true)} aria-label={ko.site.openMenu} aria-haspopup="dialog" aria-expanded={menuOpen} className="hdh-press flex h-11 w-11 items-center justify-center rounded-box text-ink" data-menu-button>
                  <Icon name="menu" size={24} />
                </button>
              )}
            </>
          ) : landing ? null : (
            <>
              <span className="hidden sm:inline-flex">
                <Tag tone="warn">{ko.menu.demo}</Tag>
              </span>
              {/* D-022: 로그인 전 오른쪽은 알약 버튼 "체험해 보기" 하나(링크라 본문의 같은 이름 버튼과 역할이 다르다). 체험 학생 고르기 화면에서는 숨긴다 */}
              {screen !== 'login' && (
                <a {...link('login')} className="hdh-press hdh-pill inline-flex min-h-[44px] items-center border border-line bg-card px-5 text-caption font-bold text-ink hover:bg-tint2" data-try-demo>
                  {ko.site.tryDemo}
                </a>
              )}
            </>
          )}
        </div>
      </div>
      {menuOpen && student_ && <AllMenu onClose={() => setMenuOpen(false)} opener={opener} />}
    </header>
  );
}

/** 운영자·교수 화면의 메뉴 하나 */
function RoleLink({ screen, label, on }: { screen: ScreenId; label: string; on: boolean }) {
  const link = useGoLink();
  return (
    <nav aria-label={ko.menu.top} className="ml-4 flex">
      <a {...link(screen)} aria-current={on ? 'page' : undefined} className={`flex min-h-[44px] items-center px-2 text-body font-bold ${on ? 'text-blue' : 'text-ink'}`}>
        {label}
      </a>
    </nav>
  );
}

/**
 * 화면 안 탭 한 줄(AC-2, 길 안내의 둘째 겹): 위 메뉴 한 곳에 속한 화면들을 한 줄로. 늘 보이는 탭 최대 3개 + "더 보기".
 * 예전의 묶음 하위 메뉴(왼쪽 세로 목록 · 제목 아래 한 줄)와 합친 화면의 탭 줄(V-2)을 이 한 줄로 합쳤다.
 * 탭은 주소로 바뀐다(새 탭 열기 · 주소 복사 · 뒤로 가기 그대로). "더 보기" 안의 화면에 있으면 단추에 그 이름이 보인다
 */
/** "트랙" 탭이 여는 곳들: 어느 쪽 화면에 있어도 그 탭이 켜진다 */
const TRACK_TABS: ReadonlySet<Destination> = new Set<Destination>(['explore', 'design', 'change']);

export function WayTabsRow() {
  const { student, screen, tab, signedIn, role, isDept } = useApp();
  const link = useGoLink();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  const [seen, setSeen] = useState<string>(tab);
  if (seen !== tab) {
    setSeen(tab);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const tabs = signedIn && role === 'student' ? tabsOf(screen, isDept, student.records.length > 0) : null;
  if (!tabs) return null;
  // AK-1: 카드 화면 안의 기능 · 옛 탭 주소에서는 새 자리의 탭이 켜진다(wayfinding.ts activeTabOf)
  const active = activeTabOf(screen, tab);
  const tracks = trackSwitch(screen, isDept);
  const isOn = (x: WayTab) => (tracks && TRACK_TABS.has(x.to)) || x.to === active;
  const inMore = tabs.more.find(isOn);
  const face = (on: boolean) => `hdh-pill flex min-h-[44px] items-center whitespace-nowrap px-2.5 text-caption sm:px-4 lg:px-5 ${on ? 'bg-deep font-bold text-on-blue' : 'bg-band font-semibold text-ink hover:bg-tint'}`;
  return (
    <nav aria-label={ko.tabs.label} className="no-print mt-3" data-screen-tabs data-way-tabs>
      <div className="relative flex items-start gap-1.5 sm:gap-2">
      <ul className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none] sm:gap-2">
        {tabs.main.map((x) => (
          <li key={x.to} className="flex-none">
            <a {...link(x.to)} aria-current={isOn(x) ? 'page' : undefined} className={face(isOn(x))} data-way-tab={x.to}>
              {x.label}
            </a>
          </li>
        ))}
      </ul>
      {tabs.more.length > 0 && (
        <div ref={wrap} className="flex-none">
          <button type="button" aria-expanded={open} aria-controls={id} aria-label={inMore ? ko.way.moreOf(inMore.label) : ko.way.more} onClick={() => setOpen((o) => !o)} className={`hdh-press gap-1 ${face(!!inMore)}`} data-way-more>
            {inMore ? inMore.label : ko.way.more}
            <Icon name="chevron-down" size={16} className={open ? 'rotate-180' : ''} />
          </button>
          <ul id={id} hidden={!open} className="absolute right-0 top-full z-20 mt-1 min-w-[200px] rounded-box border border-line bg-card py-2 shadow-e2" data-way-more-list>
            {tabs.more.map((x) => (
              <li key={x.to}>
                <a {...link(x.to, () => setOpen(false))} aria-current={isOn(x) ? 'page' : undefined} className={`flex min-h-[44px] items-center px-4 text-body ${isOn(x) ? 'bg-tint font-bold text-blue' : 'text-ink hover:bg-tint2'}`} data-way-more-item={x.to}>
                  {x.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      </div>
      {/* 트랙(D-085): 탭 하나 안의 두 화면을 오간다 */}
      {tracks && (
        <ul className="mt-1 flex gap-4" data-track-switch>
          {tracks.map((x) => {
            const on = screenOfDestination(x.to) === screen;
            return (
              <li key={x.to}>
                <a {...link(x.to)} aria-current={on ? 'true' : undefined} data-track-to={x.to} className={`hdh-press inline-flex min-h-[44px] items-center border-b-2 px-1 text-caption font-bold ${on ? 'border-blue text-deep' : 'border-transparent text-muted'}`}>
                  {x.label}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

const BUILD = process.env.NEXT_PUBLIC_HDH_BUILD ?? 'dev';

/** 바닥 링크 한 묶음: PC는 늘 펼친 단, 휴대폰(640px 미만)은 묶음 제목을 누르면 펼치는 접는 목록 */
function FooterColumn({ title, night, children, wide = false }: { title: string; night: boolean; children: ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={wide ? 'sm:col-span-1' : ''} data-footer-col>
      <h2 className={`hidden text-caption font-bold sm:block ${night ? 'text-on-night' : 'text-ink'}`}>{title}</h2>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)} className={`hdh-press flex min-h-[48px] w-full items-center justify-between border-b text-left text-caption font-bold sm:hidden ${night ? 'border-on-night-muted/30 text-on-night' : 'border-line text-ink'}`}>
        {title}
        <Icon name="chevron-down" size={16} className="hdh-chevron" />
      </button>
      <div id={id} className={`${open ? 'block' : 'hidden'} sm:block`}>
        {children}
      </div>
    </div>
  );
}

/** 로그인 전 첫 화면의 낮은 바닥(D-080): 작은 링크 한 줄 · 참고용 한 줄. 첫 화면의 단추는 둘뿐이라 체험 학생 · 소개 · 사용법은 여기로 연다 */
export function LandingFooter() {
  const link = useGoLink();
  const items = [{ screen: 'login' as const, label: ko.contestDesign.demo }, ...GUEST_MENU.map((m) => ({ screen: m.screen, label: ko.site.guestMenu[m.key] }))];
  return (
    <footer className="no-print border-t border-line bg-card px-4 py-3 text-center text-small text-muted" data-site-footer data-footer-tone="landing">
      <nav aria-label={ko.site.footerLabel}>
        <ul className="flex flex-wrap justify-center gap-x-4">
          {items.map((l) => (
            <li key={l.screen}>
              <a {...link(l.screen)} className="inline-flex min-h-[44px] items-center px-1 font-semibold underline-offset-4 hover:underline">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <p>{ko.site.footerNote}</p>
    </footer>
  );
}

/**
 * 바닥 = 마지막 장면(D-026): 위에 링크 단, 그 아래 서비스 이름을 아주 크게(장식, 화면 낭독기에는 숨김), 이름 위로 직접 그린 로드맵 길이 지나가고
 * 바닥이 화면에 들어올 때 한 번 그려진다(움직임 줄이기에서는 그려진 채). 맨 아래 한 줄은 기준(학번·갱신일) · "참고용 · 최종 확인은 학사 안내에서" · 버전.
 * tone night: 로그인 전(첫 화면·/about·/guide)의 짙은 남색 큰 바닥. light: 로그인 뒤 화면의 두 줄 바닥(D-044)
 */
export function SiteFooter({ basis, tone = 'light' }: { basis: string; tone?: 'night' | 'light' }) {
  const link = useGoLink();
  const f = ko.site.footerCols;
  const night = tone === 'night';
  const { mixedDates } = useSiteBasis();
  const ref = useRef<HTMLElement>(null);
  const seen = useInViewOnce(ref);
  const linkClass = `inline-flex min-h-[44px] items-center text-caption font-semibold underline-offset-4 hover:underline ${night ? 'text-on-night-muted hover:text-on-night' : 'text-muted hover:text-ink'}`;
  const col = (title: string, links: readonly { label: string; screen: ScreenId }[]) => (
    <FooterColumn title={title} night={night}>
      <ul className="sm:mt-2">
        {links.map((l) => (
          <li key={l.screen}>
            <a {...link(l.screen)} className={linkClass}>
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </FooterColumn>
  );
  // D-044: 로그인 뒤 바닥은 두 줄(링크 한 줄 · 기준 한 줄). 큰 이름 · 로고 · 팀 소개는 로그인 전 바닥과 소개 화면에만
  if (!night)
    return (
      <footer ref={ref} className="no-print relative mt-auto border-t border-line bg-card" data-site-footer data-footer-tone={tone}>
        <div className="mx-auto max-w-[1264px] px-4 py-4 text-caption text-muted lg:px-8">
          <div className="flex flex-wrap items-center gap-x-6">
            <nav aria-label={ko.site.footerLabel}>
              <ul className="flex flex-wrap gap-x-4">
                {[...FOOTER_COLUMNS.service.map((x) => ({ screen: x.screen, label: f.service.links[x.key] })), ...FOOTER_COLUMNS.data.map((x) => ({ screen: x.screen, label: f.data.links[x.key] }))].map((l) => (
                  <li key={l.screen}>
                    <a {...link(l.screen)} className={linkClass}>
                      {l.label}
                    </a>
                  </li>
                ))}
                <li data-footer-install>
                  <a {...link('settings')} className={linkClass}>
                    {ko.way.install}
                  </a>
                </li>
              </ul>
            </nav>
            <div className="lg:ml-auto" data-related-sites>
              <h2 className="sr-only">{ko.site.related.title}</h2>
              <ul className="flex flex-wrap gap-x-4">
                {RELATED_SITES.map((r) => (
                  <li key={r.key}>
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className={`gap-1 ${linkClass}`}>
                      {ko.site.related.links[r.key]}
                      <Icon name="external" size={16} />
                      <span className="sr-only">{ko.site.related.newWindow}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 text-small">
            <p className="tabular-nums">{basis}</p>
            {mixedDates && (
              <a {...link('sources')} className={linkClass} data-footer-dates>
                {ko.site.footerDates}
              </a>
            )}
            <p className="font-semibold text-ink">{ko.site.footerNote}</p>
            {BUILD !== 'dev' && <p className="tabular-nums lg:ml-auto" data-footer-version>{ko.site.footerVersion(BUILD)}</p>}
          </div>
        </div>
      </footer>
    );
  return (
    <footer ref={ref} className={`no-print relative mt-auto overflow-hidden hdh-night`} data-site-footer data-footer-tone={tone}>
      <div className={`mx-auto max-w-[1264px] px-4 text-caption lg:px-8 pb-8 pt-12 text-on-night-muted lg:pt-20`} data-footer-body>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
          <div className="space-y-2">
            <p className={`flex items-center gap-2 text-section font-bold text-on-night`}>
              {LOGO}
              <span>HDH</span>
            </p>
            <p className={`font-semibold text-on-night`}>{ko.site.footerAbout}</p>
          </div>
          {/* 링크 단: 서비스 · 기능 · 자료 · 팀과 공모전. 휴대폰은 접는 목록 */}
          <nav aria-label={ko.site.footerLabel} className={`grid gap-x-8 gap-y-0 sm:grid-cols-4 sm:gap-y-8`}>
            {col(f.service.title, FOOTER_COLUMNS.service.map((x) => ({ screen: x.screen, label: f.service.links[x.key] })))}
            {col(f.data.title, FOOTER_COLUMNS.data.map((x) => ({ screen: x.screen, label: f.data.links[x.key] })))}
            <FooterColumn title={f.team.title} night={night}>
              <ul className="space-y-2 py-2 sm:mt-2">
                {f.team.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </FooterColumn>
          </nav>
        </div>
        {/* 관련 사이트(D-023): 출처 기록에 있는 학교 주소만, 새 창 */}
        <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 border-t mt-8 border-on-night-muted/30 pt-4`} data-related-sites>
          <h2 className={`text-caption font-bold text-on-night`}>{ko.site.related.title}</h2>
          <ul className="flex flex-wrap gap-x-4">
            {RELATED_SITES.map((r) => (
              <li key={r.key}>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className={`gap-1 ${linkClass}`}>
                  {ko.site.related.links[r.key]}
                  <Icon name="external" size={16} />
                  <span className="sr-only">{ko.site.related.newWindow}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        {/* 서비스 이름을 아주 크게(장식): 옅은 색으로 바탕에 스며들고, 그 위로 로드맵 길이 한 번 그려진다 */}
        <div aria-hidden className={`hdh-footer-mark relative select-none mt-10 lg:mt-14`} data-footer-mark data-size="big" data-shown={seen ? '' : undefined}>
          <p className={`whitespace-nowrap text-center font-extrabold leading-none tracking-tight text-on-night/10`}>{ko.site.wordmark}</p>
          <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" fill="none">
            <path pathLength={1} d="M0 96 C 140 96, 180 30, 320 34 S 520 100, 660 84 S 860 16, 1010 30 S 1140 70, 1200 44" stroke="var(--color-on-night-muted)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="hdh-footer-road" />
          </svg>
        </div>
        {/* 맨 아래 한 줄: 기준(학번·규칙 갱신일) · 참고용 · 버전 */}
        <div className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-4 border-on-night-muted/30`}>
          <p className="tabular-nums">{basis}</p>
          {mixedDates && (
            <a {...link('sources')} className={linkClass} data-footer-dates>
              {ko.site.footerDates}
            </a>
          )}
          <p className={`font-semibold text-on-night`}>{ko.site.footerNote}</p>
          {BUILD !== 'dev' && <p className="tabular-nums sm:ml-auto" data-footer-version>{ko.site.footerVersion(BUILD)}</p>}
        </div>
      </div>
    </footer>
  );
}
