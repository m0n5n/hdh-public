// 알림함(M-2): 모으기(종류별 기준·순서·최대 수)와 읽음·안 읽음·모두 읽음, 졸업 내비 경고를 처음 본 날.
import { describe, expect, it } from 'vitest';
import { collectInbox, INBOX_PER_KIND, markAllRead, markRead, markUnread, pruneRead, trackFirstSeen, unreadCount, type InboxInput } from '../src/lib/inbox';

const TODAY = '2026-11-27';
const empty: InboxInput = { today: TODAY, calendar: [], certs: [], recruits: [], consult: [], notices: [], navWarnings: [], phase: null };

describe('알림 모으기', () => {
  it('곧 마감: 학사일정은 시작 30일 안(결정 84), 자격증 접수는 7일 안. 지난 것과 더 먼 것은 뺀다', () => {
    const items = collectInbox({
      ...empty,
      calendar: [
        { id: 'past', start: '2026-11-02', end: '2026-11-20' },
        { id: 'ongoing', start: '2026-11-25', end: '2026-11-30' },
        { id: 'd7', start: '2026-12-04', end: '2026-12-09' },
        { id: 'd30', start: '2026-12-27', end: '2026-12-28' },
        { id: 'd31', start: '2026-12-28', end: '2026-12-29' },
      ],
      certs: [{ id: 'c8', start: '2026-12-05', end: '2026-12-07' }],
    });
    expect(items.map((i) => i.id)).toEqual(['calendar-deadline|ongoing', 'calendar-deadline|d7', 'calendar-deadline|d30']);
    expect(items[0]).toMatchObject({ daysLeft: 3, daysToStart: null, date: '2026-11-30' });
    expect(items[1]).toMatchObject({ daysLeft: 12, daysToStart: 7 });
  });

  it('학사일정·자격증·비교과 마감·상담 할 일을 마감이 가까운 순으로 앞에, 그 밖의 알림은 최근 순으로 뒤에', () => {
    const items = collectInbox({
      ...empty,
      calendar: [{ id: 'cal', start: '2026-11-30', end: '2026-12-09' }],
      certs: [{ id: 'cert', start: '2026-11-20', end: '2026-11-28' }],
      recruits: [{ id: 'rec', start: '2026-11-24', end: '2026-11-27' }],
      consult: [{ id: 'c1', due: '2026-12-01' }],
      notices: [{ id: 'n1', postedAt: '2026-11-25' }],
      navWarnings: [{ id: 'R1:one-year', firstSeen: '2026-11-26' }],
      phase: { id: '2026-2|in-term', start: '2026-09-05' },
    });
    expect(items.map((i) => i.id)).toEqual([
      'recruit-deadline|rec',
      'cert-deadline|cert',
      'consult-due|c1',
      'calendar-deadline|cal',
      'nav-warning|R1:one-year',
      'notice-new|n1',
      'recruit-open|rec',
      'cycle-phase|2026-2|in-term',
    ]);
    expect(items[0].daysLeft).toBe(0);
  });

  it('새 공지·모집 시작은 7일 안의 것만, 종류마다 최대 5개', () => {
    const notices = Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, postedAt: `2026-11-${String(20 + i).padStart(2, '0')}` }));
    const items = collectInbox({ ...empty, notices: [...notices, { id: 'old', postedAt: '2026-11-19' }, { id: 'future', postedAt: '2026-11-28' }] });
    expect(items).toHaveLength(INBOX_PER_KIND);
    expect(items[0].id).toBe('notice-new|n7');
    expect(items.some((i) => i.ref === 'old' || i.ref === 'future')).toBe(false);
  });

  it('상담 할 일은 지난 것도 남긴다(지남), 8일 넘게 남은 것은 아직 모으지 않는다', () => {
    const items = collectInbox({ ...empty, consult: [{ id: 'late', due: '2026-11-25' }, { id: 'far', due: '2026-12-10' }] });
    expect(items.map((i) => [i.ref, i.daysLeft])).toEqual([['late', -2]]);
  });

  it('같은 입력이면 같은 결과', () => {
    const input: InboxInput = { ...empty, calendar: [{ id: 'a', start: '2026-11-25', end: '2026-11-30' }], notices: [{ id: 'n', postedAt: '2026-11-26' }] };
    expect(collectInbox(input)).toEqual(collectInbox(input));
  });
});

describe('읽음', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('안 읽은 수 = 목록 가운데 읽음 기록이 없는 것', () => {
    expect(unreadCount(items, [])).toBe(3);
    expect(unreadCount(items, ['a', 'gone'])).toBe(2);
  });
  it('하나 읽음·다시 안 읽음', () => {
    const r = markRead(markRead([], 'a'), 'a');
    expect(r).toEqual(['a']);
    expect(markUnread(r, 'a')).toEqual([]);
  });
  it('모두 읽음: 목록 전부 읽음, 목록에 없는 기록은 지운다', () => {
    const r = markAllRead(items, ['gone', 'b']);
    expect(r.sort()).toEqual(['a', 'b', 'c']);
    expect(unreadCount(items, r)).toBe(0);
    expect(pruneRead([{ id: 'a' }], r)).toEqual(['a']);
  });
});

describe('졸업 내비 경고를 처음 본 날', () => {
  it('새 경고는 오늘, 본 경고는 그날 그대로, 사라진 경고는 지운다. 바뀐 것이 없으면 같은 객체', () => {
    const first = trackFirstSeen({}, ['x:one-year'], '2026-11-20');
    expect(first).toEqual({ 'x:one-year': '2026-11-20' });
    const next = trackFirstSeen(first, ['x:one-year', 'y:late'], '2026-11-27');
    expect(next).toEqual({ 'x:one-year': '2026-11-20', 'y:late': '2026-11-27' });
    expect(trackFirstSeen(next, ['y:late'], '2026-11-28')).toEqual({ 'y:late': '2026-11-27' });
    expect(trackFirstSeen(next, ['x:one-year', 'y:late'], '2026-12-01')).toBe(next);
  });
});
