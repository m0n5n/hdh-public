// 미감과 생동감(D-014) 화면 값: 3겹 고리(인사·날짜 칩은 D-016 P-3에서 뺌), 짧은 체크리스트, 섹션 색 배정,
// 학기별 학점·비교과 포인트·역량 두 줄·비교함 축 차트의 값이 원래 계산(엔진·점검·기존 화면 값)과 같은지.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { SCREEN_IDS } from '../src/features/demo/screens';
import { buildHomeHero, compactCycleRows, progressRings, type CycleView } from '../src/features/home/viewModel';
import { GROUP_SECTION, HUB_GROUPS, SCREEN_GROUP, sectionOf } from '../src/features/hub/groups';
import { buildNavViewModel } from '../src/features/navigate/viewModel';
import { buildTermCreditsChart } from '../src/features/status/chartViewModel';
import { buildActivitiesViewModel } from '../src/features/extracurricular/viewModel';
import { buildCompareViewModel, defaultVariantList } from '../src/features/compare/viewModel';
import { competencyPairView } from '../src/features/courseStyle/viewModel';
import { ILLUSTRATION_SLOT } from '../src/components/illustrations/slots';
import { ILLUSTRATIONS } from '../src/components/illustrations/Isometric';
import { assess } from '../src/lib/engine';
import { compareVariants } from '../src/lib/compare';
import { checkRoadmap, criticalPath, draftPlan, inProgressOf, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, park, roadmapFor, song } from './fixtures';

const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const songRoadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);

describe('홈 hero(D-014 → D-016 P-3): 고리 값', () => {
  const assessment = assess(song, cur);
  const nav = criticalPath(song, songRoadmap, cur);
  const navVm = buildNavViewModel(nav, song, songRoadmap, cur);
  const base = { report: assessment.report, nav, navLead: navVm.band.lead };

  it('3겹 고리 값은 홈 hero와 이수 현황이 같고, 숫자는 계산 결과 그대로(송바름 총학점 80/130 = 62%)', () => {
    const hero = buildHomeHero(base);
    expect(progressRings(assessment.report)).toEqual(hero.rings);
    expect(hero.rings.map((r) => r.key)).toEqual(['total', 'major', 'liberal']);
    expect([hero.rings[0].earned, hero.rings[0].required, hero.rings[0].percent]).toEqual([80, 130, 62]);
  });

  it('작은 축하(별)는 상태 문장이 "다 채웠어요"일 때만', () => {
    const hero = buildHomeHero(base);
    expect(hero.allDone).toBe(false);
    expect(hero.allDone).toBe(hero.line.text === ko.hub.line.done);
  });
});

describe('홈 짧은 체크리스트(D-014)', () => {
  const row = (id: string, done: boolean) => ({ id, label: id, done, to: 'todo' as const, date: null }) as unknown as CycleView['rows'][number];
  it('아직 안 한 항목을 원래 순서대로 n개: 하나를 체크하면 빠지고 다음 항목이 올라온다', () => {
    const rows = [row('a', false), row('b', false), row('c', false), row('d', false)];
    expect(compactCycleRows({ rows }, 3).map((r) => r.id)).toEqual(['a', 'b', 'c']);
    const checked = [row('a', false), row('b', true), row('c', false), row('d', false)];
    expect(compactCycleRows({ rows: checked }, 3).map((r) => r.id)).toEqual(['a', 'c', 'd']);
    expect(compactCycleRows({ rows: rows.map((r) => ({ ...r, done: true })) }, 3)).toEqual([]);
  });
});

describe('섹션 색 배정(D-014)', () => {
  it('네 묶음이 하나씩: 계획 plan · 확인 check · 활동 act · 도움 help, 홈은 없음', () => {
    expect(HUB_GROUPS.map((g) => GROUP_SECTION[g])).toEqual(['plan', 'check', 'act', 'help']);
    expect(GROUP_SECTION.home).toBeNull();
  });
  it('화면마다 묶음의 섹션(이수 현황 확인, 비교함 계획, 비교과 활동, 용어 사전 도움), 홈·운영자 화면은 없음', () => {
    expect([sectionOf('status'), sectionOf('compare'), sectionOf('activities'), sectionOf('glossary'), sectionOf('home'), sectionOf('admin')]).toEqual(['check', 'plan', 'act', 'help', null, null]);
    for (const s of SCREEN_IDS) expect([s, sectionOf(s)]).toEqual([s, SCREEN_GROUP[s] ? GROUP_SECTION[SCREEN_GROUP[s]!] : null]);
  });
});

describe('학기별 학점 차트(D-014)', () => {
  it('지난 학기 막대 합 = 엔진이 졸업 학점에 넣은 기록(trace)의 합, 학기 이름은 달력 학기', () => {
    const report = assess(kim, cur).report;
    const rm = roadmapFor(kim);
    const chart = buildTermCreditsChart(kim, rm, report, checkRoadmap(kim, rm, cur), cur);
    const traced = report.trace.entries.filter((e) => e.term && e.kind !== 'adjustment').reduce((a, e) => a + e.credits, 0);
    expect(chart.earned).toBe(traced);
    expect(chart.bars.filter((b) => b.past).length).toBe(kim.completedTerms);
    for (const b of chart.bars) expect(b.total).toBe(b.parts.major + b.parts.liberal + b.parts.free);
    expect(chart.bars[0].label).toMatch(/^\d{2}-[12]$/);
  });

  it('앞으로 학기 막대 = 대표 로드맵 칸의 학점(과목은 교과목 사전, 학점 칸은 적은 값), 한도는 점검의 학기 한도', () => {
    const check = checkRoadmap(song, songRoadmap, cur);
    const chart = buildTermCreditsChart(song, songRoadmap, assess(song, cur).report, check, cur);
    const now = chart.bars.find((b) => b.term === 6)!;
    expect(now.past).toBe(false);
    expect(now.total).toBe(NOW.reduce((a, c) => a + (cur.catalog.get(c.code)?.credits ?? 0), 0));
    expect(now.parts).toEqual({ major: 15, liberal: 0, free: 6 });
    expect(now.cap).toBe(check.terms.find((t) => t.term === 6)!.creditCap);
    expect(chart.max).toBeGreaterThanOrEqual(Math.max(...chart.bars.map((b) => b.total)));
  });
});

describe('비교과 포인트 차트(D-014)', () => {
  it('이월 화살표·사라짐 빗금 값은 점검(checkRoadmap)의 학기 값 그대로', () => {
    const rm = roadmapFor(kim);
    const check = checkRoadmap(kim, rm, cur);
    const vm = buildActivitiesViewModel(kim, rm, cur, undefined, check);
    for (const t of vm.plan.terms) {
      const c = check.terms.find((x) => x.term === t.term)!;
      expect([t.term, t.carriedIn, t.carriedOut]).toEqual([t.term, c.carriedIn, c.carriedOut]);
      expect(t.lost).toBe(t.points + t.carriedIn - t.recognized - t.carriedOut);
    }
  });
});

describe('역량 두 줄(D-014)', () => {
  it('교과·비교과를 합치지 않고 각자 가장 큰 값을 1로 본 비율, 비교과에 없는 역량은 0점', () => {
    const rows = competencyPairView(
      [
        { id: 'creativity', name: '창의력', value: 20, text: '20%' },
        { id: 'convergence', name: '융합능력', value: 40, text: '40%' },
      ],
      [{ id: 'creativity', points: 30 }],
    );
    expect(rows).toEqual([
      { id: 'creativity', name: '창의력', course: { value: 20, text: '20%', ratio: 0.5 }, ex: { value: 30, text: '30점', ratio: 1 } },
      { id: 'convergence', name: '융합능력', course: { value: 40, text: '40%', ratio: 1 }, ex: { value: 0, text: '0점', ratio: 0 } },
    ]);
  });
});

describe('비교함 판별 막대(D-014)', () => {
  it('모든 판을 같은 축에: 값은 표의 총 학점과 같고, 목표선은 졸업 학점', () => {
    const variants = defaultVariantList(song, cur, inProgressOf(song, songRoadmap).length > 0);
    const results = compareVariants(song, songRoadmap, variants, cur);
    const vm = buildCompareViewModel(results, song, cur);
    const totalRow = vm.rows.find((r) => r.key === 'total')!;
    expect(vm.axis.rows.map((r) => r.text)).toEqual(totalRow.cells.map((c) => c.text));
    expect(vm.axis.rows.map((r) => r.value)).toEqual(results.map((r) => r.metrics.total.earned));
    expect(vm.axis.target).toBe(130);
    expect(vm.axis.max).toBeGreaterThanOrEqual(Math.max(vm.axis.target, ...vm.axis.rows.map((r) => r.value)));
  });
});

describe('일러스트 자리(D-014)', () => {
  it('빈 화면·온보딩·투어 첫 화면·오류 화면에 L-2 일러스트(저장소에 있는 그림)만 쓴다', () => {
    expect(Object.keys(ILLUSTRATION_SLOT)).toEqual(['todoEmpty', 'inboxEmpty', 'compareEmpty', 'onboarding', 'tourStart', 'error']);
    for (const name of Object.values(ILLUSTRATION_SLOT)) expect(ILLUSTRATIONS).toContain(name);
  });
});

describe('학과 소속 학생도 차트 값이 만들어진다', () => {
  it('박상상(학과 소속): 학기별 학점 막대가 오류 없이', () => {
    const rm = roadmapFor(park);
    const chart = buildTermCreditsChart(park, rm, assess(park, cur).report, checkRoadmap(park, rm, cur), cur);
    expect(chart.bars.length).toBeGreaterThan(0);
  });
});
