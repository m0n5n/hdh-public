// T-1 "답이 하나로": 기준 계획 하나(고른 적 없으면 자동 배치 안, 고른 뒤에는 대표 로드맵)로 홈·로드맵·이수 현황·졸업 내비가 같은 값을 말하는지.
// 체험 모드의 처음 대표 로드맵(features/demo/data.ts buildInitialRoadmap)과 같은 방법으로 만든다: 이번 학기 수강 중 과목 + 초안 → 기준 계획(자동 배치).
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildNavViewModel } from '../src/features/navigate/viewModel';
import { expectedGraduation } from '../src/features/numbers';
import { buildAutoPlan } from '../src/features/roadmap/autoPlan';
import { statusSummary } from '../src/features/status/viewModel';
import { soonHeadline, soonTone, todoHeadline } from '../src/features/home/viewModel';
import { buildPlanSummary, changeDetail, changeShort, leftAnswer, matchQuestion, nextHeadline, planHeadline, QUESTION_IDS, upcomingTerms, whenAnswer, type ChangeOutlook } from '../src/features/summary/viewModel';
import { matchInVersion, selectBundle } from '../src/lib/curriculum/load';
import { adoptAutoPlan, referenceRoadmap, wayToTarget } from '../src/lib/change';
import { assess } from '../src/lib/engine';
import { demoStudents, DEMO_ENROLLMENTS, type DemoStudentId } from '../src/lib/school';
import { criticalPath, draftPlan, regularTerms, withCombination, withInProgress, type Roadmap } from '../src/lib/roadmap';
import type { Student } from '../src/lib/curriculum/schema';
import { cur, roadmapFor, song } from './fixtures';

const STUDENTS = demoStudents();
const labels = ko.autoPlan.customName;

/** 체험 모드의 초안 로드맵(기준 계획으로 바꾸기 전) */
function draftOf(id: DemoStudentId, s: Student): Roadmap {
  const now = DEMO_ENROLLMENTS[id];
  const terms = now
    ? [{ term: s.completedTerms + 1, items: now.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) }, ...draftPlan(withInProgress(s, now, cur), cur).terms]
    : draftPlan(s, cur).terms;
  return roadmapFor(s, terms, { id: `r-${id}-main`, representative: true });
}

/** 홈이 하는 것과 같은 계산(useHub): 기준 계획 → 졸업 내비 → 3문장 */
function homeOf(s: Student, stored: Roadmap) {
  const ref = referenceRoadmap(s, stored, cur, labels);
  const nav = criticalPath(s, ref.roadmap, cur);
  const navVm = buildNavViewModel(nav, s, ref.roadmap, cur);
  const regular = regularTerms(s, ref.roadmap);
  const report = assess(withCombination(s, ref.roadmap), cur).report;
  const late = nav.graduation.term > regular.target;
  const way = late ? wayToTarget(s, ref.roadmap, cur) : null;
  const summary = buildPlanSummary({ student: s, cur, report, reference: ref, nav, navLead: navVm.band.lead, regular, way, todos: [], change: null, isDept: false, pointsTotal: report.extracurricular.target });
  return { ref, nav, navVm, regular, report, summary };
}

describe('기준 계획(lib/change referenceRoadmap)', () => {
  it('고른 적 없는 로드맵이면 자동 배치 안(지금 조합·기본 조건), 고른 로드맵이면 그대로', () => {
    const stored = draftOf('kim', STUDENTS.kim);
    const auto = referenceRoadmap(STUDENTS.kim, stored, cur, labels);
    expect(auto.source).toBe('auto');
    expect(auto.roadmap).toMatchObject({ id: stored.id, title: stored.title, representative: true, chosen: false });
    const mine = referenceRoadmap(STUDENTS.kim, { ...stored, chosen: true }, cur, labels);
    expect(mine.source).toBe('mine');
    expect(mine.roadmap).toEqual({ ...stored, chosen: true });
  });

  it('기준 계획을 다시 넣어도 같은 계획(처음 대표 로드맵 = 자동 배치 결과)', () => {
    for (const id of Object.keys(STUDENTS) as DemoStudentId[]) {
      const s = STUDENTS[id];
      const once = referenceRoadmap(s, draftOf(id, s), cur, labels).roadmap;
      const twice = referenceRoadmap(s, once, cur, labels).roadmap;
      expect(criticalPath(s, twice, cur).graduation, id).toEqual(criticalPath(s, once, cur).graduation);
      expect(buildAutoPlan({ student: s, roadmap: once, cur, basis: 'now' }).diff.count, id).toBe(0);
    }
  });

  it('지난 학기·이번 학기 수강 중·학기 목표·교외활동은 그대로 둔다', () => {
    const stored = draftOf('song', song);
    const ref = referenceRoadmap(song, { ...stored, terms: [...stored.terms.filter((t) => t.term !== 7), { term: 7, goal: '정보보안기사 필기 준비', items: [{ kind: 'external', name: '정보보안기사 필기', status: 'planned' }] }] }, cur, labels).roadmap;
    expect(ref.terms.find((t) => t.term === 6)!.items.filter((i) => i.kind === 'course' && i.status === 'enrolled')).toHaveLength(7);
    const t7 = ref.terms.find((t) => t.term === 7)!;
    expect(t7.goal).toBe('정보보안기사 필기 준비');
    expect(t7.items.some((i) => i.kind === 'external')).toBe(true);
  });
});

describe('홈·로드맵·이수 현황·졸업 내비가 같은 값을 말한다(체험 학생 8명)', () => {
  for (const id of Object.keys(STUDENTS) as DemoStudentId[]) {
    it(id, () => {
      const s = STUDENTS[id];
      const { ref, nav, navVm, regular, summary } = homeOf(s, draftOf(id, s));
      const graduation = expectedGraduation(nav, regular);
      // 홈 ① = 졸업 내비 = 이수 현황 맨 위 = 로드맵 자동 배치(지금 트랙) 결론
      expect(summary.when.degree).toBe(graduation.degree);
      expect(summary.when.lateTerms).toBe(graduation.lateTerms);
      expect(navVm.band.lead).toBe(ko.nav.bandLead(graduation.degree));
      expect(statusSummary({ earned: 0, required: 130 }, graduation).unit).toContain(graduation.sentence);
      const screen = buildAutoPlan({ student: s, roadmap: ref.roadmap, cur, basis: 'now' });
      expect(ko.nav.degree(screen.plan.verdict.graduation.degree.year, screen.plan.verdict.graduation.degree.month)).toBe(graduation.degree);
      // 다음 학기 과목 = 로드맵(기준 계획) 그 학기 = 자동 배치 첫 학기 과목
      const next = summary.terms[0];
      expect(next.term).toBe(screen.plan.terms[0].term);
      expect(screen.terms[0].rows.filter((r) => r.code).map((r) => r.name).every((n) => next.names.includes(n))).toBe(true);
      // 한 화면에 "어려워요"와 "가능"이 한 문장에 같이 나오지 않는다
      for (const t of [summary.when.text, screen.headline, ...summary.answers.map((a) => a.answer)]) expect(t).not.toMatch(/어려워요.*가능|가능.*어려워요/);
    });
  }
});

describe('송바름(#song): 정규 학기 안에 졸업할 수 있는지는 엔진 판정대로', () => {
  const { summary, regular, ref } = homeOf(song, draftOf('song', song));

  it('지금 트랙·18학점·계절학기 없이: 2028년 8월(정규보다 한 학기 늦음), 이유 한 줄', () => {
    expect(ref.source).toBe('auto');
    expect(ref.shown).toBe('later');
    expect(regular.graduation.degree).toEqual({ year: 2028, month: 2 });
    expect(summary.when).toMatchObject({ text: '지금 계획이면 2028년 8월이에요', tone: 'warn', degree: '2028년 8월', lateTerms: 1, late: '정규보다 한 학기 늦어요' });
    expect(ref.result!.main.verdict.remainingCredits).toBeGreaterThan(0);
    expect(summary.when.why).toBe(`남은 2학기에 18학점씩 들어도 ${ref.result!.main.verdict.remainingCredits}학점이 남아요`);
  });

  it('"2028년 2월에 졸업하려면": 융합보안학과로 바꾸고 계절학기 6학점(엔진이 되는지 본 방법)', () => {
    expect(summary.when.way).toBe('2028년 2월에 졸업하려면 융합보안학과로 바꾸고 계절학기 6학점을 더 들어요');
    const way = wayToTarget(song, ref.roadmap, cur)!;
    expect(way).toMatchObject({ change: 'dept-convergence-security', seasonal: 6, termCredits: 18, extendedCap: false });
    expect(way.graduation.degree).toEqual({ year: 2028, month: 2 });
  });

  it('그 방법대로 고르면(빠른 계획 → 내 로드맵으로) 홈·졸업 내비도 2028년 2월(이수구분 변경 가정을 로드맵이 함께 가진다)', () => {
    const screen = buildAutoPlan({ student: song, roadmap: ref.roadmap, cur, basis: 'change', conditions: { extras: { seasonal: true, exchange: false, kmooc: false } } });
    expect(screen.plan.verdict.graduation.degree).toEqual({ year: 2028, month: 2 });
    const adopted: Roadmap = { ...adoptAutoPlan(song, ref.roadmap, screen.basis, screen.plan, cur), chosen: true };
    expect(adopted.slots.secondary).toBe('dept-convergence-security');
    expect(adopted.reclassified!.length).toBeGreaterThan(0);
    const after = homeOf(song, adopted);
    expect(after.ref.source).toBe('mine');
    expect(after.nav.graduation.degree).toEqual({ year: 2028, month: 2 });
    expect(after.summary.when).toMatchObject({ text: '2028년 2월에 졸업할 수 있어요', tone: 'ok', way: null });
  });

  it('② 남은 것: 엔진 report 그대로(전공 학점 합 · 교양)', () => {
    const report = assess(song, cur).report;
    const major = report.slots.reduce((a, x) => a + Math.max(0, x.required - x.earned), 0);
    expect(summary.left.text.startsWith(`전공 ${major}학점`)).toBe(true);
    expect(summary.left.text.endsWith('이 남았어요')).toBe(true);
  });

  it('다음 학기 과목: 4학년 1학기(2027-1)부터(2026-2는 수강 중)', () => {
    expect(summary.terms[0].title).toBe('4학년 1학기(2027-1)');
    expect(summary.terms.map((t) => t.title)).toEqual(['4학년 1학기(2027-1)', '4학년 2학기(2027-2)', '추가 학기(2028-1)']);
    expect(upcomingTerms(song, ref.roadmap, regular, cur)).toEqual(summary.terms);
  });
});

describe('결론 문장은 한 곳에서', () => {
  it('정규 학기 안이면 "…에 졸업할 수 있어요", 늦으면 "지금 계획이면 …이에요" + 이유 + 방법', () => {
    const regular = { graduation: { term: 8, calendar: { year: 2027, semester: 2 as const }, degree: { year: 2028, month: 2 }, overtime: false }, count: 2 };
    const on = whenAnswer({ nav: { graduation: regular.graduation }, regular, reference: { source: 'mine', result: null }, navLead: '-', way: null, cur });
    expect(on).toMatchObject({ text: '2028년 2월에 졸업할 수 있어요', lateTerms: 0, why: null, way: null });
    const late = whenAnswer({ nav: { graduation: { ...regular.graduation, term: 10, degree: { year: 2029, month: 2 } } }, regular, reference: { source: 'mine', result: null }, navLead: '졸업 내비 문장', way: null, cur });
    expect(late).toMatchObject({ text: '지금 계획이면 2029년 2월이에요', late: '정규보다 2학기 늦어요', why: '졸업 내비 문장', way: ko.summary.noWay });
  });

  it('자동 배치 결론: 보인 안 하나만(늦춘 안이면 "이 조건이면 … 졸업")', () => {
    const v = (ok: boolean, year: number, month: number) => ({ verdict: { ok, remainingCredits: 0, graduation: { term: 8, calendar: { year: 2027, semester: 2 as const }, degree: { year, month }, overtime: false } } });
    expect(planHeadline(v(true, 2028, 2), 'main', '4학년 두 학기에')).toBe('4학년 두 학기에 이렇게 들으면 2028년 2월 졸업');
    expect(planHeadline(v(true, 2028, 8), 'later', '-')).toBe('이 조건이면 2028년 8월 졸업');
    expect(planHeadline(v(true, 2028, 2), 'extras', '-')).toBe('계절학기를 넣으면 2028년 2월 졸업');
    expect(planHeadline(v(false, 2028, 2), 'main', '-')).toBe('목표 학기엔 어려워요');
  });

  it('② 남은 것: 전공·교양(학점 또는 과목)·일반선택, 다 채웠으면 한 문장', () => {
    const base = { remaining: { credits: 0 }, liberal: { earned: 28, required: 28 }, liberalDetail: null, slots: [] };
    expect(leftAnswer(base as never)).toEqual({ text: '졸업 학점과 요건을 다 채웠어요', done: true });
    const r = { remaining: { credits: 45 }, liberal: { earned: 25, required: 28 }, liberalDetail: { required: [], distribution: { needAreas: 1, needCredits: 0 } }, slots: [{ required: 39, earned: 0 }] };
    expect(leftAnswer(r as never).text).toBe('전공 39학점, 교양 1과목, 일반선택 3학점이 남았어요');
  });

  it('트랙 바꾸면?: 바꾼 안 졸업 시기 + 늦으면 계절학기로 당기는 방법', () => {
    const g = (term: number, year: number, month: number) => ({ term, calendar: { year: 2027, semester: 2 as const }, degree: { year, month }, overtime: false });
    const regular = { graduation: g(8, 2028, 2) };
    const outlook: ChangeOutlook = { unit: '융합보안학과', plan: { verdict: { ok: true, remainingCredits: 0, graduation: g(9, 2028, 8) } }, extras: { verdict: { ok: true, remainingCredits: 0, graduation: g(8, 2028, 2) }, seasons: [{ credits: 4 } as never] } };
    const vm = buildPlanSummary({
      student: song,
      cur,
      report: assess(song, cur).report,
      reference: { source: 'mine', result: null, roadmap: draftOf('song', song) },
      nav: { graduation: g(8, 2028, 2) },
      navLead: '-',
      regular: { ...regular, count: 2, attending: 6 },
      way: null,
      todos: [{ title: '트랙변경 신청하기(2027.1.18~1.22)', to: 'change' }],
      change: outlook,
      isDept: false,
      pointsTotal: 800,
    });
    expect(vm.answers.map((x) => x.id)).toEqual(QUESTION_IDS);
    expect(vm.answers.find((x) => x.id === 'change')!.answer).toBe('융합보안학과로 바꾸면 2028년 8월 졸업이에요 · 계절학기 4학점이면 2028년 2월');
    expect(vm.now).toEqual({ text: '트랙변경 신청하기(2027.1.18~1.22)', to: 'change', button: '바로 하기' });
    expect(vm.answers.find((x) => x.id === 'points')!.answer).toBe('비교과 800점을 다 채웠어요');
  });
});

describe('통합 검색: 다섯 질문을 문장 그대로 치면 답 카드', () => {
  it('띄어쓰기·물음표와 상관없이 맞춘다', () => {
    expect(matchQuestion('언제 졸업해요?')).toBe('when');
    expect(matchQuestion('다음 학기 뭐 들어요?')).toBe('next');
    expect(matchQuestion('전공필수 뭐 남았어요?')).toBe('required');
    expect(matchQuestion('트랙 바꾸면 어떻게 돼요?')).toBe('change');
    expect(matchQuestion('학과 바꾸면 어떻게 돼요')).toBe('change');
    expect(matchQuestion('비교과 몇 점 남았어요?')).toBe('points');
    expect(matchQuestion(' 언제졸업해요 ')).toBe('when');
    expect(matchQuestion('졸업')).toBeNull();
    expect(matchQuestion('계량경제학')).toBeNull();
  });
});

describe('로드맵에 적은 이수구분 변경 가정(withCombination reclassified)', () => {
  it('적은 지난 과목만(일반선택 기록) 그 자리로 옮겨 센다', () => {
    const free = song.records.find((r) => r.area === 'free')!;
    const s = withCombination(song, { program: song.program, slots: song.slots, additions: song.additions, reclassified: [{ term: free.term, code: free.code, area: 'secondary' }] });
    expect(s.records.find((r) => r.term === free.term && r.code === free.code)!.area).toBe('secondary');
    expect(s.records.filter((r) => r.area === 'free').length).toBe(song.records.filter((r) => r.area === 'free').length - 1);
    expect(withCombination(song, roadmapFor(song)).records).toEqual(song.records);
  });
});

describe('총학점 줄: 남은 학점과 서로 달라 보이지 않게', () => {
  it('남은 학점이 130 - 딴 학점과 같으면 총학점만', async () => {
    const { totalLine } = await import('../src/features/summary/viewModel');
    expect(totalLine({ earned: 75, required: 130 }, 55)).toBe('총학점 75 / 130');
  });
  it('일반선택을 넘게 들어 남은 학점이 더 많으면 그 학점을 함께(송바름 64)', async () => {
    const { totalLine } = await import('../src/features/summary/viewModel');
    expect(totalLine({ earned: 75, required: 130 }, 64)).toBe('총학점 75 / 130 · 전공·교양을 채워야 해서 졸업까지 64학점이 더 필요해요');
  });
});

describe('W-3 홈 카드 값: 이수구분 칩·짧은 답·카드 맨 위 답', () => {
  const s = STUDENTS.song;
  const { summary, ref } = homeOf(s, draftOf('song', s));
  const next = summary.terms[0];

  it('다음 학기 과목마다 이수구분 칩과 학점, 카드 맨 위 답은 "다음 학기 n과목 · n학점"', () => {
    expect(next.courses.map((c) => c.name)).toEqual(next.names);
    expect(next.credits).toBe(next.courses.reduce((a, c) => a + c.credits, 0));
    expect(nextHeadline(next)).toBe(`다음 학기 ${next.courses.length}과목 · ${next.credits}학점`);
    expect(nextHeadline(undefined)).toBe(ko.summary.nextNone);
    for (const c of next.courses) expect(['전기', '전필', '전선', '교양', '일선']).toContain(c.kindLabel);
    // 과목표의 이수구분 그대로: 로드맵의 과목 코드로 다시 찾아 본다
    const term = ref.roadmap.terms.find((t) => t.term === next.term)!;
    const codes = term.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i] : []));
    const bundle = selectBundle(cur, withCombination(s, ref.roadmap));
    for (const item of codes) {
      const version = bundle.slots.find((x) => x.role === item.area)?.version;
      const category = version ? matchInVersion(cur, version, item.code)?.category : undefined;
      if (!category) continue;
      const chip = next.courses[term.items.filter((i) => !(i.kind === 'course' && i.status === 'dropped') && (i.kind === 'course' || i.kind === 'custom' || i.kind === 'credits' || i.kind === 'overseas')).indexOf(item)];
      expect([item.code, chip.kindLabel]).toEqual([item.code, { 전공기초: '전기', 전공필수: '전필', 전공선택: '전선' }[category]]);
    }
  });

  it('자주 묻는 것: 답은 짧은 결론 하나, 긴 내용(과목 목록)은 자세히 안', () => {
    const required = summary.answers.find((a) => a.id === 'required')!;
    expect(required.short).toBe(`전공필수 ${required.detail.length}과목 남음`);
    expect(required.short.length).toBeLessThan(20);
    expect(required.answer).toContain(required.detail[0]);
    const points = summary.answers.find((a) => a.id === 'points')!;
    expect(points.short).toMatch(/^비교과 \d+점 (남음|다 채움)$/);
  });

  it('트랙 바꾸면?: 짧은 결론 + 자세히에는 다른 화면과 같은 온전한 답 문장', () => {
    const g = (term: number, year: number, month: number) => ({ term, calendar: { year: year - (month === 2 ? 1 : 0), semester: (month === 2 ? 2 : 1) as 1 | 2 }, degree: { year, month }, overtime: term > 8 });
    const outlook: ChangeOutlook = { unit: '융합보안학과', plan: { verdict: { ok: true, remainingCredits: 0, graduation: g(9, 2028, 8) } }, extras: { verdict: { ok: true, remainingCredits: 0, graduation: g(8, 2028, 2) }, seasons: [{ credits: 4 } as never] } };
    const regular = { graduation: g(8, 2028, 2) };
    expect(changeShort(outlook)).toBe('융합보안학과로 바꾸면 2028년 8월 졸업');
    expect(changeDetail(outlook, regular)).toEqual(['융합보안학과로 바꾸면 2028년 8월 졸업이에요 · 계절학기 4학점이면 2028년 2월']);
    expect(changeShort(null)).toBe('바꿀 곳을 고르면 알려 드려요');
  });

  it('곧 마감·지금 할 일 카드 맨 위 답', () => {
    expect(soonHeadline([])).toBe(ko.hub.soonNone);
    expect(soonHeadline([{ ids: ['a', 'b'], daysLeft: 0 }, { ids: ['c'], daysLeft: 5 }])).toBe('마감 3개 · 가장 가까운 것은 오늘');
    expect(soonHeadline([{ ids: ['a'], daysLeft: 2 }])).toBe('마감 1개 · 가장 가까운 것은 마감까지 2일');
    expect(todoHeadline([])).toBe(ko.hub.todoNone);
    expect(todoHeadline([{ urgent: false }, { urgent: false }])).toBe('할 일 2개');
    expect(todoHeadline([{ urgent: true }, { urgent: false }, { urgent: false }])).toBe('할 일 3개 · 급한 것 1개');
    expect([soonTone('recruit-deadline'), soonTone('calendar-deadline'), soonTone('cert-deadline')]).toEqual(['activity', 'academic', 'cert']);
  });
});
