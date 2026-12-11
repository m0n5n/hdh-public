// 실제 과목표(학교 홈페이지 교육과정소개)로 본 로드맵 시나리오(docs/scenarios.md).
// 선수과목이 없는 실제 과목표에서도 초안이 개설 학기와 학기 한도를 지키고, 두 트랙이 함께 쓰는 과목을 한 번만 넣어 졸업요건을 채우는지 확인한다.
// 계산 규칙 자체(선수과목, 점검 문제 종류)는 예시 교육과정으로 tests/roadmap.test.ts에서 확인한다.
import { describe, expect, it } from 'vitest';
import { adoptRoadmap, checkRoadmap, draftPlan, loadSharedRoadmaps, semesterOf, type PlanTerm } from '../src/lib/roadmap';
import { choi, cur, kim, lee, park, roadmapFor } from './fixtures';

const courses = (terms: PlanTerm[]) => terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));

describe('로드맵 초안: 실제 과목표', () => {
  it('김상상: 남은 세 학기(3학년 2학기~4학년 2학기)에 넣고, 계획을 마치면 졸업요건을 모두 채운다', () => {
    const draft = draftPlan(kim, cur);
    const check = checkRoadmap(kim, roadmapFor(kim, draft.terms), cur);
    expect(draft.terms.map((t) => t.term)).toEqual([6, 7, 8]);
    expect(draft.unplaced).toEqual([]);
    expect(check.problems).toEqual([]);
    expect(check).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
    for (const t of check.terms) expect(t.credits).toBeLessThanOrEqual(18);
  });

  it('김상상: 두 트랙이 함께 인정하는 과목을 두 번 넣지 않고, 과목은 열리는 학기에만 넣는다', () => {
    const draft = draftPlan(kim, cur);
    const codes = courses(draft.terms);
    expect(new Set(codes).size).toBe(codes.length);
    // 남은 전공 39학점 = 13과목(제1트랙 필수 2·선택 3, 제2트랙 필수 2·선택 6)
    expect(codes).toHaveLength(13);
    for (const t of draft.terms) for (const code of courses([t])) expect(cur.catalog.get(code)!.offered, code).toContain(semesterOf(kim, t.term));
  });

  it('김상상: 빅데이터트랙을 부전공으로 더하면 5학년 1학기까지 걸린다', () => {
    expect(draftPlan(kim, cur, { combination: { additions: [{ type: 'minor', unit: 'track-bigdata' }] } }).graduationTerm).toBe(9);
  });

  it('이새로이(신입생): 2학기부터 4학년 2학기까지 채우고 졸업요건을 채운다', () => {
    const draft = draftPlan(lee, cur);
    expect(draft.terms.map((t) => t.term)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(checkRoadmap(lee, roadmapFor(lee, draft.terms), cur)).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });

  it('박보안(학과 소속): 남은 전공필수 세 과목을 모두 넣고 남은 학기 안에 끝난다', () => {
    const draft = draftPlan(park, cur);
    expect(draft.graduationTerm).toBe(8);
    expect(courses(draft.terms)).toEqual(expect.arrayContaining(['Y040018', 'Y040023', 'Y040029']));
    expect(checkRoadmap(park, roadmapFor(park, draft.terms), cur).complete).toBe(true);
  });
});

describe('로드맵 초안: 디자인대학', () => {
  it('최다미(UX/UI + VMD): 3학년 2학기~4학년 2학기에 남은 전공 36학점과 영역 학점 3학점을 넣어 졸업요건을 채운다', () => {
    const draft = draftPlan(choi, cur);
    expect(draft.terms.map((t) => t.term)).toEqual([6, 7, 8]);
    const codes = courses(draft.terms);
    expect(new Set(codes).size).toBe(codes.length);
    for (const t of draft.terms) for (const code of courses([t])) expect(cur.catalog.get(code)!.offered, code).toContain(semesterOf(choi, t.term));
    expect(checkRoadmap(choi, roadmapFor(choi, draft.terms), cur)).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });
});

describe('공개 로드맵 가져오기: 실제 과목표', () => {
  const shared = loadSharedRoadmaps();

  it('선배 로드맵을 가져오면 이미 들은 과목은 빼고 남은 학기에 다시 넣는다', () => {
    const { roadmap, courses: c } = adoptRoadmap(shared[0], kim, cur, 'r-new');
    // 선배가 들은 과목 가운데 김상상이 이미 들은 것: 경제원론I, 미시경제학, 거시경제학 등
    expect(c.alreadyPassed).toEqual(expect.arrayContaining(['CTS0013', 'R013012', 'R01F001']));
    // 아직 듣지 않은 것은 모두 남은 학기에 들어간다: 생활속의 빅데이터(교양), 머신러닝 활용 경제분석, 금융시장론, SAS데이터분석, 금융투자실무, 파생상품론, 법경제학, 행동경제학 캡스톤디자인
    expect(c.kept).toEqual(['GEN0726', 'R010108', 'R010009', 'R010012', 'R010113', 'R01F005', 'R013006', 'R01F006']);
    expect(c.dropped).toEqual([]);
    expect(roadmap.origin).toMatchObject({ type: 'self', importedFrom: 'shared-alumni-findata' });
    expect(Math.min(...roadmap.terms.map((t) => t.term))).toBe(6);
    expect(checkRoadmap(kim, roadmap, cur).complete).toBe(true);
  });

  it('신입생이 가져와도 졸업요건과 비교과 기준을 채우는 계획이 된다', () => {
    const { roadmap } = adoptRoadmap(shared[0], lee, cur, 'r-lee');
    expect(checkRoadmap(lee, roadmap, cur)).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });
});
