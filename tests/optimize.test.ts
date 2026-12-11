// 비교과 포인트 최적 조합(lib/extracurricular/optimize.ts, lib/roadmap/optimize.ts).
// 작은 예시는 손으로 센 정답이고, 가상 학생 예시는 "plan.ts보다 회차가 같거나 적음, 한도·이월 지킴, 결정적"처럼 성질로 본다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import programsJson from '../src/data/extracurricular/programs.json';
import { buildSessions, operateOf, type PortalFile } from '../scripts/extracurricular/import-sessions.mjs';
import { decode, parseCsv } from '../scripts/extracurricular/import-annual.mjs';
import sessionsJson from '../src/data/extracurricular/sessions.json';
import {
  knapsack,
  loadExCatalog,
  loadSessions,
  optimizeActivities,
  parseSessions,
  programCandidates,
  recognizePoints,
  weightsOf,
  type ExProgram,
  type OptCandidate,
  type OptimizeGoal,
  type OptTerm,
} from '../src/lib/extracurricular';
import { checkRoadmap, draftPlan, optimizeRoadmapActivities, plannedPoints, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, lee, park, roadmapFor, withStudent } from './fixtures';
import type { Student } from '../src/lib/curriculum/schema';
import { loadCalendar } from '../src/lib/calendar';
import { ko } from '../src/content/ko';
import { buildOptimizeViewModel, examPeriodsFrom } from '../src/features/extracurricular/optimizeViewModel';

/** 체험 모드 첫 로드맵과 같은 초안(지금 학기부터 초안 자동 채우기) */
const buildInitialRoadmap = (_id: string, s: Student): Roadmap => roadmapFor(s, draftPlan(s, cur).terms);

const catalog = loadExCatalog();
const sessions = loadSessions();

const prog = (id: string, points: number, extra: Partial<ExProgram> = {}): ExProgram => ({
  id,
  name: id,
  type: '특강ㆍ워크숍',
  competencies: ['creativity'],
  points,
  offered: [1, 2],
  keywords: [],
  units: [],
  grades: { from: 1, to: 4 },
  repeatable: false,
  international: false,
  ...extra,
});
const cand = (id: string, points: number, sessionsN: number, extra: Omit<Partial<OptCandidate>, 'program'> & { program?: Partial<ExProgram> } = {}): OptCandidate => ({
  id,
  name: id,
  kind: 'program',
  points,
  sessions: sessionsN,
  sessionsKnown: true,
  weights: { creativity: 100 },
  designated: {},
  ...extra,
  program: prog(id, points, extra.program ?? {}),
});
const term = (t: number, extra: Partial<OptTerm> = {}): OptTerm => ({ term: t, semester: t % 2 === 1 ? 1 : 2, grade: Math.ceil(t / 2), cap: 200, filled: 0, keptIds: [], ...extra });
const goals = (...g: OptimizeGoal[]) => new Set<OptimizeGoal>(g);
const base = { used: new Set<string>(), talent: [], weak: [], today: '2026-11-27' };

describe('회차 자료(sessions.json)', () => {
  it('변환 도구로 학교 자료를 다시 돌리면 저장소 파일과 같다', () => {
    const root = join(__dirname, '..');
    const [head, ...body] = parseCsv(decode(readFileSync(join(root, 'data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv'))));
    const match = body.map((c: string[]) => Object.fromEntries(head.map((h: string, i: number) => [h.trim(), (c[i] ?? '').trim()])));
    const portal = JSON.parse(readFileSync(join(root, 'data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json'), 'utf8')) as PortalFile;
    const { items, warnings } = buildSessions(match, portal, new Set(programsJson.programs.map((p) => p.id)));
    expect(warnings).toEqual([]);
    expect(items).toEqual(sessionsJson.items);
  });
  it('운영 기간 표기를 날짜로 바꾼다', () => {
    expect(operateOf('2025.01.13(Mon) ~ 2025.01.16(Thu)')).toEqual({ from: '2025-01-13', to: '2025-01-16' });
    expect(operateOf('상시')).toBeNull();
  });
  it('형식이 맞고, 모든 id가 프로그램 목록에 있다', () => {
    const data = parseSessions(sessionsJson);
    for (const id of data.byId.keys()) expect(catalog.byId.has(id), id).toBe(true);
    expect(data.byId.size).toBeGreaterThan(200);
  });
  it('역량 지수가 있으면 합 100으로, 없으면 역량 수로 똑같이 나눈다', () => {
    const withW = [...sessions.byId.entries()].find(([, v]) => v.weights)!;
    const w = weightsOf(catalog.byId.get(withW[0])!, sessions);
    expect(Math.round(Object.values(w).reduce((a, v) => a + v, 0))).toBe(100);
    expect(weightsOf({ id: 'none', competencies: ['creativity', 'interpersonal'] }, sessions)).toEqual({ creativity: 50, interpersonal: 50 });
  });
  it('회차 정보가 없는 프로그램은 1회로 보고 표시한다', () => {
    const c = programCandidates(catalog, sessions);
    const unknown = c.find((x) => !x.sessionsKnown)!;
    expect(unknown.sessions).toBe(1);
    expect(c.every((x) => x.points > 0 && !x.program!.international)).toBe(true);
  });
});

describe('배낭 문제(knapsack)', () => {
  it('목표 이상 가운데 비용이 가장 낮은 묶음', () => {
    // 무게 4(비용 30), 2(10), 2(10), 3(50) / 한도 6, 목표 4 → 2+2(비용 20)
    expect(knapsack([{ w: 4, cost: 30 }, { w: 2, cost: 10 }, { w: 2, cost: 10 }, { w: 3, cost: 50 }], 6, 4)).toEqual([1, 2]);
  });
  it('목표에 닿지 못하면 가장 많이 채운다', () => {
    expect(knapsack([{ w: 2, cost: 10 }, { w: 3, cost: 10 }], 10, 8)).toEqual([0, 1]);
  });
  it('후보가 없으면 빈 묶음', () => {
    expect(knapsack([], 40, 20)).toEqual([]);
  });
});

describe('최적 조합(optimizeActivities)', () => {
  it('졸업 포인트 + 시간 아끼기: 회차가 적은 묶음을 학기 한도 안에서 고른다', () => {
    // 학기 하나, 100점 필요. a 100점 10회, b 50점 1회, c 50점 2회 → b + c(3회)
    const r = optimizeActivities({ ...base, candidates: [cand('a', 100, 10), cand('b', 50, 1), cand('c', 50, 2)], terms: [term(5)], need: 100, goals: goals('points', 'time') });
    expect(r.picks.map((p) => p.id)).toEqual(['b', 'c']);
    expect(r.left).toBe(0);
  });
  it('학기 인정 한도를 넘겨 넣지 않는다(넘어온 포인트와 이미 찬 계획 포함)', () => {
    const terms = [term(5, { filled: 150 }), term(6)];
    const r = optimizeActivities({ ...base, candidates: [cand('a', 100, 1), cand('b', 50, 1), cand('c', 100, 1)], terms, need: 250, goals: goals('points', 'time') });
    const by = (t: number) => r.picks.filter((p) => p.term === t).reduce((a, p) => a + p.points, 0);
    expect(by(5)).toBeLessThanOrEqual(50);
    expect(by(6)).toBeLessThanOrEqual(200);
    expect(r.left).toBe(0);
  });
  it('8학기 차부터 400까지(부르는 쪽이 cap으로 넘김)', () => {
    const r = optimizeActivities({ ...base, candidates: [cand('a', 200, 1), cand('b', 200, 1)], terms: [term(8, { cap: 400 })], need: 400, goals: goals('points', 'time') });
    expect(r.picks).toHaveLength(2);
  });
  it('다시 할 수 없는 프로그램은 한 번만, 다시 해도 되는 프로그램은 학기마다 한 번', () => {
    const once = optimizeActivities({ ...base, candidates: [cand('a', 100, 1)], terms: [term(5), term(6)], need: 200, goals: goals('points', 'time') });
    expect(once.picks).toHaveLength(1);
    expect(once.left).toBe(100);
    const again = optimizeActivities({ ...base, candidates: [cand('r', 100, 1, { program: { repeatable: true } })], terms: [term(5), term(6)], need: 200, goals: goals('points', 'time') });
    expect(again.picks.map((p) => p.term)).toEqual([5, 6]);
    const usedBefore = optimizeActivities({ ...base, used: new Set(['a']), candidates: [cand('a', 100, 1)], terms: [term(5)], need: 100, goals: goals('points') });
    expect(usedBefore.picks).toEqual([]);
  });
  it('학년·열리는 학기가 맞지 않으면 넣지 않는다', () => {
    const r = optimizeActivities({ ...base, candidates: [cand('only2', 100, 1, { program: { offered: [2] } }), cand('senior', 100, 1, { program: { grades: { from: 4, to: 4 } } })], terms: [term(5)], need: 100, goals: goals('points') });
    expect(r.picks).toEqual([]);
    expect(r.left).toBe(100);
  });
  it('신청이 끝난 운영분은 그 학기에 넣지 않는다', () => {
    const c = cand('run', 100, 1, { program: { runPeriod: { from: '2026-10-01', to: '2026-10-30' }, applyPeriod: { from: '2026-09-01', to: '2026-09-20' } } });
    const r = optimizeActivities({ ...base, candidates: [c], terms: [term(6, { calendar: { year: 2026, semester: 2 } }), term(8, { calendar: { year: 2027, semester: 2 } })], need: 100, goals: goals('points') });
    expect(r.picks.map((p) => p.term)).toEqual([8]);
  });
  it('시험 기간과 겹치면 감점만 한다(다른 프로그램이 같은 회차면 겹치지 않는 쪽)', () => {
    const exam = [{ from: '2026-12-07', to: '2026-12-19' }];
    const overlap = cand('a-overlap', 100, 1, { program: { runPeriod: { from: '2026-12-10', to: '2026-12-11' }, applyPeriod: { from: '2026-11-01', to: '2026-12-01' } } });
    const t = term(6, { calendar: { year: 2026, semester: 2 }, examPeriods: exam });
    const both = optimizeActivities({ ...base, candidates: [overlap, cand('b-free', 100, 1)], terms: [t], need: 100, goals: goals('points', 'time') });
    expect(both.picks.map((p) => p.id)).toEqual(['b-free']);
    const alone = optimizeActivities({ ...base, candidates: [overlap], terms: [t], need: 100, goals: goals('points', 'time') });
    expect(alone.picks.map((p) => [p.id, p.examOverlap])).toEqual([['a-overlap', true]]);
  });
  it('휴학 학기에는 자격증(교외)을 넣지 않고 휴학 한도 안에서만', () => {
    const cert: OptCandidate = { id: 'cert:x', name: 'x', kind: 'cert', points: 50, sessions: 0, sessionsKnown: false, weights: {}, designated: {} };
    const r = optimizeActivities({ ...base, candidates: [cand('a', 150, 1), cand('b', 100, 1), cert], terms: [term(4.5, { leave: true, cap: 200 })], need: 300, goals: goals('points') });
    expect(r.picks.every((p) => p.kind === 'program')).toBe(true);
    expect(r.picks.reduce((a, p) => a + p.points, 0)).toBeLessThanOrEqual(200);
  });
  it('자격증은 프로그램만으로 모자랄 때만 들어간다', () => {
    const cert: OptCandidate = { id: 'cert:x', name: 'x', kind: 'cert', points: 50, sessions: 0, sessionsKnown: false, weights: {}, designated: {} };
    const enough = optimizeActivities({ ...base, candidates: [cand('a', 100, 3), cert], terms: [term(5)], need: 100, goals: goals('points', 'time') });
    expect(enough.picks.map((p) => p.id)).toEqual(['a']);
    const short = optimizeActivities({ ...base, candidates: [cand('a', 100, 3), cert], terms: [term(5)], need: 150, goals: goals('points', 'time') });
    expect(short.picks.map((p) => p.id).sort()).toEqual(['a', 'cert:x']);
  });
  it('한성인재인증: 영역마다 서로 다른 지정 프로그램 2개와 영역 포인트를 채운다', () => {
    const talent = [{ id: 'community', competencies: ['self-management', 'interpersonal'], points: 200, pointsNeeded: 250, matched: ['진로멘토링'], programsNeeded: 2 }];
    const w = { interpersonal: 100 };
    const candidates = [
      cand('t1', 30, 1, { weights: w, designated: { community: '진로멘토링' } }),
      cand('t2', 20, 2, { weights: w, designated: { community: '독서클럽' } }),
      cand('t3', 40, 1, { weights: w }),
    ];
    const r = optimizeActivities({ ...base, talent, candidates, terms: [term(5)], need: 0, goals: goals('talent') });
    // t1은 이미 맞은 이름이라 빼고, t2(독서클럽)로 2개. 포인트 200 + 20 = 220 < 250 → t3(40)로 260
    expect(r.picks.map((p) => p.id)).toEqual(['t2', 't3']);
    expect(r.talentUnmet).toEqual([]);
    expect(r.picks.find((p) => p.id === 't2')!.reasons[0]).toEqual({ kind: 'talent-program', area: 'community', designated: '독서클럽' });
  });
  it('한성인재인증 후보가 없으면 채우지 못한 영역을 알린다', () => {
    const talent = [{ id: 'global', competencies: ['global-communication', 'global-citizenship'], points: 0, pointsNeeded: 250, matched: [], programsNeeded: 2 }];
    const r = optimizeActivities({ ...base, talent, candidates: [], terms: [term(5)], need: 0, goals: goals('talent') });
    expect(r.picks).toEqual([]);
    expect(r.talentUnmet).toEqual(['global']);
  });
  it('부족한 역량: 그 역량을 키우는 프로그램을 하나 넣는다', () => {
    const r = optimizeActivities({ ...base, weak: ['global-citizenship'], candidates: [cand('a', 50, 1), cand('g', 50, 3, { weights: { 'global-citizenship': 100 } })], terms: [term(5)], need: 0, goals: goals('competency') });
    expect(r.picks.map((p) => p.id)).toEqual(['g']);
    expect(r.picks[0].reasons).toEqual([{ kind: 'competency', competencies: ['global-citizenship'] }]);
  });
  it('후보가 없을 때: 아무것도 고르지 않고 모자란 포인트를 그대로 돌려준다', () => {
    expect(optimizeActivities({ ...base, candidates: [], terms: [term(5), term(6)], need: 300, goals: goals('points', 'time') })).toEqual({ picks: [], left: 300, talentUnmet: [] });
  });
  it('같은 입력이면 같은 결과(후보 순서가 달라도)', () => {
    const cs = [cand('b', 50, 1), cand('a', 50, 1), cand('c', 100, 2)];
    const one = optimizeActivities({ ...base, candidates: cs, terms: [term(5)], need: 100, goals: goals('points', 'time') });
    const two = optimizeActivities({ ...base, candidates: [...cs].reverse().sort((x, y) => x.id.localeCompare(y.id)), terms: [term(5)], need: 100, goals: goals('points', 'time') });
    expect(one).toEqual(two);
    expect(one.picks.map((p) => p.id)).toEqual(['a', 'b']);
  });
});

describe('로드맵 최적 조합(가상 학생)', () => {
  const sessionsOf = (r: Roadmap, first: number) =>
    r.terms
      .filter((t) => t.term >= first)
      .flatMap((t) => t.items)
      .reduce((a, i) => a + (i.kind === 'activity' && i.status === 'planned' ? (i.programId ? (sessions.byId.get(i.programId)?.sessions ?? 1) : 1) : 0), 0);
  const students = [
    ['kim', kim],
    ['park', park],
    ['lee', lee],
  ] as const;

  for (const [id, s] of students) {
    it(`${id}: 같은 포인트 목표에서 plan.ts(지금 계획)보다 회차가 같거나 적고, 한도·이월을 지킨다`, () => {
      const roadmap = buildInitialRoadmap(id, s);
      const t0 = performance.now();
      const r = optimizeRoadmapActivities(roadmap, s, cur, { goals: goals('points', 'time'), today: '2026-11-27' });
      expect(performance.now() - t0).toBeLessThan(2000);
      const first = s.completedTerms + 1;
      expect(r.optimal.sessions).toBeLessThanOrEqual(sessionsOf(roadmap, first));
      expect(r.optimal.projected).toBeGreaterThanOrEqual(Math.min(r.current.projected, r.optimal.target));
      // 한도·이월: 점검 결과에 사라지는 포인트가 없다
      const check = checkRoadmap(s, r.roadmap, cur);
      for (const t of check.terms.filter((x) => x.term >= first)) expect(t.points + t.carriedIn - t.recognized - t.carriedOut, `${id} ${t.label}`).toBeLessThanOrEqual(0);
      // 같은 입력이면 같은 결과
      expect(optimizeRoadmapActivities(roadmap, s, cur, { goals: goals('points', 'time'), today: '2026-11-27' }).picks).toEqual(r.picks);
    });
  }

  it('kim: 한성인재인증 목표를 더하면 영역 조건을 채우거나, 못 채운 영역을 알린다', () => {
    const roadmap = buildInitialRoadmap('kim', kim);
    const r = optimizeRoadmapActivities(roadmap, kim, cur, { goals: goals('points', 'talent', 'time'), today: '2026-11-27' });
    for (const a of r.optimal.talent) expect(a.done || r.talentUnmet.includes(a.id), a.id).toBe(true);
    expect(r.optimal.talent.filter((a) => a.done).length).toBeGreaterThanOrEqual(r.current.talent.filter((a) => a.done).length);
  });

  it('지금 로드맵은 바꾸지 않는다', () => {
    const roadmap = buildInitialRoadmap('kim', kim);
    const before = JSON.stringify(roadmap);
    optimizeRoadmapActivities(roadmap, kim, cur, { goals: goals('points', 'talent', 'competency', 'time'), today: '2026-11-27' });
    expect(JSON.stringify(roadmap)).toBe(before);
  });

  it('이미 800을 채운 학생: 졸업 포인트로 더 넣지 않는다', () => {
    const done = withStudent(kim, { extracurricularPoints: 800 });
    const r = optimizeRoadmapActivities(roadmapFor(done), done, cur, { goals: goals('points', 'time'), today: '2026-11-27' });
    expect(r.picks).toEqual([]);
    expect(r.optimal.reachTerm).toBe(done.completedTerms);
  });

  it('로드맵의 자격증 포인트를 먼저 센다', () => {
    const roadmap = roadmapFor(kim, [{ term: 6, items: [{ kind: 'external', name: '테스트 자격증', status: 'planned' }] }]);
    const without = optimizeRoadmapActivities(roadmap, kim, cur, { goals: goals('points', 'time'), today: '2026-11-27' });
    const withCert = optimizeRoadmapActivities(roadmap, kim, cur, { goals: goals('points', 'time'), today: '2026-11-27', externalPointsOf: (n) => (n === '테스트 자격증' ? 50 : null) });
    const sumPicks = (x: typeof without) => x.picks.reduce((a, p) => a + p.points, 0);
    expect(sumPicks(withCert)).toBeLessThanOrEqual(sumPicks(without) - 50 + 10);
    expect(withCert.optimal.certs).toBe(1);
  });

  it('휴학 판이면 휴학 중 활동은 계획하지 않았다고 알린다', () => {
    const roadmap = { ...buildInitialRoadmap('kim', kim), leaves: [{ afterTerm: 6, terms: 2, kind: 'general' as const }] };
    expect(optimizeRoadmapActivities(roadmap, kim, cur, { goals: goals('points'), today: '2026-11-27' }).leaveNote).toBe(true);
  });

  it('반영한 로드맵의 학기별 계획 포인트는 이월 규칙으로 다시 세어도 사라지는 포인트가 없다', () => {
    const roadmap = buildInitialRoadmap('park', park);
    const r = optimizeRoadmapActivities(roadmap, park, cur, { goals: goals('points', 'competency', 'time'), today: '2026-11-27' });
    const first = park.completedTerms + 1;
    const rows = recognizePoints(
      Array.from({ length: 8 - first + 1 }, (_, i) => ({ term: first + i, earned: plannedPoints(r.roadmap.terms.find((t) => t.term === first + i) ?? { term: 0, items: [] }) })),
      { perTermCap: 200, carryOverCap: 200, finalTermCap: 400, finalTermFrom: 8 },
      park.carryOverPoints,
    );
    expect(rows.slice(0, -1).every((x) => x.lost === 0)).toBe(true);
  });
});

describe('최적 조합 화면 값(optimizeViewModel)', () => {
  const roadmap = buildInitialRoadmap('kim', kim);
  it('지금 계획과 최적 조합의 회차·학기·인재인증 줄을 나란히 보여 준다', () => {
    const vm = buildOptimizeViewModel({ student: kim, roadmap, cur, goals: goals('points', 'talent', 'time'), today: '2026-11-27', cal: loadCalendar() });
    expect(vm.rows.map((r) => r.id)).toEqual(['sessions', 'programs', 'reach', 'talent', 'overlap']);
    expect(vm.picks.length).toBeGreaterThan(0);
    expect(vm.picks.every((p) => p.reason.length > 0)).toBe(true);
    expect(vm.competencies).toHaveLength(6);
    expect(vm.canApply).toBe(true);
  });
  it('목표를 하나도 고르지 않으면 계산하지 않고 안내만', () => {
    const vm = buildOptimizeViewModel({ student: kim, roadmap, cur, goals: goals(), today: '2026-11-27' });
    expect(vm.result).toBeNull();
    expect(vm.notes).toEqual([ko.optimize.noGoal]);
  });
  it('학사일정의 시험 기간을 달력 학기별로 꺼낸다', () => {
    const of = examPeriodsFrom(loadCalendar());
    expect(of({ year: 2026, semester: 2 })).toEqual([
      { from: '2026-10-19', to: '2026-10-24' },
      { from: '2026-12-07', to: '2026-12-19' },
    ]);
    expect(of({ year: 2030, semester: 1 })).toEqual([]);
  });
});
