// 진로 로드맵 활용(RM-3): 학기 중 점검(한 것·하는 중·아직, 달성률, 못 하면 밀리는 것)과 지난 학기의 "계획과 기록" 한 줄,
// 나란히 보기(다른 칸 표시, 칸 단위 "이것만 가져오기"), 내보내기(목표·결론·지도·진단을 로드맵 화면과 같은 함수로).
import { describe, expect, it } from 'vitest';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { JOB_OF, buildInitialRoadmap } from '../src/features/demo/data';
import { buildCheckPanel } from '../src/features/roadmap/checkPanel';
import { buildGoalHead } from '../src/features/roadmap/goal';
import { LANES, cellItems, cellKey, importCell, mapDiff, simpleMap } from '../src/features/roadmap/map';
import { buildOnePage, onePageSvg, ONE_PAGE_HEIGHT, ONE_PAGE_WIDTH } from '../src/features/roadmap/onePage';
import { reviewSummary } from '../src/features/roadmap/review';
import { buildTermCheck, itemState, termRecord } from '../src/features/roadmap/termCheck';
import { careerPackage, goalLinks, roadmapGoal, type PackageData } from '../src/lib/career';
import { loadCertCatalog } from '../src/lib/certifications';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { passedCodes } from '../src/lib/engine';
import { loadExCatalog } from '../src/lib/extracurricular';
import { loadOperated } from '../src/lib/extracurricular/operated-data';
import { gradData } from '../src/lib/grad';
import { adoptRoadmap, checkRoadmap, criticalPath, loadSharedRoadmaps, type Roadmap } from '../src/lib/roadmap';
import { ko } from '../src/content/ko';
import { cur } from './fixtures';

const data: PackageData = { cur, certs: loadCertCatalog(), ex: loadExCatalog(), operated: loadOperated(), styles: loadCourseStyles(), grad: gradData() };
const certNames = data.certs.certifications.map((c) => c.name);
type Id = (typeof STUDENT_ORDER)[number];
const of = (id: Id) => {
  const student = STUDENTS[id];
  return { student, roadmap: buildInitialRoadmap(id, student), passed: passedCodes(cur, student) };
};

describe('학기 중 점검', () => {
  it('체험 학생 8명: 한 것 + 하는 중 + 아직 = 이번 학기에 계획한 것, 달성률은 한 것 ÷ 전체', () => {
    for (const id of STUDENT_ORDER) {
      const { student, roadmap, passed } = of(id);
      const check = checkRoadmap(student, roadmap, cur);
      const v = buildTermCheck({ student, roadmap, cur, path: criticalPath(student, roadmap, cur, { check }), passed });
      const items = (roadmap.terms.find((t) => t.term === student.completedTerms + 1)?.items ?? []).filter((i) => i.kind === 'credits' || i.status !== 'dropped');
      expect(v.groups.map((g) => g.id), id).toEqual(['done', 'doing', 'todo']);
      expect(v.groups.reduce((a, g) => a + g.items.length, 0), id).toBe(items.length);
      expect(v.rate.total, id).toBe(items.length);
      expect(v.rate.percent, id).toBe(items.length ? Math.round((v.rate.done / items.length) * 100) : 0);
      expect(v.lead, id).toBe(items.length === 0 ? ko.roadmapTerm.empty : ko.roadmapTerm.lead(items.length, v.rate.done, v.rate.doing));
    }
  });

  it('수강 중인 과목은 "하는 중", 성적이 들어온 과목은 "한 것", 교과 밖 항목은 마침·신청함 상태를 따른다', () => {
    const { student, roadmap, passed } = of('song');
    const now = roadmap.terms.find((t) => t.term === student.completedTerms + 1)!;
    const enrolled = now.items.filter((i) => i.kind === 'course' && i.status === 'enrolled');
    expect(enrolled.length).toBeGreaterThan(0);
    for (const i of enrolled) expect(itemState(i, passed)).toBe('doing');
    const first = enrolled[0];
    if (first.kind === 'course') expect(itemState(first, new Set([first.code]))).toBe('done');
    expect(itemState({ kind: 'external', name: '토익 응시', status: 'done' }, passed)).toBe('done');
    expect(itemState({ kind: 'activity', name: '튜터링', points: 10, status: 'enrolled' }, passed)).toBe('doing');
    expect(itemState({ kind: 'program', name: '교환학생', status: 'planned' }, passed)).toBe('todo');
  });

  it('이번 학기에 못 하면 뒤로 밀리는 것은 졸업 내비가 여유 없다고 본 과목뿐이다', () => {
    for (const id of STUDENT_ORDER) {
      const { student, roadmap, passed } = of(id);
      const check = checkRoadmap(student, roadmap, cur);
      const path = criticalPath(student, roadmap, cur, { check });
      const term = student.completedTerms + 1;
      const expected = path.nodes.filter((n) => (n.planned === term && n.slack !== null && n.slack <= 0) || (n.planned === null && path.mustNow.includes(n.id)));
      expect(buildTermCheck({ student, roadmap, cur, path, passed }).slips, id).toHaveLength(expected.length);
    }
  });

  it('지난 학기 한 줄: 계획대로 마쳤으면 그대로, 못 들은 과목이 있으면 이름과 함께(김상상 3학년 1학기: 머신러닝 활용 경제분석)', () => {
    const { roadmap, passed } = of('kim');
    const same = termRecord(passed, roadmap, cur, 1)!;
    expect(same.same).toBe(true);
    expect(same.text).toMatch(/^계획대로 \d+과목을 마쳤어요$/);
    const diff = termRecord(passed, roadmap, cur, 5)!;
    expect(diff.same).toBe(false);
    expect(diff.missed).toEqual(['머신러닝 활용 경제분석']);
    expect(diff.text).toContain('못 들은 과목: 머신러닝 활용 경제분석');
    expect(termRecord(passed, { terms: [] }, cur, 1)).toBeNull();
  });
});

describe('나란히 보기', () => {
  it('같은 로드맵끼리는 다른 칸이 없고, 한 칸에 항목을 더하면 그 칸만 다르다', () => {
    const { student, roadmap } = of('kim');
    const a = simpleMap(student, roadmap, cur, certNames);
    expect(mapDiff(a, a).size).toBe(0);
    const term = student.completedTerms + 2;
    const changed: Roadmap = { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, { kind: 'external' as const, name: '금융권 인턴 지원', status: 'planned' as const }] } : t)) };
    expect([...mapDiff(a, simpleMap(student, changed, cur, certNames))]).toEqual([cellKey(term, 'external')]);
  });

  it('이것만 가져오기: 그 칸의 항목 가운데 내 로드맵에 없는 것만 같은 학기에 넣고, 다시 가져오면 더 넣지 않는다. 지난 학기 칸과 과목 미정 학점은 가져오지 않는다', () => {
    const { student, roadmap } = of('kim');
    const current = student.completedTerms + 1;
    const term = current + 1;
    const other: Roadmap = { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, { kind: 'external' as const, name: '금융권 인턴 지원', status: 'done' as const }, { kind: 'credits' as const, area: 'free' as const, credits: 3 }] } : t)) };
    const r = importCell(roadmap, other, term, 'external', certNames, current);
    expect(r.added).toEqual([{ kind: 'external', name: '금융권 인턴 지원', status: 'planned' }]);
    expect(cellItems(r.roadmap, term, 'external', certNames).some((i) => i.kind === 'external' && i.name === '금융권 인턴 지원')).toBe(true);
    expect(roadmap.terms.find((t) => t.term === term)!.items.some((i) => i.kind === 'external' && i.name === '금융권 인턴 지원')).toBe(false);
    expect(importCell(r.roadmap, other, term, 'external', certNames, current).added).toEqual([]);
    expect(importCell(roadmap, other, term, 'course', certNames, current).added).toEqual([]);
    expect(importCell(roadmap, other, 1, 'course', certNames, current).added).toEqual([]);
  });

  it('선배·추천 로드맵을 내 기준으로 다시 놓은 지도와 내 지도: 다른 칸은 두 지도의 칸 이름이 실제로 다른 곳이다', () => {
    const { student, roadmap } = of('kim');
    const mine = simpleMap(student, roadmap, cur, certNames);
    for (const src of loadSharedRoadmaps()) {
      let adopted: Roadmap;
      try {
        adopted = adoptRoadmap(src, student, cur, 'preview').roadmap;
      } catch {
        continue;
      }
      const theirs = simpleMap(student, adopted, cur, certNames);
      // 가져온 안에는 지난 학기 기록이 없어 지금 학기부터 견준다
      const from = student.completedTerms + 1;
      const diff = mapDiff(mine, theirs, from);
      for (const t of theirs.terms.filter((x) => x.term >= from))
        for (const lane of LANES) {
          const a = [...(mine.terms.find((x) => x.term === t.term)?.cells[lane].names ?? [])].sort().join('|');
          expect(diff.has(cellKey(t.term, lane)), `${src.id} ${t.term}:${lane}`).toBe(a !== [...t.cells[lane].names].sort().join('|'));
        }
    }
  });
});

describe('내보내기', () => {
  it('한 장의 목표·결론·진단은 로드맵 화면과 같은 함수의 값이다(따로 계산하지 않는다)', () => {
    for (const id of STUDENT_ORDER) {
      const { student, roadmap } = of(id);
      const page = buildOnePage({ student, roadmap, cur, certNames, data, fallbackJobId: JOB_OF[id] });
      const goal = roadmapGoal(roadmap, JOB_OF[id]);
      const pkg = goal.kind === 'job' ? careerPackage(goal.job, student, roadmap, data) : null;
      const links = pkg ? goalLinks(pkg, roadmap) : null;
      const panel = buildCheckPanel({ student, roadmap, cur });
      const head = buildGoalHead({ goal, links, panel });
      expect(page.head.conclusion, id).toBe(head.conclusion);
      expect(page.text.title, id).toBe(head.hasGoal ? head.title : roadmap.title);
      expect(page.review!.summary, id).toBe(reviewSummary({ student, roadmap: panel.roadmap, cur, check: panel.check, links }, panel.outcome?.reason ?? null)!.summary);
      expect(page.review!.issues.length, id).toBeLessThanOrEqual(3);
      expect(page.map.terms.length, id).toBe(Math.max(8, ...roadmap.terms.map((t) => t.term)));
      expect(page.text.basis, id).toContain(`${student.admissionYear}학번 교육과정 기준`);
    }
  });

  it('그림(SVG): A4 가로 비율, 목표·결론·학기 이름이 들어가고 이름·학번·평점은 들어가지 않는다', () => {
    const { student, roadmap } = of('song');
    const page = buildOnePage({ student, roadmap, cur, certNames, data, fallbackJobId: JOB_OF.song });
    const { svg, width, height } = onePageSvg(page.map, page.text);
    expect([width, height]).toEqual([ONE_PAGE_WIDTH, ONE_PAGE_HEIGHT]);
    expect(width / height).toBeCloseTo(1.414, 2);
    expect(svg).toContain('목표: 금융 이상거래탐지(FDS) 분석가');
    expect(svg).toContain('지금 여기');
    expect(svg).toContain('참고용 · 최종 확인은 학사 안내에서');
    expect(svg).not.toContain(student.name);
    expect(svg).not.toMatch(/평점|학번 \d{7}/);
    expect(svg.startsWith('<svg') && svg.endsWith('</svg>')).toBe(true);
  });
});
