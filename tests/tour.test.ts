// 코치(G-2, 예전 시연 가이드 투어 M-4): 가이드 장에서 만든 단계, 다음·이전·그만하기, 키보드, 밝힌 상자와 말풍선 자리.
import { describe, expect, it } from 'vitest';
import { bubblePlace, coachAs, coachSteps, coachStudent, keyAction, spotlight, TOUR_CHAPTERS, TOUR_LIST, TOUR_OFF, tourAs, tourReducer } from '../src/features/guide/coach/viewModel';
import { CHAPTERS } from '../src/features/guide/scenes';
import { stepMs } from '../src/features/guide/player/state';

const steps = coachSteps(TOUR_LIST);
const n = steps.length;

describe('코치 단계 데이터', () => {
  it('첫 화면 "3분 둘러보기"(AF-4): 투어 장들을 자동 재생 속도로 보면 3분 안이다', () => {
    const ms = TOUR_CHAPTERS.flatMap((id) => CHAPTERS.find((c) => c.id === id)!.steps).reduce((a, s) => a + stepMs(s), 0);
    expect(ms).toBeLessThanOrEqual(180_000);
  });
  // RM-3(2026-12-01): 가운데 장을 "질문 3개로 졸업 계획"에서 "진로 로드맵"(목표 → 지도 → 진단)으로 바꿨다(3분 안을 지키려고 더하지 않고 바꿈, docs/decisions.md 40)
  it('시연 투어(3분)는 가이드 1장 + 4장 + 5장을 이은 것이다: 시작하기 → 진로 로드맵 → 트랙 바꾸면?', () => {
    expect(TOUR_CHAPTERS).toEqual(['start', 'roadmap', 'change']);
    expect(coachStudent()).toBe('song');
    const by = (id: string) => CHAPTERS.find((c) => c.id === id)!;
    expect(n).toBe(by('start').steps.length + by('roadmap').steps.length + by('change').steps.length);
    expect([...new Set(steps.map((s) => s.chapter))]).toEqual(['start', 'roadmap', 'change']);
    expect([...new Set(steps.map((s) => s.screen))]).toEqual(['login', 'home', 'roadmap', 'change']);
    // 체험 학생 고르기만 로그인 전
    expect(steps.filter((s) => s.guest).map((s) => s.id)).toEqual(['start:pick']);
    expect(new Set(steps.map((s) => s.id)).size).toBe(n);
  });
  it('단계마다 말할 한 문장은 장면의 자막 그대로: 문장 하나("~요."로 끝남), 3분 안(단계마다 13초)', () => {
    const captions = TOUR_CHAPTERS.flatMap((id) => CHAPTERS.find((c) => c.id === id)!.steps.map((s) => s.caption));
    expect(steps.map((s) => s.body)).toEqual(captions);
    for (const s of steps) {
      expect(s.body, s.id).toMatch(/요\.$/);
      expect(s.body.split(/[.!?]\s/).length, s.id).toBe(1);
      expect(s.body.length, s.id).toBeLessThanOrEqual(70);
    }
    expect(n * 13).toBeLessThanOrEqual(180);
  });
  it('"직접 해 보기"는 장 하나: 단계 수가 장면과 같고, 밝힐 곳은 coach 대상(없으면 마지막 동작의 대상)', () => {
    for (const c of CHAPTERS) {
      const list = coachSteps(c.id);
      expect(list.length, c.id).toBe(c.steps.length);
      list.forEach((s, i) => expect(s.target, s.id).toBe(c.steps[i].coach?.target ?? c.steps[i].actions.at(-1)!.target));
    }
    expect(coachSteps('start')[0]).toMatchObject({ id: 'start:pick', target: 'pick-song', mode: 'click', guest: true, title: '시작하기' });
    expect(coachSteps('quick').filter((s) => s.mode === 'click').map((s) => s.target)).toEqual(['quick-next', 'quick-next', 'quick-next']);
    expect(coachSteps('없는장')).toEqual([]);
  });
  it('단계를 볼 상태(시연 투어): 로그인 전 단계는 학생에서 나오고, 나머지는 시연 학생으로 들어간다', () => {
    const guest = { signedIn: false, role: 'student', studentId: 'kim' };
    const song = { signedIn: true, role: 'student', studentId: 'song' };
    const kim = { signedIn: true, role: 'student', studentId: 'kim' };
    expect(tourAs({ guest: true }, guest, 'song')).toBe('ok');
    expect(tourAs({ guest: true }, song, 'song')).toBe('sign-out');
    expect(tourAs({ guest: true }, { signedIn: true, role: 'admin', studentId: 'kim' }, 'song')).toBe('ok');
    expect(tourAs({}, guest, 'song')).toBe('sign-in');
    expect(tourAs({}, kim, 'song')).toBe('sign-in');
    expect(tourAs({}, song, 'song')).toBe('ok');
  });
  it('단계를 볼 상태(직접 해 보기): 지금 학생 그대로. 들어와 있으면 체험 학생 고르기는 건너뛰고, 아니면 체험 학생으로 들어간다', () => {
    const inn = { signedIn: true, role: 'student' };
    const out = { signedIn: false, role: 'student' };
    expect(coachAs({ guest: true, screen: 'login' }, inn)).toBe('skip');
    expect(coachAs({ guest: true, screen: 'input' }, inn)).toBe('ok');
    expect(coachAs({ guest: false, screen: 'change' }, inn)).toBe('ok');
    expect(coachAs({ guest: true, screen: 'login' }, out)).toBe('ok');
    expect(coachAs({ guest: false, screen: 'home' }, out)).toBe('sign-in');
  });
});

describe('투어 단계 이동', () => {
  it('시작 → 다음 → 이전, 처음에서 이전은 멈춘다', () => {
    let s = tourReducer(TOUR_OFF, { type: 'start' }, n);
    expect(s).toEqual({ active: true, index: 0, list: 'tour' });
    s = tourReducer(s, { type: 'prev' }, n);
    expect(s.index).toBe(0);
    s = tourReducer(s, { type: 'next' }, n);
    expect(s.index).toBe(1);
    s = tourReducer(s, { type: 'prev' }, n);
    expect(s.index).toBe(0);
  });
  it('마지막에서 다음이면 끝, 건너뛰기도 끝', () => {
    expect(tourReducer({ active: true, index: n - 1, list: 'tour' }, { type: 'next' }, n)).toEqual(TOUR_OFF);
    expect(tourReducer({ active: true, index: 2, list: 'tour' }, { type: 'skip' }, n)).toEqual(TOUR_OFF);
    expect(tourReducer(TOUR_OFF, { type: 'go', index: 99 }, n)).toEqual({ active: true, index: n - 1, list: 'tour' });
    // 장 하나를 따라 하는 목록으로 시작하면 그 목록을 들고 간다
    expect(tourReducer(TOUR_OFF, { type: 'start', list: 'change' }, 4)).toEqual({ active: true, index: 0, list: 'change' });
    expect(tourReducer({ active: true, index: 1, list: 'change' }, { type: 'next' }, 4)).toEqual({ active: true, index: 2, list: 'change' });
  });
  it('키보드: 오른쪽 다음, 왼쪽 이전, Esc 끝', () => {
    expect(keyAction('ArrowRight')).toEqual({ type: 'next' });
    expect(keyAction('ArrowLeft')).toEqual({ type: 'prev' });
    expect(keyAction('Escape')).toEqual({ type: 'skip' });
    expect(keyAction('a')).toBeNull();
  });
});

describe('밝힌 상자와 말풍선', () => {
  const vp = { width: 375, height: 812 };
  it('상자는 여백을 두고 화면 안으로 자른다', () => {
    expect(spotlight({ top: 2, left: 0, width: 400, height: 100 }, vp)).toEqual({ top: 4, left: 4, width: 367, height: 106 });
  });
  it('아래에 자리가 있으면 아래, 없으면 위, 둘 다 없으면 화면 아래', () => {
    expect(bubblePlace({ top: 100, left: 20, width: 300, height: 100 }, vp, { width: 380, height: 200 })).toMatchObject({ side: 'below', top: 212, left: 16 });
    expect(bubblePlace({ top: 500, left: 20, width: 300, height: 250 }, vp, { width: 380, height: 200 })).toMatchObject({ side: 'above', top: 288 });
    expect(bubblePlace({ top: 50, left: 20, width: 300, height: 700 }, vp, { width: 380, height: 200 })).toMatchObject({ side: 'bottom', top: 596 });
  });
});
