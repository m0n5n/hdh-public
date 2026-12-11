// "도움 됐나요?"(M-4) 값: 응답 한 건의 모양, 저장 목록에 더하기, 로그인 서비스용 사용 기록(usage_events) 한 줄,
// 관리자 화면의 날짜별·화면별 도움 됐어요 비율. 시계는 인자(at)로 받는다.
import { ko } from '../../content/ko';
import type { ScreenId } from '../demo/screens';

export const FEEDBACK_REASONS = ['wrong', 'hard', 'missing'] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];
export type FeedbackResult = 'up' | 'down';

/** 메모 최대 길이(usage_events.props 2KB 제한 안) */
export const MEMO_MAX = 200;

/** "도움 됐나요?"를 두는 화면(D-016 P-2: 도움 허브 한 곳에만. 예전에는 주요 화면 16곳 아래) */
export const FEEDBACK_SCREENS: readonly ScreenId[] = ['help'];

export interface FeedbackEntry {
  screen: string;
  result: FeedbackResult;
  reasons: FeedbackReason[];
  /** 학생이 적은 경우만 */
  memo?: string;
  /** 응답한 날(YYYY-MM-DD) */
  day: string;
  studentId: string;
}

/** 메모 다듬기: 앞뒤 공백을 빼고 길이를 자른다. 비면 undefined(저장하지 않는다) */
export function cleanMemo(memo: string | undefined): string | undefined {
  const v = (memo ?? '').replace(/\s+/g, ' ').trim().slice(0, MEMO_MAX);
  return v ? v : undefined;
}

export function makeFeedback(input: { screen: string; result: FeedbackResult; reasons?: readonly FeedbackReason[]; memo?: string; at: Date; studentId: string }): FeedbackEntry {
  const reasons = input.result === 'down' ? FEEDBACK_REASONS.filter((r) => input.reasons?.includes(r)) : [];
  const memo = input.result === 'down' ? cleanMemo(input.memo) : undefined;
  const y = input.at.getFullYear();
  const m = String(input.at.getMonth() + 1).padStart(2, '0');
  const d = String(input.at.getDate()).padStart(2, '0');
  return { screen: input.screen, result: input.result, reasons, ...(memo ? { memo } : {}), day: `${y}-${m}-${d}`, studentId: input.studentId };
}

/** 같은 학생이 같은 날 같은 화면에 다시 답하면 앞 답을 바꾼다. 최대 max건(오래된 것부터 버린다) */
export function addFeedback(list: readonly FeedbackEntry[], entry: FeedbackEntry, max = 500): FeedbackEntry[] {
  const rest = list.filter((x) => !(x.studentId === entry.studentId && x.day === entry.day && x.screen === entry.screen));
  return [...rest, entry].slice(-max);
}

/**
 * 로그인 서비스에서 usage_events에 넣을 한 줄(supabase/migrations/20261128000000_feedback.sql).
 * 화면과 결과만 담고, 메모는 학생이 쓴 경우만 담는다. 학생 id는 담지 않는다(user_id는 데이터베이스가 auth.uid()로 넣는다).
 */
export function feedbackEvent(entry: FeedbackEntry): { name: 'feedback'; screen: string; props: Record<string, string> } {
  return {
    name: 'feedback',
    screen: entry.screen.slice(0, 40),
    props: { result: entry.result, ...(entry.reasons.length > 0 ? { reasons: entry.reasons.join(',') } : {}), ...(entry.memo ? { memo: entry.memo } : {}) },
  };
}

export interface FeedbackRow {
  day: string;
  screen: string;
  up: number;
  total: number;
  percent: number;
  text: string;
}
export interface FeedbackDay {
  day: string;
  rows: FeedbackRow[];
}
export interface FeedbackAdminView {
  days: FeedbackDay[];
  reasons: { id: FeedbackReason; label: string; count: number }[];
  total: number;
}

/** 날짜별(최근 날이 위) · 화면별 도움 됐어요 비율. 비율은 반올림한 백분율 */
export function buildFeedbackAdmin(list: readonly FeedbackEntry[]): FeedbackAdminView {
  const by = new Map<string, Map<string, { up: number; total: number }>>();
  for (const x of list) {
    const day = by.get(x.day) ?? new Map();
    const cell = day.get(x.screen) ?? { up: 0, total: 0 };
    cell.total += 1;
    if (x.result === 'up') cell.up += 1;
    day.set(x.screen, cell);
    by.set(x.day, day);
  }
  const days = [...by.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, cells]) => ({
      day,
      rows: [...cells.entries()]
        .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]))
        .map(([screen, c]) => {
          const percent = Math.round((c.up / c.total) * 100);
          return { day, screen, up: c.up, total: c.total, percent, text: ko.feedback.adminRow(c.up, c.total, percent) };
        }),
    }));
  const reasons = FEEDBACK_REASONS.map((id) => ({ id, label: ko.feedback.reasons[id], count: list.filter((x) => x.reasons.includes(id)).length }));
  return { days, reasons, total: list.length };
}
