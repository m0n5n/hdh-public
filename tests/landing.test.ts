// T-2 기능 소개를 앞에: 로그인 전 첫 화면의 화면 조각이 실제 화면과 같은 값인지, "더 있어요"·신뢰 숫자, 기능 한눈에(이럴 때 써요), 처음이에요 안내.
// 화면 조각은 체험 학생(송바름)의 처음 대표 로드맵으로 센다. 기대값은 각 화면이 쓰는 함수(이수 현황 표·졸업 내비·상담 카드·홈 3문장)를 따로 불러 맞춰 본다.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import sources from '../src/data/sources/sources.json';
import { plannedChangeTodo } from '../src/features/calendar/viewModel';
import { buildCardViewModel, defaultQuestions, questionText } from '../src/features/consult/viewModel';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { DESTINATIONS, isRetired } from '../src/features/demo/screens';
import { HOW_TO_STEPS } from '../src/features/howto/steps';
import { HUB_GROUPS, SCREEN_GROUP, groupFeatures } from '../src/features/hub/groups';
import { siteMenu } from '../src/features/hub/siteMenu';
import { featureUses, filterUses, usesFeatureCount } from '../src/features/hub/uses';
import { landingStatsOf, passedTests, sourceNumbers } from '../src/features/landing/stats';
import { TEST_COUNT_FILE, landingStats, readPassedTests } from '../src/features/landing/stats.server';
import { CORE_FEATURES, HOW_TO_SELF, CORRIDOR_NAMES, LANDING_STUDENT, MORE_TOP, buildLandingFragments, featureCount, heroCurve, moreFeatures, moreFolded, peekTerm, type LandingInput } from '../src/features/landing/viewModel';
import { buildNavViewModel } from '../src/features/navigate/viewModel';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { statusTable } from '../src/features/status/viewModel';
import { planSummaryBase, planSummaryOf } from '../src/features/summary/compute';
import { buildPlanSummary } from '../src/features/summary/viewModel';
import { loadCalendar, sessionTermOf } from '../src/lib/calendar';
import { checkChangeWith, plannedRequest, referenceRoadmap, wayToTarget } from '../src/lib/change';
import { SHARE_SCOPES, buildCard, collectSignals, loadConsultData, makeSnapshot } from '../src/lib/consult';
import { assess } from '../src/lib/engine';
import { checkRoadmap, criticalPath, draftPlan, regularTerms, withCombination, withInProgress, type Roadmap } from '../src/lib/roadmap';
import { DEMO_ENROLLMENTS, DEMO_STUDENT_IDS, demoStudents } from '../src/lib/school';
import { GUIDE_FEATURES } from '../src/features/guide/features';
import type { Student } from '../src/lib/curriculum/schema';
import { cur, roadmapFor, song } from './fixtures';

const calendar = loadCalendar();
const consultData = loadConsultData();
const TODAY = '2026-11-30';

/** 체험 모드의 초안 로드맵(tests/one-answer.test.ts와 같은 방법): 이번 학기 수강 중 과목 + 초안 */
function draftOf(s: Student): Roadmap {
  const now = DEMO_ENROLLMENTS[LANDING_STUDENT]!;
  const terms = [{ term: s.completedTerms + 1, items: now.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) }, ...draftPlan(withInProgress(s, now, cur), cur).terms];
  return roadmapFor(s, terms, { id: `r-${LANDING_STUDENT}-main`, representative: true });
}

const input: LandingInput = { student: song, stored: draftOf(song), cur, isDept: false, today: TODAY, calendar, consultData, inSession: sessionTermOf(calendar, TODAY) };
const view = buildLandingFragments(input, '3학년');
const ref = referenceRoadmap(song, input.stored, cur, ko.autoPlan.customName);

describe('화면 조각 = 실제 화면 값(체험 학생 송바름)', () => {
  it('조각 학생은 시연 투어와 같은 학생', () => {
    expect(LANDING_STUDENT).toBe('song');
    expect(view.who).toBe(ko.landing.who(song.name, '3학년'));
  });

  it('① 자동 배치: 홈 "내 졸업 계획 3문장"과 같은 졸업 시기·다음 두 학기 과목(기준 계획 = 자동 배치 안)', () => {
    expect(ref.source).toBe('auto');
    const nav = criticalPath(song, ref.roadmap, cur);
    const regular = regularTerms(song, ref.roadmap);
    const report = assess(withCombination(song, ref.roadmap), cur).report;
    const way = nav.graduation.term > regular.target ? wayToTarget(song, ref.roadmap, cur) : null;
    const home = buildPlanSummary({ student: song, cur, report, reference: ref, nav, navLead: buildNavViewModel(nav, song, ref.roadmap, cur).band.lead, regular, way, todos: [], change: null, isDept: false, pointsTotal: report.extracurricular.target });
    expect(view.plan.when).toBe(home.when.text);
    expect(view.plan.way).toBe(home.when.way);
    expect(view.plan.terms).toEqual(home.terms.slice(0, 2).map((t) => peekTerm(t)));
    expect(view.plan.terms).toHaveLength(2);
    expect(view.plan.terms[0].names.length).toBeLessThanOrEqual(4);
  });

  it('② 졸업요건: 이수 현황 표(기본 기준 = 이번 학기 포함, Y-1)와 같은 줄 · 같은 남음', () => {
    // Y-1(2026-12-01): 이수 현황·졸업요건의 기본 기준이 "직전 학기"에서 "이번 학기 포함"으로 바뀌어 조각도 같은 기준으로 센다
    const rows = statusTable(buildCreditsBoard(song, ref.roadmap, cur, 'current', undefined, input.inSession)).map((r) => ({ name: r.name, left: r.left, done: r.done }));
    expect(view.left.rows).toEqual(rows.slice(0, 5));
    expect(view.left.rows.length).toBeGreaterThan(0);
    expect(view.left.total).toMatch(/^총학점 \d+ \/ 130/);
  });

  it('③ 트랙 바꾸면?: 홈 "자주 묻는 것"과 같은 답(바꾸려는 계획 융합보안학과로 자동 배치한 결과)', () => {
    const sumInput = { student: song, representative: ref.roadmap, reference: ref, isDept: false, cur };
    const home = planSummaryOf(sumInput, planSummaryBase(sumInput)).answers.find((a) => a.id === 'change')!;
    expect(view.change).toEqual({ question: home.question, answer: home.answer });
    expect(view.change.answer).toContain('융합보안학과');
  });

  it('④ 놓치면 1년: 졸업 내비의 "놓치면 1년 밀려요" 과목과 트랙변경 신청 기간(학사일정)', () => {
    const nav = buildNavViewModel(criticalPath(song, ref.roadmap, cur), song, ref.roadmap, cur);
    const oneYear = nav.rows.filter((r) => r.chips.some((c) => c.kind === 'one-year'));
    expect(view.miss.title).toBe(nav.band.oneYear);
    expect(view.miss.rows).toEqual(oneYear.slice(0, 3).map((r) => ({ name: r.name, when: r.plannedText })));
    expect(view.miss.more).toBe(oneYear.length > 3 ? ko.landing.more(oneYear.length - 3) : null);
    const todo = plannedChangeTodo(song, cur, calendar, TODAY)!;
    expect(view.miss.deadline?.title).toBe(todo.title);
    expect(view.miss.deadline?.dday).toMatch(/^시작까지 \d+일$/);
  });

  it('⑤ 상담 준비 카드: 상담 준비 화면과 같은 카드(기본 정보·확인할 점, 바꾸려는 계획 신호 포함)', () => {
    const assessment = assess(song, cur);
    const roadmapCheck = checkRoadmap(song, ref.roadmap, cur);
    // AL-1(결정 56): 카드도 트랙 바꾸면?처럼 이번 학기 수강 중 과목을 넣고 센다(예전에는 직전 학기까지라 9·3학점으로 달랐다)
    const change = checkChangeWith(song, ref.roadmap, plannedRequest(song)!, cur);
    const signals = collectSignals({ completedTerms: song.completedTerms, assessment, roadmap: roadmapCheck, change, creditsOf: (c) => cur.catalog.get(c)?.credits ?? 3, plannedChange: true });
    const card = buildCard({ student: song, assessment, cur, roadmap: ref.roadmap, roadmapCheck, signals });
    const vm = buildCardViewModel(cur, consultData, makeSnapshot(card, { id: 'x', now: 0, days: 1, scopes: SHARE_SCOPES, questions: [] }));
    expect(view.consult.title).toBe(ko.consult.cardTitle);
    expect(view.consult.basics).toEqual(vm.basics);
    expect(view.consult.signals).toEqual(vm.signals.slice(0, 2));
    expect(view.consult.signals.length).toBeGreaterThan(0);
    expect(view.consult.questions).toEqual(defaultQuestions(signals).map((q) => questionText(cur, q, signals)).slice(0, 2));
  });

  it('같은 입력이면 같은 조각(날짜는 인자)', () => {
    expect(buildLandingFragments(input, '3학년')).toEqual(view);
  });

  it('조각을 누르면 그 화면 체험으로: 다섯 화면 모두 실제 화면 id', () => {
    expect(CORE_FEATURES.map((c) => c.id)).toEqual(['plan', 'left', 'change', 'miss', 'consult']);
    for (const c of CORE_FEATURES) {
      expect(DESTINATIONS).toContain(c.to);
      expect(ko.landing.core[c.id].title.length).toBeGreaterThan(0);
    }
  });
});

describe('더 있어요 · 신뢰 숫자', () => {
  it('핵심 5개를 뺀 나머지 기능을 4묶음(계획·현황·활동·도움)으로, 묶음 첫 화면 목록 순서 그대로(메뉴 기능 + 탭으로 합친 기능 + 내린 기능)', () => {
    const more = moreFeatures();
    expect(more.map((g) => g.title)).toEqual(['계획', '현황', '활동', '도움']);
    const core = new Set<string>(CORE_FEATURES.map((c) => c.feature));
    const all = groupFeatures(false);
    for (const g of more) {
      const items = all[g.id].filter((i) => i.screen && !core.has(i.key) && !HOW_TO_SELF.includes(i.key));
      expect(g.items.map((i) => i.key)).toEqual(items.map((i) => i.key));
      for (const i of g.items) expect(i.desc).toBe(ko.hub.features[i.key as keyof typeof ko.hub.features].desc);
    }
    // 핵심 5개 + 나머지 + 사용법으로 넘어가는 둘(AN-4: 목록이 사용법 안으로 옮겨 와 제자리 단추가 되므로 뺐다) = 전체 기능 수
    expect(more.reduce((n, g) => n + g.items.length, 0) + core.size + HOW_TO_SELF.length).toBe(featureCount());
  });

  it('전체 기능 수 = 묶음 첫 화면 목록의 기능 이름 수(같은 기능은 한 번). 화면을 합쳐도(V-2) 줄지 않고, 내린 기능(AN-4)만 빠진다', () => {
    const keys = new Set(Object.values(groupFeatures(false)).flatMap((list) => list.filter((f) => f.screen).map((f) => f.key)));
    expect(featureCount()).toBe(keys.size);
    // AN-4: 여덟 기능을 내려 39 → 31개(내린 것은 docs/feature-audit.md "AN-4")
    expect(featureCount()).toBe(31);
  });

  it('학교 공개 자료 = 자료 신뢰 목록에서 학교 출처 주소가 있는 자료, 규칙 = 규칙 판 + 교육과정 단위', () => {
    const n = sourceNumbers(sources.datasets);
    expect(n.sources).toBe(sources.datasets.filter((d) => d.links.length > 0).length);
    const count = (id: string) => sources.datasets.find((d) => d.id === id)!.count;
    expect(n.rules).toBe(count('rules') + count('units'));
    // HDH 추천만 있는 자료(직무 대응표·공개 로드맵 예시)는 세지 않는다
    expect(sourceNumbers([{ id: 'career', count: 7, links: [] }]).sources).toBe(0);
  });

  // AA: 첫 화면 숫자는 docs/measure/numbers.md의 정의대로 센 값이다
  it('자동 테스트 수 = 빌드 때 실제로 돌려 통과한 수(.test-count.json). 파일이 없거나 실패가 있으면 지어내지 않고 null', () => {
    expect(passedTests({ passed: 1950, failed: 0, files: 90 })).toBe(1950);
    expect(passedTests({ passed: 1949, failed: 1, files: 90 })).toBeNull();
    expect(passedTests({ passed: 0, failed: 0, files: 0 })).toBeNull();
    expect(passedTests({ passed: '1950', failed: 0 })).toBeNull();
    expect(passedTests(null)).toBeNull();
    const root = mkdtempSync(join(tmpdir(), 'hdh-landing-stats-'));
    try {
      // 결과 파일이 없으면 테스트 칸은 null(첫 화면이 숨긴다), 나머지 숫자는 그대로
      expect(readPassedTests(root)).toBeNull();
      expect(landingStats(root)).toEqual({ ...landingStatsOf(null), tests: null });
      writeFileSync(join(root, TEST_COUNT_FILE), JSON.stringify({ passed: 1234, failed: 0, files: 80 }));
      expect(readPassedTests(root)).toBe(1234);
      expect(landingStats(root).tests).toBe(1234);
      writeFileSync(join(root, TEST_COUNT_FILE), '깨진 파일');
      expect(readPassedTests(root)).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('첫 화면 숫자 = 정의대로 센 값: 학교 공개 자료·교육과정 규칙·체험 학생·기능 수', () => {
    const stats = landingStatsOf(1234);
    expect(stats).toEqual({ ...sourceNumbers(sources.datasets), tests: 1234, students: DEMO_STUDENT_IDS.length, features: featureCount() });
    // 체험 학생 수 = 체험 학생 목록(학생 고르기 화면에 나오는 사람 수)
    expect(stats.students).toBe(Object.keys(demoStudents()).length);
    expect(stats.students).toBe(8);
  });

  it('자주 묻는 것의 트랙·학과 수는 규칙 데이터의 트랙 + 학과 단위 수와 같다(AL-1: 57로 남아 있던 것)', () => {
    const n = [...cur.units.values()].filter((u) => u.kind === 'track' || u.kind === 'department').length;
    expect(ko.landing.faq.at(-1)!.a).toBe(`트랙·학과 ${n}개 단위가 들어 있어요.`);
  });

  it('같은 숫자를 적은 문서(README·발표 요약·숫자 정의)는 첫 화면과 같은 값', () => {
    const stats = landingStatsOf(null);
    const readme = readFileSync('README.md', 'utf8');
    const pitch = readFileSync('docs/pitch.md', 'utf8');
    expect(readme).toContain(`기능은 모두 ${stats.features}개다`);
    expect(pitch).toContain(`| 메뉴의 기능 | ${stats.features}개 |`);
    expect(pitch).toContain(`| 학교 공개 자료 | ${stats.sources}종 |`);
    expect(pitch).toContain(`| 교육과정 규칙 | ${stats.rules}개 |`);
    expect(pitch).toMatch(new RegExp(`\\| 체험 학생 \\| ${stats.students}명`));
    // 테스트 수는 PR마다 바뀌어 문서에 정확한 값을 적지 않는다: 옛 값(선언 수 1,418·실행 수 1,781·1,793)이 남아 있지 않다
    for (const doc of [readme, pitch]) expect(doc).not.toMatch(/1,418개|1,781개|1,793개/);
  });

  it('더 있어요 접기: 묶음마다 대표 2개(묶음 첫 화면 목록 순서의 앞 2개), 나머지는 "그 밖에 n개 기능 모두 보기" 뒤로', () => {
    const folded = moreFolded();
    const more = moreFeatures();
    expect(MORE_TOP).toBe(2);
    expect(folded.groups.map((g) => g.id)).toEqual(['plan', 'check', 'act', 'help']);
    folded.groups.forEach((g, i) => {
      expect(g.top.map((f) => f.key)).toEqual(more[i].items.slice(0, 2).map((f) => f.key));
      expect([...g.top, ...g.rest].map((f) => f.key)).toEqual(more[i].items.map((f) => f.key));
    });
    // n = 전체 기능(기능 목록 데이터 src/data/guide/features.json의 메뉴·묶음 기능) − 핵심 5개 − 대표 8개
    const hub = GUIDE_FEATURES.list.filter((f) => f.hub && !(f.screen && isRetired(f.screen))).length;
    expect(hub).toBe(featureCount());
    expect(folded.restCount).toBe(hub - HOW_TO_SELF.length - CORE_FEATURES.length - folded.groups.reduce((n, g) => n + g.top.length, 0));
    expect(ko.landing.moreAll(folded.restCount)).toBe(`그 밖에 ${folded.restCount}개 기능 모두 보기`);
    // 제목은 숫자를 앞세우지 않는다
    expect(ko.landing.moreTitle).not.toMatch(/\d/);
  });
});

describe('도움 › 기능 한눈에(이럴 때 써요)', () => {
  it('모든 기능(메뉴·탭·내린 기능)에 "이럴 때 써요" 문장이 하나 이상 있고, 기능 한눈에는 도움 묶음(/help/features)', () => {
    const groups = featureUses(false);
    const keys = new Set<string>(Object.values(groupFeatures(false)).flatMap((list) => list.filter((f) => f.screen).map((f) => f.key)));
    expect(new Set(groups.flatMap((g) => g.rows.map((r) => r.key)))).toEqual(keys);
    for (const g of siteMenu(false)) for (const i of g.items) expect(keys.has(i.key), i.key).toBe(true);
    expect(usesFeatureCount(groups)).toBe(featureCount());
    expect(SCREEN_GROUP['help-features']).toBe('help');
    expect(groupFeatures(false).help[0]).toMatchObject({ key: 'features', screen: 'help-features' });
    expect(HUB_GROUPS).toEqual(groups.map((g) => g.id));
  });

  it('"휴학하면 졸업이 얼마나 밀릴까?" → 휴학 타임머신(문장 그대로·한 낱말·띄어쓰기 없이)', () => {
    const groups = featureUses(false);
    for (const q of ['휴학하면 졸업이 얼마나 밀릴까?', '휴학', '휴학하면졸업이']) {
      const hit = filterUses(groups, q).flatMap((g) => g.rows);
      expect(hit[0], q).toMatchObject({ key: 'timemachine', screen: 'timemachine', name: '휴학 타임머신' });
    }
    // AN-4: 해외 프로그램 화면은 내렸다. 상담의 공식 링크가 대신한다
    expect(filterUses(groups, '교환학생').flatMap((g) => g.rows).map((r) => r.key)).not.toContain('overseas');
    expect(filterUses(groups, '자격증').flatMap((g) => g.rows).map((r) => r.key)).toContain('activities');
    expect(filterUses(groups, '없는말없는말')).toEqual([]);
    expect(filterUses(groups, '  ')).toEqual(groups);
  });
});

describe('처음이에요 안내(AK-1: 홈 위 한 장 = 사용법 3단계)', () => {
  it('세 단계: 목표 고르기 → 내 상태 넣기 → 로드맵에 과목 넣기', () => {
    expect(HOW_TO_STEPS.map((s) => ko.howTo.steps[s.id].title)).toEqual(['목표 고르기', '내 상태 넣기', '로드맵에 과목 넣기']);
    expect(HOW_TO_STEPS.map((s) => s.to)).toEqual(['career', 'input', 'roadmap']);
  });
});

describe('W-2 첫 장면 카드와 학기 복도 = 기준 계획 그대로', () => {
  it('첫 장면 카드: 홈과 같은 졸업 연월, 다음 학기 과목 수·학점, 가장 가까운 신청 마감', () => {
    const base = planSummaryBase({ student: song, representative: ref.roadmap, reference: ref, isDept: false, cur });
    const home = planSummaryOf({ student: song, representative: ref.roadmap, reference: ref, isDept: false, cur }, base);
    expect(view.hero.when).toBe(`지금 계획이면 ${home.when.degree}`);
    const next = ref.roadmap.terms.find((t) => t.term === home.terms[0].term)!;
    // 손으로 센 값: 다음 학기(2027-1) 칸의 과목 수 = 홈 "다음 학기 과목" 수, 학점은 과목 학점과 학점 칸의 합
    const credits = next.items.reduce((a, i) => a + (i.kind === 'course' ? (cur.catalog.get(i.code)?.credits ?? 0) : i.kind === 'credits' || i.kind === 'custom' ? i.credits : 0), 0);
    expect(view.hero.next).toBe(`다음 학기 ${home.terms[0].names.length}과목 · ${credits}학점`);
    // AL-5: 떠 있던 마감 카드는 없앴다(마감은 "놓치면 1년" 조각의 deadline이 말한다). 대신 다음 학기 과목이 홈과 같은 칸 · 같은 순서다
    const todo = plannedChangeTodo(song, cur, calendar, TODAY)!;
    expect(view.miss.deadline?.title).toBe(todo.title);
    expect(view.hero.nextTitle).toBe(home.terms[0].title);
    expect(view.hero.courses).toEqual(home.terms[0].courses);
  });

  it('학기 복도와 졸업 시기는 오늘 날짜가 달라도 같다(첫 장면의 로드맵 카드는 AN-4에서 트랙 두 개 고르기로 바뀌었다)', () => {
    const at = (today: string) => buildLandingFragments({ ...input, today, inSession: sessionTermOf(calendar, today) }, '3학년').corridor;
    expect(at('2027-01-04')).toEqual(at('2026-12-04'));
    expect(at('2026-12-04')).toEqual(view.corridor);
  });

  it('AE-3 미리보기 선 그래프: 학기 복도 학기마다 쌓인 학점, 끝은 학기 학점의 합, 졸업 선은 학교 공통 130학점', () => {
    const { points, goal } = view.hero.curve;
    expect(goal).toBe(130);
    expect(points).toHaveLength(view.corridor.terms.length);
    expect(points.at(-1)).toBe(view.corridor.terms.reduce((a, t) => a + t.credits, 0));
    expect(points.every((v, i) => i === 0 || v >= points[i - 1])).toBe(true);
    expect(heroCurve([{ credits: 18 }, { credits: 17 }, { credits: 0 }], 130)).toEqual({ points: [18, 35, 35], goal: 130 });
  });

  it('학기 복도: 과목이 있는 학기마다 카드 하나(1-1부터), 마친 학기·수강 중·계획 표시, 맨 끝은 졸업 문', () => {
    // 앱이 처음 만드는 대표 로드맵(지난 학기 칸 포함, features/demo/data.ts buildInitialRoadmap)으로 본다
    const appView = buildLandingFragments({ ...input, stored: buildInitialRoadmap(LANDING_STUDENT, song) }, '3학년');
    const terms = appView.corridor.terms;
    expect(terms[0]).toMatchObject({ term: 1, short: '1-1', state: 'done' });
    expect(terms.map((t) => t.term)).toEqual([...terms.map((t) => t.term)].sort((a, b) => a - b));
    // 송바름: 5학기를 마치고 6번째 학기(3-2)를 수강 중
    expect(terms.filter((t) => t.state === 'done').map((t) => t.term)).toEqual([1, 2, 3, 4, 5]);
    expect(terms.find((t) => t.state === 'now')).toMatchObject({ term: 6, short: '3-2' });
    for (const t of terms) {
      expect(t.names.length, t.short).toBeGreaterThan(0);
      expect(t.names.length, t.short).toBeLessThanOrEqual(CORRIDOR_NAMES);
      expect(t.courses, t.short).toBeGreaterThanOrEqual(t.names.length);
      expect(t.detail, t.short).toBe(`${t.courses}과목 · ${t.credits}학점`);
    }
    // 8번째 학기 뒤는 "추가 학기"
    expect(terms.filter((t) => t.term > 8).every((t) => t.short === ko.autoPlan.extraTerm)).toBe(true);
    expect(appView.corridor.door).toBe('졸업 2028년 8월');
    // 복도의 과목은 홈 "다음 학기 과목"과 같은 칸
    const base = planSummaryBase({ student: song, representative: ref.roadmap, reference: ref, isDept: false, cur });
    const home = planSummaryOf({ student: song, representative: ref.roadmap, reference: ref, isDept: false, cur }, base);
    expect(terms.find((t) => t.term === home.terms[0].term)!.names).toEqual(home.terms[0].names.slice(0, CORRIDOR_NAMES));
  });

  it('두 톤 제목을 이어 읽으면 약속 한 문장 그대로', () => {
    expect(`${ko.landing.promiseTone.soft} ${ko.landing.promiseTone.strong}`).toBe(ko.landing.promise);
  });
});

describe('저사양 판정(AA: 학기 복도·움직이는 바탕을 가볍게 바꾸는 기준)', () => {
  it('코어 4개 이하 또는 기기 메모리 4GB 이하면 저사양. 값을 모르면 저사양이 아니다', async () => {
    const { lowEndOf } = await import('../src/components/motion');
    expect(lowEndOf(4, 8)).toBe(true);
    expect(lowEndOf(8, 4)).toBe(true);
    expect(lowEndOf(8, 8)).toBe(false);
    expect(lowEndOf(8, undefined)).toBe(false);
    expect(lowEndOf(undefined, undefined)).toBe(false);
    expect(lowEndOf(0, 0)).toBe(false);
  });
});
