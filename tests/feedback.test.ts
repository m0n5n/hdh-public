// "도움 됐나요?"(M-4): 응답 만들기·저장 목록(같은 날 같은 화면은 바꾸기)·usage_events 한 줄(학생 id 없음)·관리자 날짜별 비율·마이그레이션.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addFeedback, buildFeedbackAdmin, cleanMemo, feedbackEvent, FEEDBACK_SCREENS, makeFeedback, MEMO_MAX } from '../src/features/feedback/viewModel';
import { SCREEN_IDS } from '../src/features/demo/screens';

const at = new Date(2026, 10, 27, 14, 0);

describe('피드백 저장', () => {
  it('도움 됐어요는 이유·메모를 담지 않는다', () => {
    expect(makeFeedback({ screen: 'home', result: 'up', reasons: ['hard'], memo: '좋아요', at, studentId: 'song' })).toEqual({ screen: 'home', result: 'up', reasons: [], day: '2026-11-27', studentId: 'song' });
  });
  it('아쉬워요: 이유는 정해진 순서로, 메모는 학생이 쓴 경우만(공백 정리·길이 제한)', () => {
    const e = makeFeedback({ screen: 'status', result: 'down', reasons: ['missing', 'wrong'], memo: '  숫자가   달라요 ', at, studentId: 'kim' });
    expect(e.reasons).toEqual(['wrong', 'missing']);
    expect(e.memo).toBe('숫자가 달라요');
    expect(makeFeedback({ screen: 'status', result: 'down', memo: '   ', at, studentId: 'kim' }).memo).toBeUndefined();
    expect(cleanMemo('가'.repeat(300))).toHaveLength(MEMO_MAX);
  });
  it('같은 학생·같은 날·같은 화면은 앞 응답을 바꾼다', () => {
    const a = makeFeedback({ screen: 'home', result: 'up', at, studentId: 'song' });
    const b = makeFeedback({ screen: 'home', result: 'down', at, studentId: 'song' });
    const c = makeFeedback({ screen: 'home', result: 'up', at, studentId: 'kim' });
    expect(addFeedback(addFeedback(addFeedback([], a), c), b)).toEqual([c, b]);
  });
  it('usage_events 한 줄: 화면·결과(·이유·메모)만, 학생 id 없음', () => {
    const e = makeFeedback({ screen: 'status', result: 'down', reasons: ['hard'], memo: '어려워요', at, studentId: 'kim' });
    const row = feedbackEvent(e);
    expect(row).toEqual({ name: 'feedback', screen: 'status', props: { result: 'down', reasons: 'hard', memo: '어려워요' } });
    expect(JSON.stringify(row)).not.toContain('kim');
    expect(feedbackEvent(makeFeedback({ screen: 'home', result: 'up', at, studentId: 'kim' })).props).toEqual({ result: 'up' });
  });
  it('피드백을 두는 화면은 모두 있는 화면이다', () => {
    for (const s of FEEDBACK_SCREENS) expect(SCREEN_IDS).toContain(s);
  });
});

describe('관리자: 화면별 도움 됐어요 비율(날짜별)', () => {
  it('날짜(최근 위) · 화면(응답 많은 순) · 비율', () => {
    const d1 = new Date(2026, 10, 26);
    const list = [
      makeFeedback({ screen: 'home', result: 'up', at, studentId: 'a' }),
      makeFeedback({ screen: 'home', result: 'down', reasons: ['hard'], at, studentId: 'b' }),
      makeFeedback({ screen: 'home', result: 'up', at, studentId: 'c' }),
      makeFeedback({ screen: 'status', result: 'up', at, studentId: 'a' }),
      makeFeedback({ screen: 'home', result: 'down', reasons: ['hard', 'wrong'], at: d1, studentId: 'a' }),
    ];
    const v = buildFeedbackAdmin(list);
    expect(v.total).toBe(5);
    expect(v.days.map((d) => d.day)).toEqual(['2026-11-27', '2026-11-26']);
    expect(v.days[0].rows.map((r) => [r.screen, r.up, r.total, r.percent])).toEqual([
      ['home', 2, 3, 67],
      ['status', 1, 1, 100],
    ]);
    expect(v.days[1].rows[0]).toMatchObject({ screen: 'home', up: 0, total: 1, percent: 0, text: '0% · 0/1' });
    expect(v.reasons.find((r) => r.id === 'hard')?.count).toBe(2);
  });
});

describe('마이그레이션(파일만, 적용하지 않음)', () => {
  const dir = join(__dirname, '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_feedback.sql'))!;
  const sql = readFileSync(join(dir, file), 'utf8');
  it('usage_events 이름에 feedback을 더하고 앞 이름을 그대로 둔다', () => {
    expect(sql).toContain("'feedback'");
    for (const n of ['screen_view', 'search', 'consult_card_create', 'consult_note_create']) expect(sql).toContain(`'${n}'`);
    expect(sql).not.toMatch(/create table/i);
  });
  it('운영자 함수는 모아 센 값만, anon에게 실행 권한을 주지 않는다', () => {
    expect(sql).toContain('admin_feedback_daily');
    expect(sql).toContain('perform public.admin_assert_staff()');
    expect(sql).toMatch(/revoke execute on function public\.admin_feedback_daily\(date, date\) from public, anon/);
  });
});
