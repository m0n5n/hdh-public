// 지난 방문 뒤 바뀐 것(V-3): 마지막 방문 날(since)과 오늘(today) 사이에 새로 열린 신청 기간, 가까워진 마감,
// 갱신된 학교 자료, 새 비교과 모집을 센다. 각 기능이 계산한 날짜만 받고, 문장은 만들지 않는다(viewModel이 한 줄로 만든다).
// 오늘 날짜는 인자다. 같은 입력이면 같은 결과.
import { INBOX_SOON_DAYS, type DatedRef } from './index';

export interface SinceInput {
  /** 마지막 방문 날 YYYY-MM-DD. 처음 방문이면 null */
  since: string | null;
  today: string;
  /** 학생에게 해당하는 학사일정 신청 기간(안내 일정 제외) */
  periods: readonly DatedRef[];
  /** 신청할 수 있는 비교과 모집(신청 기간) */
  recruits: readonly DatedRef[];
  /** 학교 자료 갱신 날짜(업데이트 노트의 학교 자료 줄) */
  updates: readonly { date: string }[];
  /** 마감이 며칠 안으로 들어오면 "가까워짐"으로 볼까(알림함 곧 마감과 같은 D-7) */
  soonDays?: number;
}

export interface SinceChanges {
  since: string;
  /** 지난 방문 뒤 시작했고 아직 끝나지 않은 신청 기간 */
  opened: number;
  /** 지난 방문 때는 마감이 soonDays보다 멀었는데 지금은 soonDays 안인 신청 기간·모집 */
  closing: number;
  /** 지난 방문 뒤에 갱신된 학교 자료 */
  updates: number;
  /** 지난 방문 뒤 신청을 받기 시작한 비교과 모집 */
  recruits: number;
}

const DAY = 86_400_000;
const dayNo = (d: string) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY);

/** 바뀐 것이 하나도 없거나, 처음 방문이거나, 같은 날 다시 왔으면 null(화면은 아무것도 보이지 않는다) */
export function changesSince(input: SinceInput): SinceChanges | null {
  const { since, today } = input;
  if (!since || since >= today) return null;
  const soon = input.soonDays ?? INBOX_SOON_DAYS;
  const s = dayNo(since);
  const t = dayNo(today);
  const openedSince = (r: DatedRef) => dayNo(r.start) > s && dayNo(r.start) <= t && dayNo(r.end) >= t;
  const closingNow = (r: DatedRef) => dayNo(r.end) >= t && dayNo(r.end) - t <= soon && dayNo(r.end) - s > soon;
  const result: SinceChanges = {
    since,
    opened: input.periods.filter(openedSince).length,
    closing: [...input.periods, ...input.recruits].filter(closingNow).length,
    updates: input.updates.filter((u) => dayNo(u.date) > s && dayNo(u.date) <= t).length,
    recruits: input.recruits.filter(openedSince).length,
  };
  return result.opened + result.closing + result.updates + result.recruits === 0 ? null : result;
}
