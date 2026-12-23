'use client';

// 체험 모드 상태의 가벼운 자리(AF-1 휴대폰 성능): 주소 ↔ 화면 이름, 상태의 모양(Ctx), useApp.
// 교육과정·계산 모듈을 가져오지 않는다(타입만). 처음 방문자 화면(로그인 전 첫 화면 · 서비스 소개)은 이것만으로 그리고,
// 전체 상태(./state.tsx, 교육과정 자료와 계산)는 체험을 시작하거나 다른 화면으로 갈 때 불러온다(./Shell.tsx).
import { createContext, useContext } from 'react';
import type { Student } from '@/lib/curriculum/schema';
import type { DemoStudentId } from '@/lib/school/demo';
import type { Assessment, Change } from '@/lib/engine';
import type { OperatedLog } from '@/lib/extracurricular/operated';
import type { InProgressCourse, Roadmap } from '@/lib/roadmap';
import type { ReferencePlan } from '@/lib/change';
import type { BasisView } from '@/features/status/basisViewModel';
import { MERGED, SCREEN_IDS, isMerged, type Destination, type ScreenId, type TabId } from './screens';
export { SCREEN_IDS, type Destination, type ScreenId };

/** 한 단계 아래 주소를 쓰는 화면(공유받은 카드 보기, 질문 3개로 계획 만들기, 기능 한눈에) */
const NESTED: Partial<Record<ScreenId, string>> = { 'consult-view': '/consult/view', 'plan-quick': '/plan/quick', 'help-features': '/help/features', 'roadmap-compare': '/roadmap/compare' };
/**
 * 화면 → 주소. home만 "/"이고 나머지는 "/<화면>"이다(src/app/<화면>/page.tsx).
 * 합친 화면(V-2)은 품은 화면의 탭 주소(/status?tab=requirements)
 */
export const pathOf = (d: Destination): string => {
  if (isMerged(d)) return `${pathOf(MERGED[d].screen)}?tab=${d}`;
  return NESTED[d] ?? (d === 'home' ? '/' : `/${d}`);
};
/** 주소 뒤에 검색어(?q=)를 붙인다. 탭 주소(?tab=)면 &로 잇는다 */
export const withQuery = (path: string, key: string, value: string): string => `${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(value)}`;
/** 바로가기(#kim/requirements)의 화면 이름 → 옮겨 갈 곳. 합친 화면의 옛 이름도 받는다 */
export const destinationOf = (name: string): Destination => (isMerged(name) ? name : screenOf(name));
export const screenOf = (pathname: string): ScreenId => {
  const clean = `/${pathname.replace(/^\/+|\/+$/g, '')}`;
  const nested = (Object.keys(NESTED) as ScreenId[]).find((k) => NESTED[k] === clean);
  if (nested) return nested;
  const id = clean.slice(1) || 'home';
  return (SCREEN_IDS as readonly string[]).includes(id) ? (id as ScreenId) : 'home';
};

/** 진로 로드맵의 추가 기능 화면(D-009). 메뉴에 따로 두지 않고, 돌아가기를 누르면 진로 로드맵으로 간다. */
export const ROADMAP_TOOLS: readonly ScreenId[] = ['explore', 'design', 'change', 'overseas', 'navigate', 'compare'];

/** me: 성적표 붙여넣기로 만든 내 정보(브라우저 저장소에만 둔다, MY_KEY) */
export type StudentId = DemoStudentId | 'me';
export { DEFAULT_STUDENT } from './defaults';
/** 가상 학생 고르기 화면의 순서(학년순). 학부가 겹치지 않게 다섯 명을 두고, 여섯째부터 시연 상황 학생(송바름 #song, 오누리 #oh, 임가온 #lim)을 둔다. 모두 가상 학생 */
export const STUDENT_ORDER: readonly DemoStudentId[] = ['lee', 'park', 'kim', 'han', 'choi', 'song', 'oh', 'lim'];
export const GRADE_LABEL: Record<DemoStudentId, string> = { kim: '3학년', park: '2학년', lee: '1학년', han: '3학년', choi: '3학년', song: '3학년', oh: '3학년', lim: '3학년' };
/** 학년 표시. 체험 학생은 GRADE_LABEL, 내 정보는 다닌 학기 수로 어림한다(다음 학기 기준, 4학년까지) */
export const gradeLabelOf = (id: StudentId, s: Student): string => (id === 'me' ? `${Math.min(4, Math.floor(s.completedTerms / 2) + 1)}학년` : GRADE_LABEL[id]);

/** 내 정보(온보딩으로 만든 학생 값과 목표). 이름·학번은 담지 않는다 */
export interface MyInfo {
  student: Student;
  /** 이번 학기 수강 중 과목(로드맵의 이번 학기에 수강 중으로 넣는다) */
  enrolled: InProgressCourse[];
  goals: { jobId?: string; jobText?: string; targetTerm?: string; interests: string[] };
  /** 성적표에서 읽은 과목 수(첫 화면 알림) */
  readCourses: number;
}
/** 첫 화면(홈 허브, M-2)에 한 번 보이는 알림. seen은 그 화면을 한 번 그린 뒤 true */
export interface WelcomeNotice {
  courses: number;
  screen: ScreenId;
  seen: boolean;
}

export interface UsageEvent {
  name: string;
  screen: string;
  props?: Record<string, string | number | boolean>;
  at: number;
}

/** advisor: 지도교수 화면 체험(가상 교수 한 명). 학생이 공유한 카드만 본다 */
export type Role = 'student' | 'admin' | 'advisor';

export interface Ctx {
  screen: ScreenId;
  /** 지금 화면의 탭(V-2, 주소의 ?tab=). 탭이 없는 화면이면 화면 id 그대로 */
  tab: TabId | ScreenId;
  studentId: StudentId;
  student: Student;
  assessment: Assessment;
  /** 학생 정보의 "영어커뮤니케이션 면제"(영어 우수자). 체험 모드에서는 화면 안에서만 바꾼다 */
  setEnglishExempt: (v: boolean) => void;
  /** 과목코드가 없는 지난 학기 이수 기록(K-MOOC·학점교류 등 직접 입력 과목). 체험 모드에서는 화면 안에서만 바꾼다 */
  setCustomRecords: (records: Student['customRecords']) => void;
  /** 비교과 "내가 한 활동 기록하기"로 더한 운영 기록. 체험 모드에서는 화면 안에서만 바꾼다 */
  operatedLogs: OperatedLog[];
  /** 기록을 더하기 전 학생(기록을 지울 때 처음부터 다시 넣는다) */
  baseStudent: Student;
  /** 기록 목록과 그 기록을 넣은 학생 값(lib/extracurricular/operated.ts recordOperated가 만든 값)을 함께 바꾼다 */
  setOperated: (logs: OperatedLog[], student: Student) => void;
  signedIn: boolean;
  role: Role;
  isDept: boolean;
  /** 지금 학생에게 적용한 교육과정 학번(머리·바닥의 기준 한 줄). 판정(assessment.report.admissionYear)과 같은 값 */
  admissionYear: number;
  /** 사용 가이드 장면 안인지(G-1). 장면에서는 첫 방문 안내처럼 저장소에 기대는 것을 그리지 않는다 */
  inScene: boolean;
  go: (s: Destination) => void;
  back: () => void;
  canGoBack: boolean;
  /** 그 학생으로 들어간다. to를 주면 홈 대신 그 화면으로(첫 화면의 화면 조각, T-2) */
  signIn: (id: StudentId, to?: Destination) => void;
  signInAdmin: () => void;
  /** 지도교수 화면 체험으로 들어간다. to를 주면 그 주소(공유 링크 등)로 간다 */
  signInAdvisor: (to?: string) => void;
  signOut: () => void;
  /** 내 정보(없으면 null). 브라우저 저장소에 두고, 저장이 막혀도 이번 방문 동안은 메모리에서 쓴다 */
  me: MyInfo | null;
  /** 온보딩을 마치면: 내 정보를 저장하고 내 정보로 들어가 질문 3개로 계획 만들기(T-1) → 홈 허브에서 알림을 한 번 보인다(M-2) */
  /** to: 저장한 뒤 갈 화면(기본 질문 3개로 계획, 신입생 시작은 홈) */
  saveMe: (info: MyInfo, to?: 'plan-quick' | 'home') => void;
  /** 내 정보 다시 입력: 저장한 내 정보를 지우고 온보딩으로 간다 */
  clearMe: () => void;
  welcome: WelcomeNotice | null;
  dismissWelcome: () => void;
  toast: string | null;
  showToast: (t: string) => void;
  // 로드맵
  roadmaps: Roadmap[];
  /**
   * 대표 로드맵 = 기준 계획(T-1 "답이 하나로"): 학생이 고른 적이 없으면(chosen 아님) 자동 배치 안(기본 조건)을 옮긴 로드맵, 고른 뒤에는 저장한 대표 로드맵.
   * 홈·로드맵·이수 현황·졸업 내비가 모두 이 값으로 센다. 고치면(updateRoadmap) 이 값에서 고쳐 저장하고 "고른 것"이 된다
   */
  representative: Roadmap;
  /** 기준 계획이 어디서 왔는지와 자동 배치 결과(lib/change referenceRoadmap) */
  reference: ReferencePlan;
  openRoadmapId: string;
  openRoadmap: (id: string) => void;
  createRoadmap: (combo: Change, title: string) => Roadmap | null;
  addRoadmap: (r: Roadmap) => boolean;
  /** step: 되돌리기에서 따로 한 번으로 셀 변경의 이름(없으면 짧은 사이의 고치기는 한 번으로 합친다) */
  updateRoadmap: (id: string, fn: (r: Roadmap) => Roadmap, step?: string) => void;
  /** 사본 만들기(대표 아님 · 공개 안 함). 10개가 찼으면 false */
  copyRoadmap: (id: string) => boolean;
  deleteRoadmap: (id: string) => void;
  setRepresentative: (id: string) => void;
  resetDemo: () => void;
  // 되돌리기 / 다시하기(M-6): 로드맵·비교함 편집, 학생마다 최근 20개
  undo: () => boolean;
  redo: () => boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** 기준 학기 표시(K-5) 값. 처음 부를 때 한 번 센다(같은 학생·대표 로드맵·판정이면 같은 값). useBasisView가 쓴다 */
  basisView: () => BasisView;
  // 사용 기록
  events: UsageEvent[];
  log: (name: string, props?: UsageEvent['props']) => void;
}

/**
 * 브라우저에서만 그린다(src/components/ClientOnly 안에서 쓴다). 그래서 첫 상태를 localStorage에서 바로 읽어도
 * 서버 HTML과 어긋나지 않는다.
 */
export interface SceneMode {
  /** 장면의 학생. null이면 로그인 전 화면 */
  studentId: StudentId | null;
  /** 처음 보일 화면(합친 화면의 탭 이름도 된다) */
  screen: Destination;
}

export const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider가 필요합니다');
  return c;
}
