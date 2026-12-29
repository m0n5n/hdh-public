// 홈 "오늘 할 일" 허브(M-2): 맨 위 숫자 = 졸업 내비 결과·엔진 결과, 상태 문장, 가장 급한 할 일 3개, 묶음 카드,
// 내비게이션 다섯 묶음(모든 화면이 한 묶음에), 가상 학생 6명으로 홈 값이 오류 없이 만들어지는지.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { DESTINATIONS, isRetired, SCREEN_IDS } from '../src/features/demo/screens';
import { badgeText, buildCycleView, buildGroupCards, buildHomeHero, buildInboxView, groupNumbers, navWarnings, oneYearTodos, pickTopTodos, soonRows, statusLine, type InboxSources } from '../src/features/home/viewModel';
import { GROUP_IDS, HUB_SCREEN, SCREEN_GROUP, groupFeatures, isHub, trailOf } from '../src/features/hub/groups';
import { buildNavViewModel, degreeText } from '../src/features/navigate/viewModel';
import { checklistFor, cycleNow, loadCalendar, loadChecklist } from '../src/lib/calendar';
import { assess } from '../src/lib/engine';
import { criticalPath, draftPlan, regularTerms, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { choi, cur, han, kim, lee, park, roadmapFor, song } from './fixtures';
import { sameData } from './baseline';

const cal = loadCalendar();
const TODAY = '2026-11-27';
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
/** 체험 모드 대표 로드맵과 같은 방법(song-screens.test.ts): 2026-2 수강 중 7과목 + 그 뒤 초안 */
const songRoadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);

function heroOf(s: typeof song, roadmap: Roadmap) {
  const assessment = assess(s, cur);
  const nav = criticalPath(s, roadmap, cur);
  const navVm = buildNavViewModel(nav, s, roadmap, cur);
  return { assessment, nav, navVm, hero: buildHomeHero({ report: assessment.report, nav, navLead: navVm.band.lead }) };
}

describe('홈 맨 위(hero) 숫자', () => {
  it('송바름: 예상 졸업은 졸업 내비 결과 그대로(2029년 2월), 고리는 엔진 학점', () => {
    const { hero, nav, assessment } = heroOf(song, songRoadmap);
    expect(hero.graduation).toBe(`예상 졸업 ${degreeText(nav.graduation)}`);
    expect(hero.graduation).toBe('예상 졸업 2029년 2월');
    const r = assessment.report;
    expect(hero.rings.map((x) => [x.key, x.earned, x.required])).toEqual([
      ['total', 80, 130],
      ['major', r.slots.reduce((a, s) => a + Math.min(s.earned, s.required), 0), r.slots.reduce((a, s) => a + s.required, 0)],
      ['liberal', 28, 28],
    ]);
    expect(hero.rings[0].percent).toBe(62);
    // 홈 고리 하나(D-016 P-3): 총학점 고리. 전공·교양 값은 고리 단추 이름(→ 이수 현황)에 남는다
    expect(hero.total).toEqual(hero.rings[0]);
    expect(hero.ringLabel).toBe(ko.hub.ringSummary(hero.rings.map((x) => `${x.label} ${x.sub}`)));
    expect(hero.ringLabel).toContain('총학점 80 / 130');
  });

  it('송바름 상태 문장: 교양은 다 채웠고 졸업이 정규보다 늦어 졸업 내비 문장을 경고로', () => {
    const { hero, navVm } = heroOf(song, songRoadmap);
    expect(hero.line).toEqual({ text: navVm.band.lead, tone: 'warn' });
    expect(hero.line.text).toBe('지금 로드맵이면 2029년 2월에 졸업해요');
  });

  it('졸업이 밀리면 졸업 내비 문장을 경고로 보인다', () => {
    const { assessment, navVm } = heroOf(song, songRoadmap);
    expect(statusLine(assessment.report, { delayTerms: 1 }, navVm.band.lead)).toEqual({ text: navVm.band.lead, tone: 'warn' });
  });
});

describe('지금 할 일: 가장 급한 3개', () => {
  const todo = (id: string, due?: string) => ({ id, title: id, reason: '', to: 'status' as const, due });
  it('마감 7일 안 → 놓치면 1년 밀리는 과목 → 나머지 상담 → 나머지 할 일', () => {
    const top = pickTopTodos({
      consult: [
        { id: 'c-later', title: '', reason: '', to: 'consult', urgent: false },
        { id: 'c-soon', title: '', reason: '', to: 'consult', urgent: true },
      ],
      oneYear: [{ id: 'one', title: '', reason: '', to: 'navigate', urgent: true }],
      todos: [todo('t1'), todo('t-due', '2026-12-01')],
      today: TODAY,
    });
    expect(top.map((t) => t.id)).toEqual(['c-soon', 't-due', 'one']);
  });

  it('놓치면 1년 밀리는 과목 할 일은 졸업 내비 경로의 oneYear 과목 가운데 아직 계획하지 않았거나 늦은 것', () => {
    const nav = criticalPath(song, songRoadmap, cur);
    const list = oneYearTodos(nav, (id) => id);
    expect(list.every((t) => t.to === 'navigate' && t.urgent)).toBe(true);
    expect(list.length).toBe(nav.nodes.filter((n) => n.oneYear && (n.planned === null || n.late)).length);
  });

  it('계획 묶음의 "남은 학기"는 정규 8학기 기준: 송바름은 2026-2 수강 중이라 2027-1·2027-2 두 학기(로드맵이 2028-2까지 가도 2)', () => {
    const numbers = groupNumbers({ regular: regularTerms(song, songRoadmap), report: assess(song, cur).report, consultTodos: 0 });
    expect(numbers.termsLeft).toBe(2);
    const plan = buildGroupCards(numbers).find((c) => c.id === 'plan')!;
    expect(plan.key).toBe('남은 학기 2');
    // 계획 허브 머리 큰 숫자(D-016 P-3)도 같은 값
    expect(plan.head).toEqual({ label: '남은 학기', value: '2' });
  });
});

describe('알림함 화면 값과 곧 마감', () => {
  const src: InboxSources = {
    today: TODAY,
    calendar: [{ id: 'cal', title: '트랙변경 신청', start: '2026-11-30', end: '2026-12-02', to: 'change' }],
    certs: [],
    recruits: [{ id: '1', title: '모집 A', start: '2026-11-24', end: '2026-11-27' }],
    consult: [{ id: 'k', title: '상담 할 일', due: '2026-11-29', to: 'consult' }],
    notices: [{ id: 'n', title: '새 공지', postedAt: '2026-11-26' }],
    navWarnings: [],
    phase: { id: '2026-2|in-term', title: '2026-2학기 · 학기 중 시기가 시작됐어요', start: '2026-09-05' },
  };
  it('줄마다 종류·문장·연결 화면, 읽음 상태', () => {
    const v = buildInboxView(src, ['notice-new|n']);
    expect(v.rows.map((r) => [r.kind, r.to, r.when])).toEqual([
      ['recruit-deadline', 'activities', '오늘 마감'],
      ['consult-due', 'consult', '마감까지 2일'],
      ['calendar-deadline', 'change', '시작까지 3일'],
      ['notice-new', 'notices', '11월 26일 올라옴'],
      ['recruit-open', 'activities', '11월 24일 모집 시작'],
      ['cycle-phase', 'todo', '9월 5일부터'],
    ]);
    expect(v.unread).toBe(5);
    expect(v.lead).toBe('안 읽은 알림이 5개 있어요');
  });
  it('홈 곧 마감은 상담 할 일을 빼고 가까운 순 3개', () => {
    expect(soonRows(buildInboxView(src, [])).map((r) => r.kind)).toEqual(['recruit-deadline', 'calendar-deadline']);
  });
});

describe('학기 사이클 화면 값', () => {
  it('2026-11-27: "2026-2학기 · 학기 중", 12월 6일까지 9일, 체크 진행', () => {
    const now = cycleNow(cal, TODAY);
    if (!now.known) throw new Error('known');
    const v = buildCycleView(now, checklistFor(loadChecklist(), cal, now, ['recruiting'], TODAY));
    expect(v.title).toBe('2026-2학기 · 학기 중');
    expect(v.until).toBe('12월 6일까지 · 9일 남음');
    // AC-1: 11월 27일에는 수강 포기(9.9~9.10)와 트랙선택(11.2~11.20)이 이미 지나 진행 수에서 빠진다(4개 중 2개가 지남)
    expect(v.rows.filter((r) => r.past).map((r) => r.id)).toEqual(['drop-deadline', 'change-apply']);
    expect(v.progress).toMatchObject({ done: 1, total: 2, text: '체크 1 / 2' });
    expect(v.phaseId).toBe('2026-2|in-term');
    expect(v.rows.find((r) => r.id === 'drop-deadline')?.date).toBe('수강신청 포기 9.9~9.10');
  });
  it.runIf(sameData)('학사일정 밖이면 모른다고 한다', () => {
    expect(buildCycleView(cycleNow(cal, '2027-04-01'), [])).toMatchObject({ known: false, title: ko.cycle.unknown, rows: [] });
  });
});

describe('내비게이션 다섯 묶음', () => {
  it('운영자·교수·공유 카드 보기를 뺀 모든 화면이 한 묶음에 있다', () => {
    for (const s of SCREEN_IDS) {
      if (['admin', 'advisor', 'consult-view'].includes(s)) expect(SCREEN_GROUP[s]).toBeNull();
      else expect(GROUP_IDS, s).toContain(SCREEN_GROUP[s]);
    }
  });
  it('묶음 허브는 그 묶음에 있고, 기능 카드의 화면도 그 묶음 또는 다른 묶음의 실제 화면이다', () => {
    for (const g of GROUP_IDS) expect(SCREEN_GROUP[HUB_SCREEN[g]]).toBe(g);
    for (const list of Object.values(groupFeatures(false))) for (const f of list) if (f.screen) expect(DESTINATIONS).toContain(f.screen);
  });
  it('경로 표시: 트랙 바꾸면? = 계획 › 진로 로드맵, 이수 현황 = 확인, 허브·홈은 없음', () => {
    const tools = ['explore', 'design', 'change', 'overseas', 'navigate', 'compare'] as const;
    expect(trailOf('change', tools)).toEqual(['plan', 'roadmap']);
    expect(trailOf('navigate', tools)).toEqual(['check']);
    expect(trailOf('status', tools)).toEqual(['check']);
    expect(trailOf('plan', tools)).toEqual([]);
    expect(trailOf('home', tools)).toEqual([]);
  });
});

describe('가상 학생 6명: 홈 값이 오류 없이 만들어진다', () => {
  const students = { kim, park, lee, han, choi, song };
  for (const [id, s] of Object.entries(students)) {
    it(id, () => {
      const roadmap = id === 'song' ? songRoadmap : roadmapFor(s, draftPlan(s, cur).terms);
      const { hero, nav, assessment } = heroOf(s, roadmap);
      expect(hero.graduation).toBe(`예상 졸업 ${degreeText(nav.graduation)}`);
      expect(hero.rings).toHaveLength(3);
      for (const r of hero.rings) expect(r.percent).toBeGreaterThanOrEqual(0);
      expect(hero.line.text.length).toBeGreaterThan(0);
      const numbers = groupNumbers({ regular: regularTerms(s, roadmapFor(s)), report: assessment.report, consultTodos: 0 });
      expect(numbers.creditsLeft).toBe(assessment.report.remaining.credits);
      const cards = buildGroupCards(numbers);
      expect(cards.map((c) => c.id)).toEqual(['plan', 'check', 'act', 'help']);
      expect(cards.every((c) => c.key.length > 0 && c.head.value.length > 0)).toBe(true);
      expect(Object.values(groupFeatures(false)).every((list) => list.length > 0)).toBe(true);
      expect(() => navWarnings(nav, (x) => x)).not.toThrow();
      expect(() => oneYearTodos(nav, (x) => x)).not.toThrow();
    });
  }
});

describe('홈·허브 다시 배치(D-016 P-3)', () => {
  const src: InboxSources = {
    today: TODAY,
    calendar: [{ id: 'cal', title: '트랙변경 신청', start: '2026-11-30', end: '2026-12-02', to: 'change' }],
    certs: [],
    recruits: [{ id: '1', title: '모집 A', start: '2026-11-24', end: '2026-11-30' }],
    consult: [],
    notices: [],
    navWarnings: [],
    phase: null,
  };

  it('곧 마감은 "이름 · 마감까지 ○일": 마지막 날은 오늘 마감', () => {
    const rows = soonRows(buildInboxView(src, []));
    expect(rows.map((r) => [r.title, r.dday])).toEqual([
      ['모집 A', '마감까지 3일'],
      // AL-1: 아직 열리지 않은 신청(11.30 시작)은 끝날이 아니라 시작까지 남은 날
      ['트랙변경 신청', '시작까지 3일'],
    ]);
    expect(ko.hub.dday(null, 0)).toBe('오늘 마감');
  });

  it('같은 할 일은 홈에 한 번만: "지금 할 일"에 있는 마감(같은 화면·같은 마감일)은 곧 마감에서 뺀다', () => {
    const todo = { to: 'change' as const, due: '2026-12-02' };
    expect(soonRows(buildInboxView(src, []), 3, [todo]).map((r) => r.title)).toEqual(['모집 A']);
    // 마감일이 없거나 다른 화면이면 그대로
    expect(soonRows(buildInboxView(src, []), 3, [{ to: 'change' }, { to: 'activities', due: '2026-12-02' }])).toHaveLength(2);
  });

  it('지금 할 일은 학사일정 할 일의 마감일을 그대로 넘긴다(곧 마감과 겹침 확인용)', () => {
    const top = pickTopTodos({ consult: [], oneYear: [], todos: [{ id: 't', title: 't', reason: '', to: 'change', due: '2026-12-02' }, { id: 'u', title: 'u', reason: '', to: 'status' }], today: TODAY });
    expect(top.map((t) => t.due)).toEqual(['2026-12-02', undefined]);
  });

  it('송바름 홈: 지금 할 일과 곧 마감에 같은 일이 없다', () => {
    const top = pickTopTodos({ consult: [], oneYear: [], todos: [{ id: 'planned', title: '트랙변경 신청', reason: '', to: 'change', due: '2026-12-02' }], today: TODAY });
    const soon = soonRows(buildInboxView(src, []), 3, top);
    expect(soon.some((r) => top.some((t) => t.to === r.to && t.due === r.date))).toBe(false);
  });

  it('알림 수 배지는 99까지 숫자, 그 위는 "99+"', () => {
    expect([0, 5, 99, 100, 1234].map(badgeText)).toEqual(['0', '5', '99', '99+', '99+']);
  });

  it('허브 머리 숫자: 라벨 + 숫자 + 단위(0이어도 숫자), 숫자는 key와 같은 값', () => {
    const cards = buildGroupCards({ termsLeft: 0, creditsLeft: 55, pointsLeft: 0, consultTodos: 2 });
    expect(cards.map((c) => c.head)).toEqual([
      { label: '남은 학기', value: '0' },
      { label: '남은 학점', value: '55', unit: '학점' },
      { label: '남은 비교과', value: '0', unit: '점' },
      { label: '상담 할 일', value: '2', unit: '개' },
    ]);
  });

  it('모든 화면이 2번 누름 안: 머리 메뉴(1) → 펼침 메뉴·묶음 첫 화면 목록(2, D-017). 빠진 화면은 홈·종에서 1번이거나 다른 역할·시작 흐름', () => {
    const listed = new Set([...Object.values(groupFeatures(false)), ...Object.values(groupFeatures(true))].flat().flatMap((f) => (f.screen ? [f.screen] : [])));
    // 허브 목록에 없어도 되는 화면과 이유
    const elsewhere: Record<string, string> = {
      inbox: '상단 종·홈 "알림함 ›"(1번)',
      input: '첫 방문 "내 성적표로 시작하기"·설정 "다시 입력"',
      login: '첫 방문 "체험 학생으로 둘러보기"',
      admin: '운영자 역할',
      advisor: '교수 역할',
      'consult-view': '공유 카드 보기(QR)',
      'how-to-use': '머리 "?" · 바닥 · 전체 메뉴(AK-1)',
      lab: '전체 메뉴 › 더 보기(AK-1)',
      'roadmap-compare': '로드맵 탭(AK-1)',
      whatif: '졸업요건 탭(AK-1)',
    };
    for (const s of SCREEN_IDS) {
      // AN-4: 내린 화면은 목록에 없고 주소가 옮겨 간다(tests/retired.test.ts)
      if (isHub(s) || isRetired(s)) continue;
      expect(listed.has(s) || s in elsewhere, s).toBe(true);
    }
  });

  it('허브 목록의 기능은 묶음마다 겹치지 않는다(같은 기능 반복 금지)', () => {
    for (const list of Object.values(groupFeatures(false))) expect(new Set(list.map((f) => f.key)).size).toBe(list.length);
  });
});

describe('처음이에요 안내를 띄울지(D-037)', () => {
  it('목표 · 이수 내역 · 앞으로 들을 과목이 모두 있으면 세 단계를 마친 것으로 본다', async () => {
    const { firstStepsDone } = await import('../src/features/home/viewModel');
    const student = { completedTerms: 5, records: [{}] } as unknown as Parameters<typeof firstStepsDone>[0];
    const terms = [{ term: 7, items: [{ kind: 'course', code: 'V000001', status: 'planned' }] }] as unknown as Parameters<typeof firstStepsDone>[1]['terms'];
    expect(firstStepsDone(student, { goalJobId: 'fin-data', terms })).toBe(true);
    expect(firstStepsDone(student, { terms })).toBe(false);
    expect(firstStepsDone({ ...student, records: [] }, { goalJobId: 'fin-data', terms })).toBe(false);
    expect(firstStepsDone(student, { goalJobId: 'fin-data', terms: [] })).toBe(false);
  });
});
