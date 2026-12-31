// 시작 질문(/input)에서 트랙 찾기(/explore)로 갔다가 돌아오는 길: 답하던 것을 이번 방문 동안만 기억한다(저장하지 않는다).
// 트랙 조합 화면은 이 답을 지우지 않고 고른 트랙 · 진로만 얹어 다음 질문으로 돌려보낸다(D-081).
import { bookGoalId } from '../../lib/career';
import type { Curriculum } from '../../lib/curriculum/load';
import { pickPrimary, pickSecond, type MajorPick } from './viewModel';

/** 기본 정보와 진로. 성적표에서 온 값은 여기에 두지 않는다 */
export interface Basic {
  freshman: boolean | null;
  year: number | null;
  school: string;
  major: MajorPick;
  /** 학과 학생이 "학과 하나로 졸업"을 확인했다 */
  secondSeen: boolean;
  /** 고른 직무 id, 'own'(직접 쓰기), ''(아직 몰라요). null이면 아직 답하지 않았다 */
  job: string | null;
  /** 트랙 조합에서 고른 진로의 이름. 추천 조합의 분야 이름처럼 그 전공의 진로 목록에 없을 수 있다 */
  jobText?: string;
}

let draft: Basic | null = null;
/** 시작 질문에서 "트랙 찾아보기"로 나갔다 */
let away = false;

export const readDraft = (): Basic | null => draft;
export function keepDraft(b: Basic | null) {
  draft = b;
  if (!b) away = false;
}
export function leaveForTracks() {
  away = draft !== null;
}
/** 트랙을 찾으러 나온 학생이 답하던 것. 아니면 null */
export const awayDraft = (): Basic | null => (away ? draft : null);

/** 답하던 것에 고른 전공(b가 없으면 하나로 졸업)과 진로를 얹는다. 신입생인지 · 입학연도 · 소속은 그대로 */
export function withPair(cur: Curriculum, basic: Basic, a: string, b: string | null, career: string | null): Basic {
  const first = pickPrimary(cur, basic.major, a);
  const dept = cur.units.get(a)?.kind === 'department';
  const major = dept ? pickSecond(first, b ?? '') : { ...first, slots: { ...first.slots, secondary: b ?? '' } };
  return { ...basic, secondSeen: true, major, ...(career ? { job: bookGoalId(career), jobText: career } : {}) };
}
/** 고른 조합을 들고 시작 질문으로 돌아간다 */
export function bringPair(cur: Curriculum, a: string, b: string | null, career: string | null) {
  if (draft) draft = withPair(cur, draft, a, b, career);
}
/** 트랙 조합에서 고른 진로가 지금 답인지. 진로 목록에 없어도 책자의 이름이라 로드맵의 목표가 된다 */
export const foundJob = (basic: Basic): { id: string; name: string } | null => (basic.jobText && basic.job === bookGoalId(basic.jobText) ? { id: basic.job, name: basic.jobText } : null);
/** 돌아온 뒤 한 번: 남은 질문부터 연다 */
export function takeReturn(): boolean {
  const was = away;
  away = false;
  return was;
}
