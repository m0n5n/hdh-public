// "직접 해 보기" 코치(G-2) 값: 가이드 장(src/data/guide/scenes)의 단계를 실제 화면 위 안내(밝히기 + 말풍선)로 바꾼다.
// 시연 투어(?tour=1, 첫 화면 "3분 둘러보기")도 같은 코치다: 1장 + 4장 + 5장을 이어 붙인 목록(예전 src/data/tour/steps.json은 없앴다).
// 화면(CoachLayer.tsx)은 이 값만 그린다(tests/tour.test.ts).
import type { Destination } from '../../demo/screens';
import type { GuideChapter } from '../schema';
import { CHAPTERS } from '../scenes';

/** 시연 투어가 잇는 장(3분): 시작하기 → 질문 3개로 졸업 계획 → 트랙 바꾸면? */
// RM-3: 가운데 장을 "질문 3개로 졸업 계획"에서 "진로 로드맵"(목표 → 지도 → 진단)으로 바꿨다. 3분 안(13단계)을 지키려고 더하지 않고 바꿨다
export const TOUR_CHAPTERS = ['start', 'roadmap', 'change'] as const;
/** 코치 목록: 시연 투어이거나 장 하나 */
export type CoachList = string;
export const TOUR_LIST = 'tour';

export interface CoachStep {
  id: string;
  chapter: string;
  /** 말풍선 제목(장 이름) */
  title: string;
  /** 말풍선 한 문장(장면의 자막과 같다) */
  body: string;
  screen: Destination;
  /** 로그인 전 화면(체험 학생 고르기·성적표 붙여넣기) */
  guest: boolean;
  /** 밝힐 부분의 data-guide 이름 */
  target: string;
  /** click: 학생이 실제로 누르면 다음으로. read: 읽고 다음 */
  mode: 'click' | 'read';
}

const stepsOf = (c: GuideChapter): CoachStep[] =>
  c.steps.map((s) => ({
    id: `${c.id}:${s.id}`,
    chapter: c.id,
    title: c.title,
    body: s.caption,
    screen: s.screen,
    guest: s.guest === true,
    target: s.coach?.target ?? s.actions.at(-1)!.target,
    mode: s.coach?.mode ?? 'read',
  }));

/** 목록의 단계. 모르는 목록이면 빈 목록 */
export function coachSteps(list: CoachList, chapters: readonly GuideChapter[] = CHAPTERS): CoachStep[] {
  const ids: readonly string[] = list === TOUR_LIST ? TOUR_CHAPTERS : [list];
  return ids.flatMap((id) => {
    const c = chapters.find((x) => x.id === id);
    return c ? stepsOf(c) : [];
  });
}

/** 시연 투어·가이드 장면이 쓰는 체험 학생 */
export const coachStudent = (chapters: readonly GuideChapter[] = CHAPTERS): string => chapters[0].student;

/** 그 단계를 볼 수 있는 상태인지(guest면 학생으로 들어가 있지 않을 때, 아니면 시연 학생일 때). 시연 투어가 쓴다 */
export function tourAs(step: { guest?: boolean }, session: { signedIn: boolean; role: string; studentId: string }, student: string): 'ok' | 'sign-out' | 'sign-in' {
  const isStudent = session.signedIn && session.role === 'student';
  if (step.guest) return isStudent ? 'sign-out' : 'ok';
  return isStudent && session.studentId === student ? 'ok' : 'sign-in';
}

/**
 * "직접 해 보기"(장 하나)는 지금 들어와 있는 학생 그대로 한다: 학생으로 들어와 있으면 나가지 않고,
 * 체험 학생 고르기 단계는 건너뛴다('skip'). 들어와 있지 않으면 로그인 전 단계는 그대로, 나머지는 체험 학생으로 들어간다.
 */
export function coachAs(step: Pick<CoachStep, 'guest' | 'screen'>, session: { signedIn: boolean; role: string }): 'ok' | 'sign-in' | 'skip' {
  const isStudent = session.signedIn && session.role === 'student';
  if (isStudent) return step.screen === 'login' ? 'skip' : 'ok';
  return step.guest ? 'ok' : 'sign-in';
}

export interface TourState {
  active: boolean;
  index: number;
  /** 지금 목록(시연 투어 'tour' 또는 장 id) */
  list: CoachList;
}
export type TourAction = { type: 'start'; list?: CoachList } | { type: 'next' } | { type: 'prev' } | { type: 'skip' } | { type: 'go'; index: number };

export const TOUR_OFF: TourState = { active: false, index: 0, list: TOUR_LIST };

/** 다음은 마지막에서 끝내고, 이전은 처음에서 멈춘다. 건너뛰기(그만하기)는 끝낸다. count: 지금 목록의 단계 수 */
export function tourReducer(state: TourState, action: TourAction, count: number): TourState {
  switch (action.type) {
    case 'start':
      return { active: true, index: 0, list: action.list ?? TOUR_LIST };
    case 'skip':
      return TOUR_OFF;
    case 'next':
      return state.index + 1 >= count ? TOUR_OFF : { ...state, active: true, index: state.index + 1 };
    case 'prev':
      return { ...state, index: Math.max(0, state.index - 1) };
    case 'go':
      return { ...state, active: true, index: Math.min(count - 1, Math.max(0, action.index)) };
  }
}

/** 키보드: 오른쪽·Enter 다음, 왼쪽 이전, Esc 그만하기 */
export function keyAction(key: string): TourAction | null {
  if (key === 'ArrowRight' || key === 'Enter') return { type: 'next' };
  if (key === 'ArrowLeft') return { type: 'prev' };
  if (key === 'Escape') return { type: 'skip' };
  return null;
}

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** 밝힐 상자(여백 pad만큼 넓히고 화면 안으로 자른다) */
export function spotlight(target: Rect, viewport: { width: number; height: number }, pad = 8): Rect {
  const top = Math.max(4, target.top - pad);
  const left = Math.max(4, target.left - pad);
  const bottom = Math.min(viewport.height - 4, target.top + target.height + pad);
  const right = Math.min(viewport.width - 4, target.left + target.width + pad);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/**
 * 말풍선 자리: 밝힌 상자 아래에 자리가 있으면 아래, 없으면 위, 둘 다 없으면 화면 아래쪽에 붙인다.
 * 가로는 상자 왼쪽에 맞추되 화면 밖으로 나가지 않게(휴대폰은 양옆 16px).
 */
export function bubblePlace(spot: Rect, viewport: { width: number; height: number }, bubble: { width: number; height: number }, gap = 12): { top: number; left: number; side: 'below' | 'above' | 'bottom' } {
  const width = Math.min(bubble.width, viewport.width - 32);
  const left = Math.min(Math.max(16, spot.left), viewport.width - 16 - width);
  const below = spot.top + spot.height + gap;
  if (below + bubble.height <= viewport.height - 16) return { top: below, left, side: 'below' };
  const above = spot.top - gap - bubble.height;
  if (above >= 16) return { top: above, left, side: 'above' };
  return { top: Math.max(16, viewport.height - 16 - bubble.height), left, side: 'bottom' };
}
