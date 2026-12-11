// 다시 찾아오게 하기(V-3) 화면 값: 지난 방문 뒤 바뀐 것 한 줄, 누름 기록 이름, 관리자 재방문 통계.
// 세는 일은 lib(lib/inbox changesSince)와 아래 순수 함수가 하고, 문장은 content/ko.ts로 만든다. 상대 경로만 쓴다(테스트가 바로 가져온다).
import { ko } from '../../content/ko';
import { schoolDate } from '../../lib/calendar';
import type { SinceChanges } from '../../lib/inbox';
import changesJson from '../../data/changes/changes.json';

/**
 * 누름 기록 이름(체험 사용 기록 → 로그인 서비스에서는 usage_events). 개인 정보는 담지 않는다(props는 카드 종류·누른 것만).
 * usage_events 이름 검사에 더할 SQL 초안은 docs/come-back.md(이번에는 마이그레이션을 만들지 않는다).
 */
export const COME_BACK_EVENTS = {
  /** 시기별 할 일 카드의 버튼·복사·저장. props: { moment: 카드 종류, action: 'go' | 'copy' | 'grades-save' | 'secondary' } */
  moment: 'moment_card_tap',
  /** 이번 주 할 일 한 줄 또는 "할 일 전체". props: { kind: 알림 종류 | 'all' } */
  weekly: 'weekly_todo_tap',
  /** 지난 방문 뒤 바뀐 것 줄의 알림함 보기·닫기. props: { action: 'open' | 'dismiss' } */
  since: 'changed_since_tap',
} as const;

/** 업데이트 노트에서 학교 자료가 갱신된 날(kind = data) */
export function schoolDataUpdates(raw: { entries: { date: string; kind: string }[] } = changesJson): { date: string }[] {
  return raw.entries.filter((e) => e.kind === 'data').map((e) => ({ date: e.date }));
}

/** "지난 방문(11.20) 뒤 신청 기간 1개가 열렸어요, 새 비교과 모집 3개". 바뀐 게 없으면 null */
export function sinceLine(changes: SinceChanges | null): string | null {
  if (!changes) return null;
  const s = ko.comeBack.since;
  const parts = [
    changes.opened > 0 ? s.opened(changes.opened) : null,
    changes.closing > 0 ? s.closing(changes.closing) : null,
    changes.updates > 0 ? s.updates(changes.updates) : null,
    changes.recruits > 0 ? s.recruits(changes.recruits) : null,
  ].filter((p): p is string => p !== null);
  return parts.length === 0 ? null : s.line(ko.calendar.period(changes.since, changes.since), parts);
}

// ---------- 관리자 재방문 통계(체험 사용 기록으로 센다) ----------

export interface UsageLike {
  name: string;
  screen: string;
  props?: Record<string, string | number | boolean>;
  /** 기록한 시각(ms) */
  at: number;
}

/** 다시 찾아온 날로 보는 기간(화면을 연 날 뒤 1~7일) */
export const RETURN_DAYS = 7;

const dayNo = (iso: string) => Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);

export interface ReturnRate {
  screen: string;
  /** 그 화면을 연 날 수(같은 날 여러 번은 하루) */
  days: number;
  /** 그 가운데 1~7일 안에 같은 화면을 다시 연 날 수 */
  returned: number;
  /** returned / days(%, 정수) */
  percent: number;
}

/**
 * 기능(화면)별 7일 안 재방문 비율: screen_view 기록을 한국 날짜로 묶어, 연 날마다 뒤 1~7일 안에 다시 열었는지 센다.
 * 연 날이 이틀 이상인 화면만(하루만 쓴 화면은 비율이 뜻이 없다). 비율 높은 순, 같으면 날 수 많은 순, 화면 이름 순.
 * 로그인 서비스에서는 같은 방법을 학생(user_id)마다 세어 합친다(SQL 초안 docs/come-back.md).
 */
export function returnRates(events: readonly UsageLike[]): ReturnRate[] {
  const days = new Map<string, Set<number>>();
  for (const e of events) {
    if (e.name !== 'screen_view') continue;
    const set = days.get(e.screen) ?? new Set<number>();
    set.add(dayNo(schoolDate(e.at)));
    days.set(e.screen, set);
  }
  const out: ReturnRate[] = [];
  for (const [screen, set] of days) {
    if (set.size < 2) continue;
    const list = [...set].sort((a, b) => a - b);
    const returned = list.filter((d, i) => list.slice(i + 1).some((x) => x - d >= 1 && x - d <= RETURN_DAYS)).length;
    out.push({ screen, days: list.length, returned, percent: Math.round((returned / list.length) * 100) });
  }
  return out.sort((a, b) => b.percent - a.percent || b.days - a.days || a.screen.localeCompare(b.screen));
}

export type TapKind = keyof typeof ko.comeBack.admin.kinds;

/** 시기별 카드(종류별)·이번 주 할 일·바뀐 것 알림을 누른 수. 많은 순 */
export function comeBackTaps(events: readonly UsageLike[]): { kind: TapKind; count: number }[] {
  const counts = new Map<TapKind, number>();
  const add = (k: TapKind) => counts.set(k, (counts.get(k) ?? 0) + 1);
  for (const e of events) {
    if (e.name === COME_BACK_EVENTS.moment && typeof e.props?.moment === 'string' && e.props.moment in ko.comeBack.admin.kinds) add(e.props.moment as TapKind);
    else if (e.name === COME_BACK_EVENTS.weekly) add('weekly');
    else if (e.name === COME_BACK_EVENTS.since) add('since');
  }
  return [...counts.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
}

// ---------- 방문 기록(마지막 방문 날·방문 수) ----------

export interface Visits {
  /** 방문한 날 수(같은 날 여러 번은 한 번) */
  visits: number;
  /** 마지막 방문 날 YYYY-MM-DD */
  last: string | null;
  /** 그 앞 방문 날(지난 방문 뒤 바뀐 것을 세는 기준) */
  prev: string | null;
  /** 닫은 "바뀐 것" 줄의 기준 날(prev). 같은 prev면 다시 보이지 않는다 */
  dismissed: string | null;
}
export const NO_VISITS: Visits = { visits: 0, last: null, prev: null, dismissed: null };

/** 오늘 방문을 더한 값. 같은 날 다시 오면 그대로(같은 입력이면 같은 결과) */
export function visitOn(v: Visits, today: string): Visits {
  if (v.last === today) return v;
  return { ...v, visits: v.visits + 1, prev: v.last, last: today };
}

/** 홈 화면에 추가 안내: 두 번째 방문(다른 날)부터 */
export const INSTALL_HINT_FROM_VISIT = 2;
/** 닫으면 이 날 수 동안 다시 보이지 않는다(AF-4) */
export const INSTALL_HINT_QUIET_DAYS = 30;

/** YYYY-MM-DD 두 날 사이 날 수(b − a) */
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * 안내를 보일지. dismissed는 닫은 날(YYYY-MM-DD). 예전 저장값 '1'(날짜 없이 닫음)은 날을 알 수 없어 계속 닫힌 채로 둔다.
 * 오늘 날짜는 인자로 받는다(같은 입력이면 같은 결과).
 */
export function showInstallHint(v: Pick<Visits, 'visits'>, dismissed: string | null = null, today: string | null = null): boolean {
  if (v.visits < INSTALL_HINT_FROM_VISIT) return false;
  if (dismissed === null) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dismissed) || today === null) return false;
  return daysBetween(dismissed, today) >= INSTALL_HINT_QUIET_DAYS;
}

/** 지난 방문 뒤 바뀐 것을 셀 기준 날. 처음 방문이거나 그 줄을 닫았으면 null */
export const sinceDate = (v: Visits): string | null => (v.prev && v.dismissed !== v.prev ? v.prev : null);
