// 맞춤 비교과: 프로그램 목록 검사, 추천 점수, 졸업 기준(800점)까지 학기별 계획, 로드맵에 넣기.
// 기대값은 programs.json(2026학년도 학교 목록 325개 + 트랙 홈페이지 상시 프로그램 11개)과 가상 학생으로 손으로 계산했다(docs/scenarios.md "맞춤 비교과").
import { describe, expect, it } from 'vitest';
import programsJson from '../src/data/extracurricular/programs.json';
import {
  ExProgramSchema,
  PROGRAM_TYPES,
  TARGET_SLACK,
  contextOf,
  gradeOf,
  isEligible,
  loadExCatalog,
  parseExCatalog,
  planPoints,
  rankPrograms,
  recognizePoints,
  termCap,
  weakestCompetencies,
  type FutureTerm,
} from '../src/lib/extracurricular';
import { GENERIC_ACTIVITY, addProgramToRoadmap, autoPlanActivities, checkRoadmap, draftPlan, recommendForRoadmap, semesterOf, type PlanItem, type Roadmap } from '../src/lib/roadmap';
import { buildActivitiesViewModel, unverifiedNotes } from '../src/features/extracurricular/viewModel';
import { cur, han, kim, lee, park, roadmapFor } from './fixtures';
import { sameData } from './baseline';

const catalog = loadExCatalog();
const RULES = { perTermCap: 200, carryOverCap: 200, finalTermCap: 400, finalTermFrom: 8 };
const activities = (r: Pick<Roadmap, 'terms'>, from: number) =>
  r.terms.filter((t) => t.term >= from).flatMap((t) => t.items.flatMap((i) => (i.kind === 'activity' ? [{ term: t.term, ...i }] : [])));
const sum = (xs: { points: number }[]) => xs.reduce((a, x) => a + x.points, 0);
/** 학교 목록의 프로그램 이름 → id(이름은 목록에 한 번만 나오는 것만 쓴다) */
const id = (name: string) => {
  const hits = catalog.programs.filter((p) => p.name === name);
  if (hits.length !== 1) throw new Error(`이름이 하나가 아니다: ${name}`);
  return hits[0].id;
};

// 테스트에 쓰는 학교 프로그램
const WORKSHOP = '2026학년도 2학기 기업경제분석/금융데이터분석 경제금융투자트랙 연합 학술워크샵';
const OPENING = '2026학년도 기업경제분석트랙/경제금융투자트랙 개강총회';
const ENGLISH_CAMP = '2026학년도 한성영어캠프';

describe('비교과 프로그램 목록', () => {
  it('학교가 정한 유형 7가지와 핵심역량 6가지를 쓰고, 2026학년도 학교 목록 325개와 트랙 상시 프로그램 11개가 들어 있다', () => {
    expect(PROGRAM_TYPES).toHaveLength(7);
    expect(catalog.competencies.map((c) => c.name)).toEqual(['창의력', '융합능력', '자기관리 능력', '대인관계능력', '글로벌소통능력', '글로벌 시민의식']);
    expect(catalog.programs).toHaveLength(336);
    expect(catalog.programs.filter((p) => p.source)).toHaveLength(11);
    expect(catalog.programs.every((p) => /^p26-[0-9a-f]{8}(-\d)?$/.test(p.id) && p.department && p.area)).toBe(true);
    expect(programsJson._note).toContain('325개');
  });

  it.runIf(sameData)('모집 목록 33개 가운데 12개는 연간 목록과 이름이 맞아 신청 기간·주소가 붙는다', () => {
    expect(catalog.recruiting.items).toHaveLength(33);
    const linked = catalog.recruiting.items.filter((r) => r.programId);
    expect(linked).toHaveLength(12);
    const camp = catalog.byId.get(id(ENGLISH_CAMP))!;
    expect(camp).toMatchObject({
      applyPeriod: { from: '2026-11-25', to: '2026-12-07' },
      runPeriod: { from: '2026-12-21', to: '2027-01-05' },
      certified: false,
      url: 'https://hsportal.hansung.ac.kr/ko/program/all/view/14272',
      asOf: '2026-11-26',
      competencies: ['self-management', 'global-communication', 'global-citizenship'],
    });
    // 모집 목록에서 역량을 가져왔으니 역량 추정 표시가 없다
    expect(camp._unverified).toBeUndefined();
  });

  it('범위 포인트는 최솟값, 미정·상시 학기는 1·2학기로 두고 확인 필요', () => {
    expect(catalog.byId.get(id('2026학년도 학습컨설팅'))).toMatchObject({ points: 5, pointsNote: '5~40', repeatable: true });
    expect(catalog.byId.get(id('예비창업가 아카데미'))).toMatchObject({ offered: [1, 2], _unverified: ['competencies', 'offered'] });
    // 역량은 스마트자기관리시스템 값이라 추정 표시가 없고, 학년(신입생 → 1학년)만 확인 필요
    expect(catalog.byId.get(id('[인재인증] 2026 신입생 오리엔테이션'))).toMatchObject({ grades: { from: 1, to: 1 }, _unverified: ['grades'] });
  });

  it('없는 역량·단위를 가리키거나 id가 겹치면 읽지 않는다', () => {
    const base = programsJson.programs[0];
    const bad = (programs: unknown[]) => () => parseExCatalog({ ...programsJson, programs }, cur);
    expect(bad([{ ...base, competencies: ['leadership'] }])).toThrow(/역량 "leadership"/);
    expect(bad([{ ...base, units: ['track-nowhere'] }])).toThrow(/단위 "track-nowhere"/);
    expect(bad([base, base])).toThrow(/겹친다/);
    expect(bad([{ ...base, type: '동아리' }])).toThrow(/형식 오류/);
    // 모집 목록이 없는 프로그램을 가리키면 멈춘다
    const recruiting = { ...programsJson.recruiting, items: [{ ...programsJson.recruiting.items[0], programId: 'p26-00000000' }] };
    expect(() => parseExCatalog({ ...programsJson, recruiting }, cur)).toThrow(/programs에 없다/);
  });

  it('가상 학생의 역량별 포인트는 비교과 합계와 같고, 마친 프로그램은 목록에 있다', () => {
    for (const s of [kim, park, lee, han]) {
      const pts = s.competencyPoints ?? {};
      expect(Object.keys(pts).every((k) => catalog.competencies.some((c) => c.id === k)), s.name).toBe(true);
      expect(Object.values(pts).reduce((a, b) => a + b, 0), s.name).toBe(s.extracurricularPoints);
      expect(s.completedPrograms.filter((x) => !catalog.byId.has(x)), s.name).toEqual([]);
    }
  });
});

describe('맞춤 추천 점수', () => {
  const ctx = contextOf(kim, cur, catalog);

  it('가장 적게 쌓은 역량 두 개를 고른다(같으면 학교가 정한 순서)', () => {
    expect(weakestCompetencies(catalog, kim.competencyPoints)).toEqual(['global-citizenship', 'global-communication']);
    expect(weakestCompetencies(catalog, lee.competencyPoints)).toEqual(['global-communication', 'global-citizenship']);
    expect(weakestCompetencies(catalog, undefined)).toEqual([]);
  });

  it('김상상: 연합 학술워크샵 = 트랙 5 + 전공 키워드(경제분석, 기업, 금융, 투자) 최대 4 + 희망 직무(데이터, 금융, 분석) 3+1+1 = 14점으로 1위', () => {
    const [top] = rankPrograms(catalog, ctx);
    expect(top.program.name).toBe(WORKSHOP);
    expect(top.score).toBe(14);
    expect(top.reasons).toEqual([
      { kind: 'unit', unit: 'track-biz-econ' },
      { kind: 'keyword', keywords: ['경제분석', '기업', '금융', '투자'] },
      { kind: 'job', keywords: ['데이터', '금융', '분석'] },
    ]);
  });

  it('김상상 2~7위: 트랙 상시 프로그램 6개가 12점(트랙 5 + 키워드 2개 4 + 직무 3), 같은 점수면 포인트가 큰 순서, 그다음 목록 순서', () => {
    // 기업ㆍ경제분석트랙 학술세미나: 트랙 5 + 경제분석·기업 4 + 분석 3. 경제금융투자트랙 학술세미나: 트랙 5 + 금융·투자 4 + 금융 3
    expect(rankPrograms(catalog, ctx).slice(1, 8).map((r) => [r.program.name, r.score])).toEqual([
      ['기업ㆍ경제분석트랙 학술세미나', 12],
      ['경제금융투자트랙 학술세미나', 12],
      ['기업ㆍ경제분석트랙 워크샵', 12],
      ['경제금융투자트랙 워크샵', 12],
      ['기업ㆍ경제분석트랙 취업특강', 12],
      ['경제금융투자트랙 취업특강', 12],
      // 금융수학: 금융 키워드 2 + 직무 3 + 스마트자기관리시스템 역량(6개 모두)에 부족한 두 역량 4
      ['2026년도 2학기 금융수학', 9],
    ]);
  });

  it('부족한 역량 두 개를 함께 채우는 프로그램은 4점(한성영어캠프)', () => {
    const camp = rankPrograms(catalog, ctx).find((r) => r.program.name === ENGLISH_CAMP);
    expect(camp?.score).toBe(4);
    expect(camp?.reasons).toEqual([{ kind: 'competency', competencies: ['global-citizenship', 'global-communication'] }]);
  });

  it('이미 마친 프로그램은 빼고, 다시 해도 되는 프로그램(상담·검사, 학습컨설팅)은 남긴다', () => {
    const ids = rankPrograms(catalog, ctx).map((r) => r.program.id);
    expect(ids).not.toContain(id(OPENING));
    expect(ids).not.toContain(id('기업·금융 리서치 경진 대회'));
    expect(ids).toContain(id('2026 전공트랙 진로 설명회'));
    const hanIds = rankPrograms(catalog, contextOf(han, cur, catalog)).map((r) => r.program.id);
    expect(hanIds).toContain(id('2026학년도 학습컨설팅'));
    expect(hanIds).not.toContain(id('2026학년도 컴퓨터공학부 코딩라운지'));
  });

  it('포인트가 0인 프로그램과 외국인 유학생 대상 프로그램은 추천하지 않는다', () => {
    const ranked = rankPrograms(catalog, ctx);
    expect(ranked.some((r) => r.program.points === 0 || r.program.international)).toBe(false);
    expect(catalog.programs.filter((p) => p.international).length).toBeGreaterThan(0);
  });

  it('같은 입력이면 같은 순서', () => {
    expect(rankPrograms(catalog, ctx).map((r) => r.program.id)).toEqual(rankPrograms(catalog, contextOf(kim, cur, catalog)).map((r) => r.program.id));
  });

  it('박보안(융합보안학과): 1위 융합보안학과·사이버보안트랙 코딩캠프 7점(학과 5 + 보안 2), 마친 융합보안학과 워크숍은 빠지고 2·3위는 글로벌 두 역량(4점, 100점짜리 목록 순서)', () => {
    const ranked = rankPrograms(catalog, contextOf(park, cur, catalog));
    expect(ranked.slice(0, 3).map((r) => [r.program.name, r.score])).toEqual([
      ['2026학년도 융합보안학과·사이버보안트랙 코딩캠프', 7],
      ['2026 Open Activity', 4],
      ['2026년 K-Move스쿨', 4],
    ]);
    expect(ranked.map((r) => r.program.id)).not.toContain(id('2026학년도 융합보안학과 워크숍'));
  });

  it('학년과 열리는 학기가 맞아야 참여할 수 있다', () => {
    // 학교 목록에 같은 이름이 두 줄(학기 중 100점, 방학 50점) 있다. 학기 중 것: 고학년(3~4학년), 1·2학기
    const field = catalog.programs.find((p) => p.name === '2026년 한성현장실습(국내)' && p.points === 100)!;
    expect([isEligible(field, 1, 3), isEligible(field, 2, 4), isEligible(field, 2, 2)]).toEqual([true, true, false]);
    const math = catalog.byId.get(id('2026년도 2학기 금융수학'))!;
    expect([isEligible(math, 2, 3), isEligible(math, 1, 3)]).toEqual([true, false]);
    expect([1, 2, 3, 8, 10].map(gradeOf)).toEqual([1, 1, 2, 4, 4]);
  });
});

describe('졸업 기준까지 학기별 계획(planPoints)', () => {
  const prog = (pid: string, points: number, offered: (1 | 2)[], repeatable = false) =>
    ({ program: ExProgramSchema.parse({ id: pid, name: pid, type: '봉사', competencies: ['creativity'], points, offered, repeatable }), score: 1, reasons: [] });
  const ranked = [prog('a', 60, [1]), prog('b', 50, [1, 2], true), prog('c', 100, [2])];
  const terms: FutureTerm[] = [
    { term: 3, semester: 1, grade: 2, planned: 0, programIds: [] },
    { term: 4, semester: 2, grade: 2, planned: 150, programIds: [] },
  ];

  it('학기 목표(남은 200점 ÷ 2학기 = 100점)를 넘지 않게 넣고, 한도 200점을 지키고, 다시 해도 되는 프로그램은 마지막에만 다시 넣는다', () => {
    const plan = planPoints(ranked, terms, 200, 200);
    // 3학기: a 60 + b 50 = 110(목표 100 + 10 안). 4학기: 이미 150점이라 c(100)는 한도를 넘고, b를 한 번 더 넣어 200점.
    expect(plan.picks).toEqual([
      { term: 3, programId: 'a', points: 60 },
      { term: 3, programId: 'b', points: 50 },
      { term: 4, programId: 'b', points: 50 },
    ]);
    expect(plan.left).toBe(40);
  });

  it('학기마다 한도가 다르면(8학기 400) 그 학기 한도까지 넣는다', () => {
    // 8학기: 이미 150점. 한도 400이라 c 100을 넣을 수 있다(200 한도였다면 못 넣음). 남은 100 → c 하나로 끝.
    const t8: FutureTerm[] = [{ term: 8, semester: 2, grade: 4, planned: 150, programIds: [] }];
    expect(planPoints([prog('c', 100, [2])], t8, 100, (t) => termCap(RULES, t)).picks).toEqual([{ term: 8, programId: 'c', points: 100 }]);
    expect(planPoints([prog('c', 100, [2])], t8, 100, 200).picks).toEqual([]);
  });

  it('남은 포인트를 10점보다 많이 넘기는 프로그램은 건너뛰고 작은 프로그램으로 채운다', () => {
    // 남은 30점: a(60)는 30점을 넘겨 건너뛰고, b(50)도 20점 넘겨 건너뜀, d(30)를 넣는다.
    const plan = planPoints([prog('a', 60, [1]), prog('b', 50, [1]), prog('d', 30, [1])], [terms[0]], 30, 200);
    expect(plan.picks).toEqual([{ term: 3, programId: 'd', points: 30 }]);
  });

  it('채울 포인트가 없으면 아무것도 넣지 않는다', () => {
    expect(planPoints(ranked, terms, 0, 200)).toEqual({ picks: [], left: 0 });
  });
});

describe('로드맵 초안의 비교과는 맞춤 프로그램으로 채운다', () => {
  for (const s of [kim, park, lee, han]) {
    it(`${s.name}: 남은 포인트를 열리는 학기·학년에 맞춰 학기 한도(8학기 차부터 400) 안에서 채운다`, () => {
      const first = s.completedTerms + 1;
      const acts = activities(draftPlan(s, cur), first);
      // 지난 학기에서 넘어온 포인트(한다온 40점)는 첫 학기 인정분에 먼저 들어가므로 그만큼 덜 채운다.
      const need = 800 - s.extracurricularPoints - s.carryOverPoints;
      expect(acts.every((a) => a.programId && a.name !== GENERIC_ACTIVITY)).toBe(true);
      for (const a of acts) {
        const p = catalog.byId.get(a.programId!)!;
        expect(isEligible(p, semesterOf(s, a.term), gradeOf(a.term)), `${a.name} ${a.term}`).toBe(true);
        expect(p.international, a.name).toBe(false);
      }
      for (const term of new Set(acts.map((a) => a.term))) expect(sum(acts.filter((a) => a.term === term)) + (term === first ? s.carryOverPoints : 0)).toBeLessThanOrEqual(termCap(RULES, term));
      expect(sum(acts)).toBeGreaterThanOrEqual(need);
      expect(sum(acts) - need).toBeLessThanOrEqual(TARGET_SLACK);
      expect(new Set(acts.map((a) => a.programId)).size).toBe(acts.length);
    });
  }

  it('김상상 초안(손 계산): 3학년 2학기 100 · 4학년 1학기 100 · 4학년 2학기 80 = 280점', () => {
    // 학기 목표: 280 ÷ 3 → 100(10점 올림), 남은 180 ÷ 2 → 90, 남은 80 ÷ 1 → 80. 목표 + 10을 넘기는 프로그램은 건너뛴다.
    // 3학년 2학기: 워크샵 20 + 트랙 상시 6개(15+15+10+10+5+5) = 80, 금융수학 50은 130 > 110이라 건너뜀, 리서치 본선 참관 20 → 100
    // 4학년 1학기: 경제학과 관련트랙 MT 20, Open Activity 100은 120 > 100이라 건너뜀, Group Speak 60 → 80, English Corner 20 → 100
    // 4학년 2학기: 금융수학 50 + 글로벌 동행프로젝트 30 = 80
    const acts = activities(draftPlan(kim, cur), 6);
    const byTerm = (t: number) => acts.filter((a) => a.term === t).map((a) => `${a.name} ${a.points}`);
    expect(byTerm(6)).toEqual([
      `${WORKSHOP} 20`,
      '기업ㆍ경제분석트랙 학술세미나 15',
      '경제금융투자트랙 학술세미나 15',
      '기업ㆍ경제분석트랙 워크샵 10',
      '경제금융투자트랙 워크샵 10',
      '기업ㆍ경제분석트랙 취업특강 5',
      '경제금융투자트랙 취업특강 5',
      '기업·금융투자 리서치 경진대회 본선 참관 20',
    ]);
    expect(byTerm(7)).toEqual(['2026 경제학과 관련트랙 MT 20', '2026 Group Speak 60', '2026 English Corner 20']);
    expect(byTerm(8)).toEqual(['2026년도 2학기 금융수학 50', '2026년 글로벌 동행프로젝트 30']);
  });
});

describe('로드맵에 맞춤 비교과 반영', () => {
  const first = kim.completedTerms + 1;
  const draft = roadmapFor(kim, draftPlan(kim, cur).terms);
  const own: PlanItem = { kind: 'activity', name: '교외 봉사(직접 입력)', points: 30, status: 'planned' };
  const enrolled: PlanItem = { kind: 'activity', name: '신청한 특강', points: 20, status: 'enrolled' };
  const bare = roadmapFor(kim, [
    { term: 6, items: [{ kind: 'activity', name: GENERIC_ACTIVITY, points: 100, status: 'planned' }, enrolled] },
    { term: 7, items: [own] },
  ]);

  it('채우기(fill): 직접 넣은 비교과는 두고, 정하지 않은 칸을 프로그램으로 바꿔 800점을 채운다', () => {
    const r = autoPlanActivities(bare, kim, cur, 'fill');
    const acts = activities(r, first);
    expect(acts.some((a) => a.name === own.name)).toBe(true);
    expect(acts.some((a) => a.name === enrolled.name)).toBe(true);
    expect(acts.some((a) => a.name === GENERIC_ACTIVITY)).toBe(false);
    expect(checkRoadmap(kim, r, cur).shortfall?.points).toBe(0);
  });

  it('다시 짜기(replace): 계획함 상태의 비교과를 비우고 다시 짠다(신청한 것은 둔다)', () => {
    const r = autoPlanActivities(bare, kim, cur, 'replace');
    const acts = activities(r, first);
    expect(acts.some((a) => a.name === own.name)).toBe(false);
    expect(acts.some((a) => a.name === enrolled.name)).toBe(true);
    expect(checkRoadmap(kim, r, cur).shortfall?.points).toBe(0);
  });

  it('프로그램 하나 넣기: 열리는 가장 이른 학기에 넣는다(1학기에만 열리면 4학년 1학기)', () => {
    const res = addProgramToRoadmap(bare, kim, cur, id('한국은행 경제통계지표 해설강좌'));
    expect(res.ok && res.term).toBe(7);
  });

  it('프로그램 하나 넣기: 한도를 넘겨도 넘는 포인트가 다음 학기에 모두 인정되면 그 학기에 넣는다(이월)', () => {
    // 초안 3학년 2학기 100점 + 직접 넣은 10점 = 110점, 여기에 사회봉사단 H.U.V 100점 = 210점 → 200점 인정, 10점은 4학년 1학기(100점)로 넘어가 110점
    const more = roadmapFor(kim, draft.terms.map((t) => (t.term === 6 ? { ...t, items: [...t.items, { kind: 'activity' as const, name: '교외 봉사(직접 입력)', points: 10, status: 'planned' as const }] } : t)));
    const res = addProgramToRoadmap(more, kim, cur, id('2026 사회봉사단 H.U.V'));
    if (!res.ok) throw new Error(res.reason);
    expect([res.term, res.carriedOut]).toEqual([6, 10]);
    const after = checkRoadmap(kim, res.roadmap, cur);
    expect(after.terms.find((t) => t.term === 7)).toMatchObject({ carriedIn: 10, recognized: 110 });
    expect(after.problems.some((p) => p.kind === 'over-point-cap')).toBe(false);
  });

  it('프로그램 하나 넣기: 같은 학기의 정하지 않은 칸은 넣은 만큼 줄인다', () => {
    const res = addProgramToRoadmap(bare, kim, cur, id('2026년도 2학기 금융수학'));
    if (!res.ok) throw new Error(res.reason);
    const t6 = res.roadmap.terms.find((t) => t.term === 6)!.items;
    expect(t6).toContainEqual({ kind: 'activity', name: GENERIC_ACTIVITY, points: 50, status: 'planned' });
    expect(t6).toContainEqual({ kind: 'activity', name: '2026년도 2학기 금융수학', points: 50, programId: id('2026년도 2학기 금융수학'), status: 'planned' });
  });

  it('이미 계획했거나 마친 프로그램, 넣을 학기가 없는 프로그램은 넣지 않는다(8학기 한도는 400)', () => {
    expect(addProgramToRoadmap(draft, kim, cur, id(WORKSHOP))).toEqual({ ok: false, reason: 'already' });
    expect(addProgramToRoadmap(draft, kim, cur, id(OPENING))).toEqual({ ok: false, reason: 'already' });
    expect(addProgramToRoadmap(draft, kim, cur, 'nothing')).toEqual({ ok: false, reason: 'unknown' });
    const full = roadmapFor(kim, [
      { term: 6, items: [{ kind: 'activity', name: '가득', points: 200, status: 'planned' }] },
      { term: 7, items: [{ kind: 'activity', name: '가득', points: 200, status: 'planned' }] },
      { term: 8, items: [{ kind: 'activity', name: '가득', points: 400, status: 'planned' }] },
    ]);
    expect(addProgramToRoadmap(full, kim, cur, id(ENGLISH_CAMP))).toEqual({ ok: false, reason: 'no-term' });
  });

  it('추천 목록: 다섯 개, 남은 학기에 참여할 수 있는 것만, 부족한 역량을 채우는 프로그램을 하나 넣는다', () => {
    const recs = recommendForRoadmap(draft, kim, cur);
    expect(recs).toHaveLength(5);
    expect(recs[0].program.name).toBe(WORKSHOP);
    expect(recs[0].inRoadmap).toBe(true);
    // 앞 네 개(워크샵, 트랙 상시 세 개)에 부족한 역량이 없다. 다섯째 자리는 부족한 역량을 채우는 것 가운데 점수가 가장 높은 금융수학(9점)
    expect(recs[4].program.name).toBe('2026년도 2학기 금융수학');
    expect(recs[4].reasons.some((r) => r.kind === 'competency')).toBe(true);
    expect(recs.every((r) => r.firstTerm >= first && r.program.grades.to >= gradeOf(r.firstTerm))).toBe(true);
  });
});

describe('비교과와 역량 화면 값', () => {
  const draft = roadmapFor(kim, draftPlan(kim, cur).terms);

  it('추천 카드: 이름, 유형·포인트·학기, 이유 문장, 참여 시작 학기, 운영부서, 확인 필요', () => {
    const vm = buildActivitiesViewModel(kim, draft, cur);
    // 역량 칩(D-011)은 따로 확인한다: 프로그램의 역량 id 순서 그대로, 이름은 역량 목록의 이름
    const { competencyTags, ...card } = vm.recommendations[0];
    const program = catalog.byId.get(id(WORKSHOP))!;
    expect(competencyTags.map((t) => t.id)).toEqual(program.competencies);
    expect(competencyTags.map((t) => t.name)).toEqual(program.competencies.map((c) => catalog.competencies.find((x) => x.id === c)!.name));
    expect(card).toEqual({
      id: id(WORKSHOP),
      name: WORKSHOP,
      meta: '특강ㆍ워크숍 · 20점 · 2학기',
      reasons: ['기업ㆍ경제분석트랙과 이어진 프로그램이에요', '경제분석·기업·금융·투자 키워드가 내 전공과 겹쳐요', '희망 직무와 맞아요(데이터·금융·분석)'],
      when: '3학년 2학기부터 참여할 수 있어요',
      inRoadmap: true,
      // 역량은 스마트자기관리시스템의 2025학년도 같은 프로그램 값이라 확인 필요가 없고, 작은 글씨로 기준을 알린다
      unverified: [],
      department: '미래융합사회과학대학',
      competenciesNote: '핵심역량은 2025학년도 운영분 기준이에요',
    });
    const weakPick = vm.recommendations.find((r) => r.reasons.some((t) => t.startsWith('가장 적게')));
    expect(weakPick?.reasons).toContain('가장 적게 쌓은 글로벌 시민의식·글로벌소통능력을 채워요');
    // 금융수학도 2025학년도 같은 프로그램의 역량이라 확인 필요는 없고 기준 안내가 붙는다
    expect(weakPick).toMatchObject({ name: '2026년도 2학기 금융수학', unverified: [], competenciesNote: '핵심역량은 2025학년도 운영분 기준이에요' });
    // 트랙 홈페이지 상시 프로그램은 역량·유형·학기가 HDH가 정한 값이다
    const seminar = vm.recommendations.find((r) => r.name === '기업ㆍ경제분석트랙 학술세미나');
    expect(seminar?.unverified).toEqual(['역량은 HDH가 프로그램 이름으로 추정했어요', '유형은 HDH가 트랙 홈페이지 설명으로 정했어요', '개설 학기 미정이라 1·2학기로 두었어요']);
  });

  it('범위 포인트는 범위로 보이고, 계획에는 최솟값이 들어간다고 알린다', () => {
    const consult = catalog.byId.get(id('2026학년도 학습컨설팅'))!;
    expect(unverifiedNotes(consult)).toEqual(['포인트는 5~40점이라 계획에는 가장 적은 값으로 넣어요']);
  });

  it('역량별 활동: 학교가 정한 순서, 가장 적은 두 역량 표시', () => {
    const vm = buildActivitiesViewModel(kim, draft, cur);
    expect(vm.competencies.map((c) => `${c.name} ${c.points}${c.weak ? '!' : ''}`)).toEqual(['창의력 140', '융합능력 120', '자기관리 능력 110', '대인관계능력 90', '글로벌소통능력 40!', '글로벌 시민의식 20!']);
    expect(vm.weakNote).toBe('글로벌소통능력, 글로벌 시민의식 활동이 가장 적어요');
    expect(vm.competencyMax).toBe(140);
  });

  it('학기별 계획: 초안이면 다 채워져 있고 다시 짜기만 보인다. 4학년 2학기는 한도 400, 졸업예정자 마감 1월 10일', () => {
    const vm = buildActivitiesViewModel(kim, draft, cur);
    expect(vm.plan.terms.map((t) => `${t.label} ${t.recognized}/${t.cap}`)).toEqual(['3학년 2학기 100/200', '4학년 1학기 100/200', '4학년 2학기 80/400']);
    expect(vm.plan.shortfall).toBe(0);
    expect(vm.plan.status).toBe('계획대로 하면 4학년 2학기까지 800점이 돼요');
    expect(vm.plan.terms.at(-1)?.cumulative).toBe(800);
    expect(vm.plan.action).toBe('replace');
    expect(vm.plan.deadline).toBe('4학년 2학기 졸업이면 비교과는 1월 10일까지 인정');
  });

  it('학기별 계획: 모자라거나 정하지 않은 칸이 있으면 채우기를 먼저 권한다', () => {
    const empty = roadmapFor(kim, draft.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'activity') })));
    const vm = buildActivitiesViewModel(kim, empty, cur);
    expect(vm.plan.status).toBe('계획대로 해도 280점이 모자라요');
    expect([vm.plan.action, vm.plan.tone]).toEqual(['fill', 'warn']);
    const generic = roadmapFor(kim, [{ term: 6, items: [{ kind: 'activity', name: GENERIC_ACTIVITY, points: 200, status: 'planned' }] }, { term: 7, items: [{ kind: 'activity', name: GENERIC_ACTIVITY, points: 80, status: 'planned' }] }]);
    expect(buildActivitiesViewModel(kim, generic, cur).plan.status).toBe('프로그램을 아직 정하지 않은 280점이 있어요');
  });

  it('이월 규정(8학기 차 400 포함)과 학교 목록 기준을 함께 보인다', () => {
    const vm = buildActivitiesViewModel(kim, draft, cur);
    expect(vm.notes[0]).toBe('한 학기에 200점까지 인정돼요(8학기 차·졸업 학기와 초과학기는 400점까지). 한도를 넘기면 넘는 포인트는 200점까지 다음 학기로 넘어가고 나머지는 사라져요(휴학이면 복학 학기로)');
    expect(vm.notes[1]).toBe('2026학년도 비교과 목록(2026.11.26) · 신청은 스마트자기관리시스템');
  });
});

describe('비교과 이월 규정(학교 FAQ 예시)', () => {
  const rules = { perTermCap: 200, carryOverCap: 200 };
  const rules400 = RULES;

  it('3학년 1학기 500점 → 200점 인정, 200점 이월, 100점 소멸 / 3학년 2학기 300점 → 넘어온 200점이 먼저 인정, 200점 이월, 100점 소멸', () => {
    const [t5, t6, t7] = recognizePoints([{ term: 5, earned: 500 }, { term: 6, earned: 300 }, { term: 7, earned: 0 }], rules);
    expect(t5).toMatchObject({ recognized: 200, carriedOut: 200, lost: 100 });
    expect(t6).toMatchObject({ carriedIn: 200, recognized: 200, carriedOut: 200, lost: 100 });
    expect(t7).toMatchObject({ carriedIn: 200, recognized: 200, carriedOut: 0, lost: 0 });
  });

  it('넘어온 포인트가 그 학기 한도를 먼저 채우고, 남는 자리만큼만 그 학기 활동이 인정된다', () => {
    const [, t2] = recognizePoints([{ term: 1, earned: 260 }, { term: 2, earned: 180 }, { term: 3, earned: 0 }], rules);
    expect(t2).toMatchObject({ carriedIn: 60, recognized: 200, carriedOut: 40, lost: 0 });
  });

  it('마지막 학기에서 넘길 포인트는 받을 학기가 없어 사라진다', () => {
    const [last] = recognizePoints([{ term: 8, earned: 250 }], rules);
    expect(last).toMatchObject({ recognized: 200, carriedOut: 0, lost: 50, noNextTerm: 50 });
  });

  it('지난 학기에 넘겨 둔 포인트(학생 기록)는 다음 학기 인정분에 들어간다', () => {
    const [first] = recognizePoints([{ term: 6, earned: 180 }, { term: 7, earned: 0 }], rules, 40);
    expect(first).toMatchObject({ carriedIn: 40, recognized: 200, carriedOut: 20 });
  });

  // 8학기 차(졸업 학기)·수료생·초과학기생은 학기당 400포인트(비교과_포인트_규정_2026.md 2). 아래 값은 손으로 계산했다.

  it('8학기 차: 350점이면 한도 400이라 모두 인정된다(7학기에는 200까지)', () => {
    const [t7, t8] = recognizePoints([{ term: 7, earned: 350 }, { term: 8, earned: 350 }], rules400);
    // 7학기: 200 인정, 150 이월 / 8학기: 넘어온 150 + 그 학기 250(한도 400 - 150) 인정 = 400, 100은 받을 학기가 없어 사라짐
    expect(t7).toMatchObject({ recognized: 200, carriedOut: 150, lost: 0 });
    expect(t8).toMatchObject({ carriedIn: 150, recognized: 400, carriedOut: 0, lost: 100, noNextTerm: 100 });
  });

  it('8학기 차: 7학기에 600점이면 200 이월(200 소멸), 8학기 300점이면 넘어온 200 + 200 = 400 인정, 100 소멸', () => {
    const [t7, t8] = recognizePoints([{ term: 7, earned: 600 }, { term: 8, earned: 300 }], rules400);
    expect(t7).toMatchObject({ recognized: 200, carriedOut: 200, lost: 200 });
    expect(t8).toMatchObject({ carriedIn: 200, recognized: 400, lost: 100, noNextTerm: 100 });
  });

  it('초과학기(9학기)도 400까지: 8학기 450점이면 400 인정, 50 이월 → 9학기 50 인정', () => {
    const [t8, t9] = recognizePoints([{ term: 8, earned: 450 }, { term: 9, earned: 0 }], rules400);
    expect(t8).toMatchObject({ recognized: 400, carriedOut: 50, lost: 0 });
    expect(t9).toMatchObject({ carriedIn: 50, recognized: 50 });
    expect([7, 8, 9].map((t) => termCap(rules400, t))).toEqual([200, 400, 400]);
    expect(termCap({ perTermCap: 200, carryOverCap: 200 }, 8)).toBe(200);
  });

  it('이월 한도가 0이면(규칙에 없으면) 넘는 포인트는 모두 사라진다', () => {
    const [t1] = recognizePoints([{ term: 1, earned: 250 }, { term: 2, earned: 0 }], { perTermCap: 200, carryOverCap: 0 });
    expect(t1).toMatchObject({ recognized: 200, carriedOut: 0, lost: 50 });
  });

  it('로드맵 점검: 한 학기 450점이면 200점 인정, 200점 이월, 50점은 사라진다고 알린다', () => {
    const check = checkRoadmap(kim, roadmapFor(kim, [{ term: 6, items: [{ kind: 'activity', name: '대회 여러 개', points: 450, status: 'planned' }] }]), cur);
    expect(check.problems).toContainEqual({ kind: 'over-point-cap', term: 6, points: 450, cap: 200, carried: 200, lost: 50, noNextTerm: false });
  });

  it('로드맵 점검: 마지막 학기(4학년 2학기, 한도 400)에 넘긴 포인트는 받을 학기가 없다고 알린다', () => {
    // 460점 → 400점 인정, 넘는 60점은 받을 학기가 없어 사라짐(예전 200 한도였다면 260점도 문제였지만 이제는 아님)
    const check = checkRoadmap(kim, roadmapFor(kim, [{ term: 8, items: [{ kind: 'activity', name: '몰아서 하기', points: 460, status: 'planned' }] }]), cur);
    expect(check.problems).toContainEqual({ kind: 'over-point-cap', term: 8, points: 460, cap: 400, carried: 0, lost: 60, noNextTerm: true });
    const ok = checkRoadmap(kim, roadmapFor(kim, [{ term: 8, items: [{ kind: 'activity', name: '몰아서 하기', points: 260, status: 'planned' }] }]), cur);
    expect(ok.problems.some((p) => p.kind === 'over-point-cap')).toBe(false);
  });

  it('한다온: 지난 학기에 넘긴 40점이 3학년 2학기 인정분에 먼저 들어가고, 화면에 안내한다', () => {
    const draft = roadmapFor(han, draftPlan(han, cur).terms);
    const check = checkRoadmap(han, draft, cur);
    const t6 = check.terms.find((t) => t.term === 6)!;
    expect(t6.carriedIn).toBe(40);
    expect(t6.recognized).toBe(Math.min(200, t6.points + 40));
    expect(check.shortfall?.points).toBe(0);
    const vm = buildActivitiesViewModel(han, draft, cur, catalog, check);
    // AE-1: 넘어온 40점은 이번 학기 포인트로 졸업 인정에 든다(430 + 40 = 470, 330 남음). "다음 학기에"는 이번 학기에 한도를 넘길 때만
    expect(vm.earned).toBe(470);
    expect(vm.remaining).toBe(330);
    expect(vm.pendingCarry).toBe(t6.carriedOut > 0 ? `+${t6.carriedOut}점은 다음 학기에 들어가요` : null);
    expect(vm.plan.terms[0].notes).toContain('지난 학기에서 넘어온 40점 포함');
  });
});
