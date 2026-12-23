// D-016 P-2 숫자 불일치 고치기: 한 곳에서 만든 값을 모든 화면이 같이 쓰는지(홈 고리 가운데·범례, 교양 학점, 오늘 마감, 예상 졸업).
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { signalText } from '../src/features/consult/viewModel';
import { buildHomeHero, progressRings, ringCenter, soonRows, type InboxRow, type InboxView } from '../src/features/home/viewModel';
import { creditPair, expectedGraduation } from '../src/features/numbers';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { buildStatusViewModel } from '../src/features/status/viewModel';
import { schoolDate } from '../src/lib/calendar';
import { assess } from '../src/lib/engine';
import { recruitStatus } from '../src/lib/extracurricular/recruiting';
import { criticalPath, draftPlan, regularTerms, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, roadmapFor, song } from './fixtures';

// 송바름 대표 로드맵(tests/song-screens.test.ts와 같은 방법): 2026-2 수강 중 7과목 + 그 뒤 초안
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const roadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);
const assessment = assess(song, cur);

describe('학점 표기 하나(creditPair)', () => {
  it('넘게 들었으면 필요 학점에서 멈추고 초과분을 붙인다, 진행률은 100에서 멈춘다', () => {
    expect(creditPair(36, 28)).toEqual({ shown: 28, required: 28, over: 8, percent: 100, text: '28 / 28 · 8학점 더 들음' });
    expect(creditPair(75, 130)).toEqual({ shown: 75, required: 130, over: 0, percent: 58, text: '75 / 130' });
    expect(creditPair(0, 0).percent).toBe(100);
  });

  it('송바름 교양: 홈 고리와 이수 현황판·졸업요건 칸·교양 세부가 같은 글자(32학점 들음 → 28 / 28 · 4학점 더 들음, V-1)', () => {
    expect(assessment.report.liberal).toMatchObject({ earned: 32, required: 28 });
    const ring = progressRings(assessment.report).find((r) => r.key === 'liberal')!;
    const board = buildCreditsBoard(song, roadmap, cur, 'now').summary.find((s) => s.id === 'liberal')!;
    expect(ring.sub).toBe('28 / 28 · 4학점 더 들음');
    expect(board.text).toBe(ring.sub);
    expect(ring.percent).toBe(100);
    // 이수 현황의 교양 세부 줄도 같은 값(예전에는 "교양 32 / 28학점"처럼 따로 셌다)
    expect(buildStatusViewModel(assessment).liberal?.credits).toBe('교양 28 / 28학점 · 4학점 더 들음');
  });
});

describe('홈 고리 가운데 = 범례 총학점', () => {
  it('가운데 숫자는 총학점 고리의 percent 그대로(송바름 80 / 130 → 62)', () => {
    const path = criticalPath(song, roadmap, cur);
    const hero = buildHomeHero({ report: assessment.report, nav: path, navLead: '' });
    const total = hero.rings.find((r) => r.key === 'total')!;
    expect(hero.center).toBe(total.percent);
    expect(hero.center).toBe(62);
    expect(ringCenter([])).toBe(0);
  });
});

describe('예상 졸업 하나(expectedGraduation): 대표 로드맵대로 졸업 내비', () => {
  const path = criticalPath(song, roadmap, cur);
  const regular = regularTerms(song, roadmap);

  it('"○○○○년 ○월 졸업" 한 가지. 정규 마지막 학기(2028년 2월)보다 늦으면 몇 학기 늦는지 덧붙인다', () => {
    const g = expectedGraduation(path, regular);
    expect(regular.graduation.degree).toEqual({ year: 2028, month: 2 });
    expect(g.regular).toBe('2028년 2월');
    expect(g.label).toBe(`예상 졸업 ${g.degree}`);
    expect(g.sentence).toBe(`${g.degree} 졸업`);
    expect(g.lateTerms).toBe(Math.max(0, path.graduation.term - regular.graduation.term));
    expect(g.note).toBe(g.lateTerms > 0 ? ko.numbers.late(g.lateTerms) : null);
  });

  it('홈 맨 위와 이수 현황 요약이 같은 연월을 쓴다', () => {
    const g = expectedGraduation(path, regular);
    const hero = buildHomeHero({ report: assessment.report, nav: path, navLead: '', regular });
    const status = buildStatusViewModel(assessment, cur, g);
    expect(hero.graduation).toBe(g.label);
    expect(hero.graduationNote).toBe(g.note);
    expect(status.when.startsWith(g.sentence)).toBe(true);
    // 학년·학기 표현("5학년 1학기에 졸업해요")은 예상 졸업 자리에 쓰지 않는다
    expect(status.when).not.toMatch(/학년/);
  });

  it('상담 위험 신호도 학년·학기로 졸업 시기를 말하지 않고 늦는 학기 수만', () => {
    expect(signalText(cur, { kind: 'delayed', label: '5학년 2학기', delayedTerms: 2 })).toBe('로드맵대로면 정규보다 2학기 늦게 졸업해요');
    expect(signalText(cur, { kind: 'change-later', toUnit: '융합보안학과', extraTerms: 1, label: '5학년 1학기' })).toBe('융합보안학과로 바꾸면 졸업이 한 학기 늦어져요');
  });

  it('정규 학기 안이면 덧붙이는 말이 없다', () => {
    const g = expectedGraduation({ graduation: regular.graduation }, regular);
    expect(g.lateTerms).toBe(0);
    expect(g.note).toBeNull();
  });
});

describe('오늘 마감: 한국 날짜와 같은 날 마감 묶기', () => {
  it('오늘은 기기 시간대가 아니라 한국 날짜(UTC 2026-11-27 16:00 = 한국 11-28 01:00)', () => {
    expect(schoolDate(Date.UTC(2026, 10, 27, 16, 0))).toBe('2026-11-28');
    expect(schoolDate(Date.UTC(2026, 10, 27, 14, 59))).toBe('2026-11-27');
  });

  it('날짜만 있는 마감일은 그날 끝까지: 한국 날짜로 다음 날이면 마감', () => {
    const period = { from: '2026-11-04', to: '2026-11-27' };
    expect(recruitStatus(period, schoolDate(Date.UTC(2026, 10, 27, 5)))).toEqual({ kind: 'open', daysLeft: 0 });
    expect(recruitStatus(period, schoolDate(Date.UTC(2026, 10, 27, 16)))).toEqual({ kind: 'closed' });
  });

  it('같은 종류가 같은 날 마감이면 홈 "곧 마감"에서 한 줄("… 외 n건"), 다른 날·다른 종류는 따로', () => {
    const row = (id: string, kind: InboxRow['kind'], date: string): InboxRow => ({ id, kind, kindLabel: kind, title: id, when: '오늘 마감', date, to: 'activities', unread: id !== 'a', urgent: true, deadline: true, daysToStart: null, daysLeft: 0 });
    const view: InboxView = { rows: [row('a', 'recruit-deadline', '2026-11-27'), row('b', 'recruit-deadline', '2026-11-27'), row('c', 'recruit-deadline', '2026-11-27'), row('d', 'calendar-deadline', '2026-11-27'), row('e', 'recruit-deadline', '2026-11-30')], unread: 0, lead: '' };
    const rows = soonRows(view);
    expect(rows.map((r) => r.title)).toEqual([ko.hub.soonGroup('a', 2), 'd', 'e']);
    expect(rows[0].ids).toEqual(['a', 'b', 'c']);
    expect(rows[0].unread).toBe(true);
  });
});
