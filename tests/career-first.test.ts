// 진로부터 고르기와 홈의 할 일(D-058): 하고 싶은 일 → 트랙, 다른 뜻의 낱말, 수강 중 과목을 다시 권하지 않기, 큰 단추와 같은 일.
import { describe, expect, it } from 'vitest';
import { cur, buildInitialRoadmap, nextRequired, todosFor } from '../src/features/demo/data';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { packageData } from '../src/features/career/packageData';
import { buildCareerSearch, firstTracks, pickFromSearch, type PlaceOf } from '../src/features/explore/pairs';
import { navWarnings } from '../src/features/home/viewModel';
import { careerPackage, goalLinks, roadmapGoal } from '../src/lib/career';
import { topicsIn, topicWeight } from '../src/lib/career/topics';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { assess } from '../src/lib/engine';
import { bookWordFor, nearElectives, pairUnits } from '../src/lib/pairs';
import { criticalPath, inProgressOf, openSlots } from '../src/lib/roadmap';

const TODAY = '2027-01-11';
const careers = loadTrackCareers();
const dir = loadDirectory();
const placeOf: PlaceOf = (id) => dir.byUnit.get(id);
const units = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const firsts = firstTracks(units, null, placeOf);
const nameOf = (code: string) => cur.catalog.get(code)!.name;

describe('하고 싶은 일로 트랙 찾기', () => {
  it('책자의 말과 다르게 불러도 같은 뜻이면 찾고, 무엇으로 찾았는지 알린다. 책자에 없는 일은 없다고 한다', () => {
    const search = (q: string) => buildCareerSearch(careers, units, firsts, q);
    expect(search('프로그래머')).toMatchObject({ as: '개발자' });
    expect(search('프로그래머').rows.length).toBeGreaterThan(0);
    expect(search('개발자').as).toBeNull();
    for (const q of ['승무원', '간호사', '변호사']) expect(search(q), q).toEqual({ rows: [], as: null });
    expect(bookWordFor('해커')).toBe('보안');
    expect(bookWordFor('')).toBeNull();
  });
  it('처음 온 사람: 트랙 하나를 고르면 그 트랙이 제1트랙, 학교 추천 짝이 제2트랙. 이미 다니는 학생은 제1트랙을 지킨다', () => {
    const row = buildCareerSearch(careers, units, firsts, '은행원').rows[0];
    expect(row.a).toBeNull();
    expect(row.career).toContain('은행');
    const fresh = pickFromSearch(row, { careers, units, firsts, own: null });
    expect(fresh.a).toBe(row.b);
    expect(careers.recommends.get(row.b)!.some((r) => r.to === fresh.b || r.from === fresh.b)).toBe(true);
    expect(pickFromSearch(row, { careers, units, firsts, own: 'track-bigdata' })).toEqual({ b: row.b });
    expect(pickFromSearch(row, { careers, units, firsts, own: row.b })).toEqual({});
  });
});

describe('진로와 과목을 잇는 낱말', () => {
  it('글자가 같아도 다른 뜻이면 잇지 않는다: 데이터통신은 데이터 분석가의 과목이 아니다', () => {
    const words = (s: string) => topicsIn(s).map((t) => t.word);
    expect(words('데이터통신')).not.toContain('데이터');
    expect(words('데이터베이스')).toContain('데이터베이스');
    expect(words('웹툰작가')).not.toContain('웹');
    expect(words('프로모션 기획')).not.toContain('모션');
    expect(nearElectives(cur, 2026, 'track-bigdata', '경영 데이터 분석가').map((c) => nameOf(c.code))).not.toContain('데이터통신');
  });
  it('좁은 낱말이 맞은 과목이 넓은 낱말만 맞은 과목보다 앞이다', () => {
    expect(topicWeight('데이터')).toBeGreaterThan(topicWeight('경영'));
    const near = nearElectives(cur, 2026, 'track-sclscn-5338', '경영 데이터 분석가');
    expect(near[0].words).toContain('데이터');
  });
});

describe('홈의 할 일', () => {
  for (const id of STUDENT_ORDER)
    it(`${id}: 수강 중 · 이수한 과목을 다음 학기에 다시 권하지 않고, 빈칸 수는 로드맵과 같다`, () => {
      const s = STUDENTS[id];
      const r = buildInitialRoadmap(id, s, undefined, TODAY);
      const a = assess(s, cur);
      const now = inProgressOf(s, r).map((c) => c.code);
      const req = nextRequired(s, a, r);
      for (const x of [...req.open, ...req.planned]) {
        expect(now, nameOf(x.code)).not.toContain(x.code);
        expect(s.records.map((c) => c.code), nameOf(x.code)).not.toContain(x.code);
      }
      // 로드맵에 이미 넣은 과목을 "고르기"라고 하지 않는다
      const planned = r.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
      for (const x of req.open) expect(planned).not.toContain(x.code);
      const todos = todosFor(id, s, a, TODAY, r);
      for (const code of now) expect(todos.map((t) => t.reason).join(' ')).not.toContain(nameOf(code));
      const n = openSlots(s.completedTerms + 1, r).length;
      expect(todos.find((t) => t.id === 'slots')?.title).toBe(n > 0 ? `로드맵에 빈칸 ${n}개가 남았어요` : undefined);
      // 제때 넣어 둔 과목은 "놓치면 1년 밀려요" 알림을 보내지 않는다
      expect(navWarnings(criticalPath(s, r, cur), nameOf)).toEqual([]);
    });
  it('송바름: 다음 학기 전공필수 4과목은 로드맵에 있고, 목표 준비는 하나만 빠져 있다', () => {
    const s = STUDENTS.song;
    const r = buildInitialRoadmap('song', s, undefined, TODAY);
    expect(nextRequired(s, assess(s, cur), r).planned.map((x) => nameOf(x.code)).sort()).toEqual(['경제정책 종합설계', '국제금융론', '미시경제학', '재정학']);
    const goal = roadmapGoal(r);
    if (goal.kind !== 'job') throw new Error('목표가 없다');
    const links = goalLinks(careerPackage(goal.job, s, r, packageData()), r);
    expect(links).toMatchObject({ total: 14, planned: 13, missing: 1 });
    // 보드에 과녁이 붙는 자격증은 목표 준비로도 센다
    expect(links.items.filter((i) => i.kind === 'cert' && i.state === 'planned').map((i) => i.name).sort()).toEqual(['SAS Certification', '정보보안기사']);
  });
});
