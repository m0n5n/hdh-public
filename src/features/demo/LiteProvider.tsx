'use client';

// 처음 방문자 화면(로그인 전 첫 화면 · 서비스 소개)의 가벼운 상태(AF-1 휴대폰 성능).
// 체험 상태(./state.tsx)는 교육과정 자료(약 1.5MB)를 읽고 기본 학생을 판정해야 그릴 수 있다. 처음 온 사람은 그 값을 보지 않으므로
// 이 화면들은 주소 · 화면 이름 · 기준 값(빌드 때 센 ./siteBasis)만으로 그린다. 학생 값이 필요한 일(체험 시작, 다른 화면으로 가기)은
// upgrade로 전체 상태를 불러온 뒤 그 상태에서 다시 한다(./Shell.tsx). 그래서 계산 결과는 전과 같다.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { NavContext } from '@/components/nav';
import { AppCtx, DEFAULT_STUDENT, pathOf, screenOf, type Ctx } from './appContext';
import { SCREEN_TABS, tabOf, type ScreenId, type TabHost, type TabId } from './screens';
import { useSiteBasis } from './siteBasis';

/** 전체 상태에서 다시 할 일(체험 시작 등) */
export type Pending = (ctx: Ctx) => void;

/** 가벼운 상태로 그릴 수 있는 주소(로그인 전 첫 화면 · 서비스 소개 · 사용 가이드. 가이드의 장면 무대는 재생할 때 체험 상태를 따로 받는다) */
export const LITE_PATHS: readonly string[] = ['/', '/about', '/guide', '/how-to-use'];
export const isLitePath = (pathname: string): boolean => LITE_PATHS.includes(pathname.replace(/\/+$/, '') || '/');

/** 학생 값: 가벼운 상태에는 없다. 처음 방문자 화면이 이 값을 읽으면 개발 중에 바로 알 수 있게 멈춘다 */
function missing(name: string): never {
  throw new Error(`처음 방문자 화면(LiteProvider)에는 ${name} 값이 없어요. 이 화면을 LITE_PATHS에서 빼거나 upgrade로 전체 상태를 불러와 주세요`);
}

const STUDENT_FIELDS = ['student', 'baseStudent', 'assessment', 'operatedLogs', 'roadmaps', 'representative', 'reference', 'openRoadmapId', 'events'] as const;
type StudentField = (typeof STUDENT_FIELDS)[number];

/** 학생 값 자리를 "읽으면 멈춤"으로 채운다 */
function withoutStudent(base: Omit<Ctx, StudentField>): Ctx {
  const value = { ...base };
  for (const name of STUDENT_FIELDS) Object.defineProperty(value, name, { get: () => missing(name), enumerable: false });
  return value as Ctx;
}

export function LiteProvider({ children, upgrade }: { children: ReactNode; upgrade: (then?: Pending) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const basis = useSiteBasis();
  const screen: ScreenId = screenOf(pathname);
  const tab: TabId | ScreenId = screen in SCREEN_TABS ? tabOf(screen as TabHost, search.get('tab')) : screen;
  const [toast, setToast] = useState<string | null>(null);
  const [pushes, setPushes] = useState(0);
  useEffect(() => {
    if (toast === null) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);
  const later = (then: Pending) => () => upgrade(then);

  const value = withoutStudent({
    screen,
    tab,
    studentId: DEFAULT_STUDENT,
    signedIn: false,
    role: 'student',
    isDept: basis.isDept,
    admissionYear: basis.admissionYear,
    inScene: false,
    me: null,
    welcome: null,
    dismissWelcome: () => {},
    toast,
    showToast: (t: string) => setToast(t),
    // 화면 옮기기: 가벼운 화면끼리는 주소만, 그 밖은 주소가 바뀌면 ./Shell.tsx가 전체 상태를 불러온다
    go: (d) => {
      setPushes((n) => n + 1);
      router.push(pathOf(d));
    },
    back: () => router.back(),
    canGoBack: pushes > 0,
    signIn: (id, to, note) => upgrade((c) => c.signIn(id, to, note)),
    startTrial: (id, as) => upgrade((c) => c.startTrial(id, as)),
    signInAdmin: () => upgrade((c) => c.signInAdmin()),
    signInAdvisor: (to) => upgrade((c) => c.signInAdvisor(to)),
    signOut: () => {},
    fixMe: (info, roadmap) => upgrade((c) => c.fixMe(info, roadmap)),
    saveMe: (info, to, roadmap) => upgrade((c) => c.saveMe(info, to, roadmap)),
    clearMe: later((c) => c.clearMe()),
    setEnglishExempt: (v) => upgrade((c) => c.setEnglishExempt(v)),
    setCustomRecords: (r) => upgrade((c) => c.setCustomRecords(r)),
    setOperated: (logs, s) => upgrade((c) => c.setOperated(logs, s)),
    openRoadmap: (id) => upgrade((c) => c.openRoadmap(id)),
    updateRoadmap: (id, fn, step) => upgrade((c) => c.updateRoadmap(id, fn, step)),
    copyRoadmap: () => missing('copyRoadmap'),
    deleteRoadmap: (id) => upgrade((c) => c.deleteRoadmap(id)),
    setRepresentative: (id) => upgrade((c) => c.setRepresentative(id)),
    resetDemo: later((c) => c.resetDemo()),
    createRoadmap: () => missing('createRoadmap'),
    addRoadmap: () => missing('addRoadmap'),
    undo: () => false,
    redo: () => false,
    canUndo: false,
    canRedo: false,
    basisView: () => missing('basisView'),
    // 사용 기록은 전체 상태에서만 남긴다(처음 방문자 화면의 화면 보기 기록은 남기지 않는다)
    log: () => {},
  });
  return (
    <AppCtx.Provider value={value}>
      <NavContext.Provider value={{ canGoBack: pushes > 0, back: () => router.back() }}>{children}</NavContext.Provider>
    </AppCtx.Provider>
  );
}
