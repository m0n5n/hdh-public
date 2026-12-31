// D-081 하나로 이어지는 길: 시작 질문과 트랙 찾기, 로드맵의 완성과 홈의 할 일, 들은 학점과 계획한 학점이 서로 어긋나지 않는지.
import { afterEach, describe, expect, it } from 'vitest';
import { blankRoadmap, cur, directory, slotCounts, todosFor } from '../src/features/demo/data';
import { awayDraft, bringPair, foundJob, keepDraft, leaveForTracks, readDraft, takeReturn, type Basic } from '../src/features/entry/draft';
import { freshCareerPlan } from '../src/features/explore/freshPlan';
import { freshPairStudent } from '../src/features/explore/pairs';
import { nextOf, threadSteps } from '../src/features/hub/thread';
import { HOW_TO_STEPS } from '../src/features/howto/steps';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { demoStudents } from '../src/lib/school';
import { basisAssessment } from '../src/features/status/basis';
import { creditSplit } from '../src/features/home/viewModel';
import { buildNext } from '../src/features/roadmap/board';
import { buildFinish, buildPuzzle, pickSlots } from '../src/features/roadmap/puzzle';
import { buildReviewView, reviewOf } from '../src/features/roadmap/review';
import { buildTray, hasMissing } from '../src/features/roadmap/tray';
import { bookGoalId } from '../src/lib/career';
import { addRest } from '../src/lib/change';
import { assess } from '../src/lib/engine';
import { autoPlanActivities, checkRoadmap, openSlots } from '../src/lib/roadmap';

const asked: Basic = { freshman: false, year: 2023, school: '컴퓨터공학부', major: { program: 'convergence-1', slots: { primary: 'track-bigdata', secondary: '', minor: '' } }, secondSeen: false, job: null };

describe('시작 질문 → 트랙 찾기 → 시작 질문', () => {
  afterEach(() => keepDraft(null));
  it('고른 조합과 진로만 얹고, 재학생 · 입학연도 · 소속은 그대로다', () => {
    keepDraft(asked);
    expect(awayDraft()).toBeNull();
    leaveForTracks();
    expect(awayDraft()).toBe(asked);
    bringPair(cur, 'track-bigdata', 'track-biz-econ', '데이터 엔지니어');
    expect(readDraft()).toMatchObject({ freshman: false, year: 2023, school: '컴퓨터공학부', secondSeen: true, job: bookGoalId('데이터 엔지니어'), major: { program: 'convergence-1', slots: { primary: 'track-bigdata', secondary: 'track-biz-econ' } } });
    expect(takeReturn()).toBe(true);
    // 한 번 돌아오면 다음 방문의 트랙 찾기는 처음 온 사람과 같다
    expect(awayDraft()).toBeNull();
  });
  it('학과 하나만 고르면 심화전공이고, 진로를 누르지 않으면 답을 지어내지 않는다', () => {
    keepDraft(asked);
    leaveForTracks();
    bringPair(cur, 'dept-convergence-security', null, null);
    expect(readDraft()).toMatchObject({ job: null, major: { program: 'deep', slots: { primary: 'dept-convergence-security', secondary: '' } } });
  });
  it('추천 조합의 분야 이름도 고른 진로로 남고(다시 묻지 않는다), 다른 답으로 바꾸면 그 답을 쓴다', () => {
    const b: Basic = { ...asked, job: bookGoalId('빅데이터, 인공지능'), jobText: '빅데이터, 인공지능' };
    expect(foundJob(b)).toEqual({ id: bookGoalId('빅데이터, 인공지능'), name: '빅데이터, 인공지능' });
    expect(foundJob({ ...b, job: '' })).toBeNull();
    expect(foundJob(asked)).toBeNull();
  });
  it('답하던 것이 없으면 돌아갈 곳도 없다', () => {
    leaveForTracks();
    expect(awayDraft()).toBeNull();
  });
});

describe('완성과 할 일', () => {
  const finished = async (a: string, b: string) => {
    const s = freshPairStudent(a, b, 2026, (id) => directory.byUnit.get(id));
    let r = blankRoadmap(s, (await freshCareerPlan(s, null, []))!);
    for (let i = 0; i < 12; i++) {
      const check = checkRoadmap(s, r, cur);
      const tray = hasMissing(r, check) ? buildTray({ student: s, roadmap: r, cur, goalCodes: new Set() }) : null;
      const next = buildPuzzle({ student: s, roadmap: r, cur, check, tray }).next;
      if (next === null) break;
      const items = tray?.terms.find((x) => x.term === next)?.items.map((x) => x.rest) ?? [];
      r = pickSlots({ student: s, roadmap: items.length > 0 ? addRest(r, items) : r, cur }, next);
    }
    r = autoPlanActivities(r, s, cur, 'fill');
    const check = checkRoadmap(s, r, cur);
    const review = reviewOf({ student: s, roadmap: r, cur, check });
    const next = buildNext({ roadmap: r, cur, check, review, view: buildReviewView(review, cur), notices: [], current: 1 });
    const finish = buildFinish({ puzzle: buildPuzzle({ student: s, roadmap: r, cur, check, tray: null }), check, review, next });
    return { s, r, check, finish, todos: todosFor('me', s, assess(s, cur), '2026-11-27', r) };
  };

  it('빅데이터트랙이 제2트랙이면 고를 전공기초가 모자란 칸 하나: 로드맵과 홈이 모두 "학과에 확인"이라고 한다', async () => {
    const { s, r, finish, todos } = await finished('track-engineering-4889', 'track-bigdata');
    expect(openSlots(1, r)).toHaveLength(1);
    expect(slotCounts(s, r)).toEqual({ pick: 0, confirm: 1 });
    expect(finish).toMatchObject({ complete: true, confirm: 1 });
    expect(finish.note).toContain('학과에 확인할 칸 1개(3학점)');
    expect(todos.some((t) => t.id === 'slots')).toBe(false);
    expect(todos.at(-1)).toMatchObject({ id: 'confirm-slots', title: '학과에 확인할 칸 1개가 있어요', to: 'consult-card' });
  });
  it('모든 칸을 고르면 확인할 칸도, 칸을 고르라는 할 일도 없다', async () => {
    const { finish, todos } = await finished('track-biz-econ', 'track-econ-fin');
    expect(finish).toMatchObject({ complete: true, confirm: 0 });
    expect(todos.some((t) => t.id === 'slots' || t.id === 'confirm-slots')).toBe(false);
  });
});

describe('들은 학점과 계획한 학점', () => {
  it('로드맵에 다 넣은 신입생: 들은 0, 계획 130, 남은 학점은 다 넣었다', () => {
    expect(creditSplit({ earned: 0, required: 130, left: 130 }, 130)).toMatchObject({ left: 130, earned: 0, planned: 130, text: '들은 학점 0 · 계획한 학점 130', note: '남은 학점은 로드맵에 다 넣었어요' });
  });
  it('일부만 넣었으면 더 넣을 학점을 말하고, 넘게 계획해도 남은 학점까지만 센다', () => {
    expect(creditSplit({ earned: 75, required: 130, left: 55 }, 100)).toMatchObject({ left: 55, planned: 25, note: '로드맵에 30학점 더 넣으면 돼요' });
    // 학점은 다 계획했어도 과목을 안 고른 빈칸이 있으면 "다 넣었어요"라고 하지 않는다
    expect(creditSplit({ earned: 103, required: 130, left: 27 }, 130, 3).note).toBe('로드맵 빈칸 3개에 과목만 고르면 돼요');
    expect(creditSplit({ earned: 75, required: 130, left: 55 }, 140)).toMatchObject({ planned: 55, note: '남은 학점은 로드맵에 다 넣었어요' });
  });
  it('두 트랙을 다 채우느라 130학점을 넘겨 들어야 하면 졸업요건의 남은 학점을 말한다(#song: 101학점 듣고 51학점 남음)', () => {
    const { song } = demoStudents();
    // 화면과 같은 기준(이번 학기 수강 중 과목 포함)
    const { report } = basisAssessment(song, buildInitialRoadmap('song', song), cur).assessment;
    // 손으로 센 값: 제1트랙 39 − 21 = 18, 제2트랙 39 − 6 = 33 → 51. 총학점의 빈 만큼(130 − 101 = 29)이 아니다
    expect([report.total.earned, report.remaining.credits]).toEqual([101, 51]);
    expect(creditSplit({ ...report.total, left: report.remaining.credits }, 152)).toMatchObject({ left: 51, earned: 101, planned: 51, text: '들은 학점 101 · 계획한 학점 51', note: '남은 학점은 로드맵에 다 넣었어요' });
  });
  it('다 들었거나 계획을 모르면 덧붙이지 않는다', () => {
    expect(creditSplit({ earned: 133, required: 130, left: 0 }, 133)).toMatchObject({ left: 0, planned: 0, note: null });
    expect(creditSplit({ earned: 10, required: 130, left: 120 }, null).note).toBeNull();
  });
});

describe('네 단계와 화면 끝의 다음', () => {
  const states = (x: Parameters<typeof threadSteps>[0]) => threadSteps(x).map((s) => s.state);
  it('사용법과 같은 네 단계이고, 지금 단계는 늘 하나다', () => {
    expect(threadSteps({ goal: true, complete: false })).toHaveLength(HOW_TO_STEPS.length);
    expect(states({ goal: true, complete: false })).toEqual(['done', 'done', 'now', 'todo']);
    expect(states({ goal: false, complete: false })).toEqual(['done', 'todo', 'now', 'todo']);
    expect(states({ goal: true, complete: true })).toEqual(['done', 'done', 'done', 'now']);
  });
  it('완성 전에는 어디서든 로드맵으로, 완성한 뒤에는 시간표 → 비교과 → 상담 → 홈으로 이어진다', () => {
    for (const x of ['timetable', 'activities', 'consult', 'consult-card', 'requirements'] as const) expect(nextOf(x, false)).toBe('roadmap');
    const path = ['timetable' as Parameters<typeof nextOf>[0]];
    for (let to = nextOf(path[0], true); to; to = nextOf(to, true)) path.push(to);
    expect(path).toEqual(['timetable', 'activities', 'consult-card', 'home']);
    expect(nextOf('home', true)).toBeNull();
    expect(nextOf('roadmap', false)).toBeNull();
  });
});
