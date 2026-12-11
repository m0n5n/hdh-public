// 진로 로드맵의 계산 규칙: 초안 만들기, 규칙 점검, 달성률, 공개 로드맵 가져오기.
// 선수과목·개설 학기·다른 전공 과목 같은 규칙을 모두 보려고 예시 교육과정(tests/sample)으로 확인한다. 실제 과목표의 시나리오는 tests/scenarios.test.ts에 있다.
import { describe, expect, it } from 'vitest';
import { adoptRoadmap, checkRoadmap, courseOptions, draftPlan, earliestTermFor, roadmapProgress, searchShared, semesterOf, withCourse, type PlanTerm } from '../src/lib/roadmap';
import { cur, kim, lee, park, roadmapFor, shared } from './sample';

const courses = (terms: PlanTerm[]) => terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
const termOf = (terms: PlanTerm[], code: string) => terms.find((t) => t.items.some((i) => i.kind === 'course' && i.code === code))?.term;

describe('학기 순번', () => {
  it('1학년 1학기 입학이면 홀수 학기가 1학기', () => {
    expect([1, 2, 3, 6].map((t) => semesterOf(kim, t))).toEqual([1, 2, 1, 2]);
  });
  it('2학기에 다니기 시작했으면 홀수 학기가 2학기', () => {
    expect([1, 2].map((t) => semesterOf({ entrySemester: 2 }, t))).toEqual([2, 1]);
  });
});

describe('로드맵 초안(김상상)', () => {
  const draft = draftPlan(kim, cur);
  const check = checkRoadmap(kim, roadmapFor(kim, draft.terms), cur);

  it('남은 학기(3학년 2학기~4학년 2학기)에 넣고, 계획을 마치면 졸업요건을 모두 채운다', () => {
    expect(draft.terms.map((t) => t.term)).toEqual([6, 7, 8]);
    expect(draft.unplaced).toEqual([]);
    expect(check.problems).toEqual([]);
    expect(check.complete).toBe(true);
    expect(check.graduationLabel).toBe('4학년 2학기');
  });

  it('학기당 18학점과 학기당 비교과 200점을 넘지 않는다', () => {
    for (const t of check.terms) {
      expect(t.credits).toBeLessThanOrEqual(18);
      expect(t.points).toBeLessThanOrEqual(200);
    }
    // 남은 280점을 맞춤 프로그램으로 채운다. 프로그램마다 포인트가 정해져 있어 조금 넘을 수 있다(학기 목표 +10점까지).
    const planned = check.terms.reduce((s, t) => s + t.points, 0);
    expect(planned).toBeGreaterThanOrEqual(280);
    expect(planned).toBeLessThanOrEqual(280 + 10);
    expect(check.shortfall?.points).toBe(0);
  });

  it('먼저 들어야 하는 과목을 앞 학기에 둔다(계량경제학 → 캡스톤디자인)', () => {
    expect(termOf(draft.terms, 'EC305')!).toBeLessThan(termOf(draft.terms, 'EC490')!);
    expect(termOf(draft.terms, 'EF305')!).toBeLessThan(termOf(draft.terms, 'EF330')!);
  });

  it('과목은 열리는 학기에만 넣는다', () => {
    for (const t of draft.terms) {
      for (const code of courses([t])) expect(cur.catalog.get(code)!.offered, code).toContain(semesterOf(kim, t.term));
    }
  });
});

describe('로드맵 초안: 다른 조합과 다른 학생', () => {
  it('빅데이터트랙을 부전공으로 더하면 5학년 1학기까지 걸린다', () => {
    expect(draftPlan(kim, cur, { combination: { additions: [{ type: 'minor', unit: 'track-bigdata' }] } }).graduationTerm).toBe(9);
  });

  it('신입생(이새로이)은 2학기부터 4학년 2학기까지 전 학기를 채운다', () => {
    const draft = draftPlan(lee, cur);
    expect(draft.terms.map((t) => t.term)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(checkRoadmap(lee, roadmapFor(lee, draft.terms), cur).complete).toBe(true);
  });

  it('학과 소속 학생(박보안)도 남은 학기 안에 끝난다', () => {
    const draft = draftPlan(park, cur);
    expect(draft.graduationTerm).toBe(8);
    expect(checkRoadmap(park, roadmapFor(park, draft.terms), cur).complete).toBe(true);
  });
});

describe('로드맵 점검: 문제를 찾아 알려 준다', () => {
  const plan: PlanTerm[] = [
    { term: 5, items: [{ kind: 'course', code: 'EC310', area: 'primary', status: 'planned' }] },
    {
      term: 6,
      items: [
        { kind: 'course', code: 'EF320', area: 'secondary', status: 'planned' },
        { kind: 'course', code: 'EC490', area: 'primary', status: 'planned' },
        { kind: 'course', code: 'EC201', area: 'primary', status: 'planned' },
        { kind: 'course', code: 'BD305', area: 'secondary', status: 'planned' },
        { kind: 'credits', area: 'free', credits: 12 },
        { kind: 'activity', name: '공모전', points: 250, status: 'planned' },
      ],
    },
    { term: 7, items: [{ kind: 'course', code: 'EC490', area: 'primary', status: 'planned' }] },
  ];
  const check = checkRoadmap(kim, roadmapFor(kim, plan), cur);
  const kinds = check.problems.map((p) => `${p.kind}:${'code' in p ? p.code : p.term}`);

  it('지난 학기에 계획했지만 듣지 않은 과목', () => expect(kinds).toContain('missed:EC310'));
  it('그 학기에 열리지 않는 과목', () => expect(kinds).toContain('not-offered:EF320'));
  it('먼저 들어야 하는 과목이 없는 과목', () => expect(check.problems).toContainEqual({ kind: 'prerequisite', term: 6, code: 'EC490', requires: 'EC305' }));
  it('이미 들은 과목', () => expect(kinds).toContain('already-passed:EC201'));
  it('계획한 전공의 과목이 아닌 과목', () => expect(kinds).toContain('not-in-unit:BD305'));
  it('학기당 수강 한도 초과', () => expect(check.problems).toContainEqual({ kind: 'over-credit-cap', term: 6, credits: 21, cap: 18 }));
  it('학기당 비교과 한도를 넘겨도 넘는 50점이 다음 학기로 넘어가 인정되면 문제가 아니다', () => {
    expect(check.problems.some((p) => p.kind === 'over-point-cap')).toBe(false);
    expect(check.terms.find((t) => t.term === 6)).toMatchObject({ points: 250, recognized: 200, carriedOut: 50 });
    expect(check.terms.find((t) => t.term === 7)).toMatchObject({ carriedIn: 50, recognized: 50 });
  });
  it('같은 과목을 두 번 계획', () => expect(kinds).toContain('duplicate:EC490'));
  it('문제가 있으면 완성으로 보지 않는다', () => expect(check.complete).toBe(false));

  it('지난 학기에 못 들은 과목을 뒤 학기에 다시 넣으면 중복이 아니다', () => {
    const replanned = checkRoadmap(kim, roadmapFor(kim, [
      { term: 5, items: [{ kind: 'course', code: 'EC320', area: 'primary', status: 'planned' }] },
      { term: 7, items: [{ kind: 'course', code: 'EC320', area: 'primary', status: 'planned' }] },
    ]), cur);
    expect(replanned.problems.map((p) => p.kind)).toEqual(['missed']);
  });

  it('만들 수 없는 조합이면 까닭을 돌려준다', () => {
    const bad = checkRoadmap(kim, roadmapFor(kim, [], { slots: { primary: 'track-biz-econ', secondary: 'track-biz-econ' } }), cur);
    expect(bad.combinationError).toMatch(/두 번/);
  });
});

describe('달성률', () => {
  it('지난 학기 계획 가운데 실제로 한 것과 이번 학기 진행을 센다', () => {
    const plan: PlanTerm[] = [
      { term: 5, items: [
        { kind: 'course', code: 'EC250', area: 'primary', status: 'planned' },
        { kind: 'course', code: 'EC310', area: 'primary', status: 'planned' },
        { kind: 'activity', name: '특강', points: 20, status: 'done' },
        { kind: 'activity', name: '캠프', points: 40, status: 'planned' },
      ] },
      { term: 6, items: [
        { kind: 'course', code: 'EC305', area: 'primary', status: 'enrolled' },
        { kind: 'course', code: 'EF305', area: 'secondary', status: 'planned' },
        { kind: 'activity', name: 'HSP 프로젝트', points: 100, status: 'done' },
        { kind: 'activity', name: '워크숍', points: 20, status: 'planned' },
      ] },
    ];
    const p = roadmapProgress(kim, roadmapFor(kim, plan), cur);
    expect(p.kept).toEqual({ done: 2, total: 4, percent: 50 });
    expect(p.thisTermCourses).toEqual({ done: 1, total: 2, percent: 50 });
    expect(p.thisTermPoints).toEqual({ done: 100, total: 120, percent: 83 });
    expect(p.credits).toEqual({ done: 85, total: 130, percent: 65 });
  });
});

describe('학기에 넣을 수 있는 과목 목록', () => {
  const groups = courseOptions(kim, roadmapFor(kim), 6, cur);
  const codes = groups.flatMap((g) => g.options.map((o) => o.code));
  it('2학기에 열리지 않는 과목과 이미 들은 과목은 빼고 보여 준다', () => {
    expect(codes).toContain('EC305');
    expect(codes).not.toContain('EF320');
    expect(codes).not.toContain('EC201');
  });
  it('먼저 들어야 하는 과목이 남은 과목은 표시한다', () => {
    const capstone = groups.flatMap((g) => g.options).find((o) => o.code === 'EC490')!;
    expect(capstone.blockedBy).toEqual(['EC305']);
  });
});

describe('공개 로드맵', () => {

  it('검색어와 전공으로 찾는다', () => {
    expect(searchShared(shared, { text: '금융' }, cur).map((r) => r.id)).toEqual(['shared-alumni-findata']);
    expect(searchShared(shared, { unit: 'track-bigdata' }).map((r) => r.id)).toEqual(['shared-student-bigdata']);
    expect(searchShared(shared, {})[0].id).toBe('shared-alumni-findata');
  });

  it('선배 로드맵을 가져오면 이미 들은 과목은 빼고 남은 학기에 다시 넣는다', () => {
    const { roadmap, courses: c } = adoptRoadmap(shared[0], kim, cur, 'r-new');
    expect(c.alreadyPassed).toContain('EC201');
    expect(c.kept).toEqual(expect.arrayContaining(['EC305', 'EF305', 'EC490']));
    expect(c.dropped).toEqual([]);
    expect(roadmap.origin).toMatchObject({ type: 'self', importedFrom: 'shared-alumni-findata' });
    expect(roadmap.representative).toBe(false);
    expect(Math.min(...roadmap.terms.map((t) => t.term))).toBe(6);
    expect(checkRoadmap(kim, roadmap, cur).complete).toBe(true);
  });

  it('신입생이 가져와도 졸업요건과 비교과 기준을 채우는 계획이 된다', () => {
    const { roadmap } = adoptRoadmap(shared[0], lee, cur, 'r-lee');
    const check = checkRoadmap(lee, roadmap, cur);
    expect(check.complete).toBe(true);
    expect(check.graduationLabel).toBe('4학년 2학기');
  });
});

describe('과목을 알맞은 학기에 넣기(이수 현황판의 "로드맵에 넣기")', () => {
  const course = (code: string, area: 'primary' | 'secondary' = 'primary') => ({ kind: 'course' as const, code, area, status: 'planned' as const });
  it('열리는 학기와 먼저 들을 과목이 맞는 가장 이른 학기를 고른다', () => {
    // 김상상의 다음 학기는 3학년 2학기(6번째). 계량경제학은 2학기, 기업재무는 1학기에 열린다
    expect(earliestTermFor(kim, roadmapFor(kim), 'EC305', cur)).toEqual({ ok: true, term: 6 });
    expect(earliestTermFor(kim, roadmapFor(kim), 'EF320', cur)).toEqual({ ok: true, term: 7 });
  });
  it('먼저 들을 과목이 계획에 없으면 넣지 않고, 앞 학기에 계획하면 그 뒤 학기에 넣는다', () => {
    expect(earliestTermFor(kim, roadmapFor(kim), 'EC490', cur)).toEqual({ ok: false, reason: 'no-term' });
    expect(earliestTermFor(kim, roadmapFor(kim, [{ term: 6, items: [course('EC305')] }]), 'EC490', cur)).toEqual({ ok: true, term: 8 });
  });
  it('학기 한도(18학점)가 차면 다음에 열리는 학기로 넘긴다', () => {
    const full = roadmapFor(kim, [{ term: 6, items: [{ kind: 'credits', area: 'free', credits: 18 }] }]);
    expect(earliestTermFor(kim, full, 'EC305', cur)).toEqual({ ok: true, term: 8 });
  });
  it('이미 들었거나 계획한 과목, 모르는 과목은 까닭을 알려 준다', () => {
    expect(earliestTermFor(kim, roadmapFor(kim), 'EC101', cur)).toEqual({ ok: false, reason: 'passed' });
    expect(earliestTermFor(kim, roadmapFor(kim, [{ term: 8, items: [course('EC305')] }]), 'EC305', cur)).toEqual({ ok: false, reason: 'planned', term: 8 });
    expect(earliestTermFor(kim, roadmapFor(kim), 'XX999', cur)).toEqual({ ok: false, reason: 'unknown' });
  });
  it('넣은 로드맵은 새로 만들고 원본은 그대로 둔다', () => {
    const before = roadmapFor(kim, [{ term: 8, items: [course('EC490')] }]);
    const after = withCourse(before, 6, 'EC305', 'primary');
    expect(after.terms.map((t) => [t.term, t.items.map((i) => (i.kind === 'course' ? i.code : ''))])).toEqual([[6, ['EC305']], [8, ['EC490']]]);
    expect(before.terms).toHaveLength(1);
    expect(checkRoadmap(kim, after, cur).problems).toEqual([]);
  });
});
