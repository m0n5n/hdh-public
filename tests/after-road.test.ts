// "졸업하고 뭘 할까요?"(D-062): 취업 · 대학원 가운데 하나를 고르면 졸업 전에 할 일이 로드맵에 들어간다. 자료에 있는 이름만 쓰고, 졸업 판정은 나빠지지 않는다.
import { describe, expect, it } from 'vitest';
import { packageData } from '../src/features/career/packageData';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { JOB_OF, blankRoadmap, buildInitialRoadmap } from '../src/features/demo/data';
import { gradEligibility } from '../src/features/grad/viewModel';
import { buildRoad, takeRoad, type RoadInput } from '../src/features/roadmap/afterRoad';
import type { RoadId } from '../src/features/roadmap/roads';
import { careerPackage, jobById } from '../src/lib/career';
import { assess } from '../src/lib/engine';
import { gradData, graduateCoursesOf } from '../src/lib/grad';
import { ADVISORY_PROBLEMS, checkRoadmap, type Roadmap } from '../src/lib/roadmap';
import { cur } from './fixtures';

type Id = (typeof STUDENT_ORDER)[number];
const data = packageData();
function inputOf(id: Id, roadmap: Roadmap = buildInitialRoadmap(id, STUDENTS[id]), patch: Partial<Parameters<typeof gradEligibility>[0]> = {}): RoadInput {
  const student = STUDENTS[id];
  const job = jobById(roadmap.goalJobId ?? JOB_OF[id]);
  const report = assess(student, cur).report;
  return { student, roadmap, goal: job?.name ?? null, pkg: job ? careerPackage(job, student, roadmap, data) : null, data, tracks: gradEligibility({ student, report, roadmap, cur, ...patch }) };
}
const roadOf = (id: Id, road: RoadId, roadmap?: Roadmap) => {
  const input = inputOf(id, roadmap);
  return { input, view: buildRoad(road, input) };
};
const names = (r: Roadmap) => r.terms.flatMap((t) => t.items.flatMap((i) => ('name' in i ? [i.name] : [])));

describe('고르기 전', () => {
  it('체험 학생 8명 · 두 길 모두: 할 일은 지금 학기부터이고, 넣을 것의 수가 항목 수와 같다', () => {
    for (const id of STUDENT_ORDER)
      for (const road of ['job', 'grad'] as const) {
        const { input, view } = roadOf(id, road);
        const now = input.student.completedTerms + 1;
        expect(view.steps.length, `${id} ${road}`).toBeGreaterThan(0);
        for (const s of view.steps) if (s.state === 'new') expect(s.term, `${id} ${s.name}`).toBeGreaterThanOrEqual(now);
        expect(view.steps.filter((s) => s.item).length).toBe(view.fresh);
        expect(view.steps.map((s) => s.term)).toEqual([...view.steps.map((s) => s.term)].sort((a, b) => a - b));
        expect(view.lines.every((l) => l.year >= 1 && l.year <= 5 && l.text && l.from)).toBe(true);
      }
  });

  it('이름은 자료에서만 온다: 비교과는 학교 목록, 자격증은 소개 페이지, 대학원 학과는 일반대학원 목록', () => {
    const { input, view } = roadOf('kim', 'job');
    const certs = input.pkg!.certs.map((c) => c.name);
    for (const s of view.steps) {
      if (s.item?.kind === 'activity') expect(data.ex.byId.get(s.item.programId!)?.name).toBe(s.item.name);
      if (s.note === '학교 소개 페이지의 자격증') expect(certs.some((c) => s.name.startsWith(c))).toBe(true);
    }
    const master = roadOf('kim', 'grad').view.lines[0].text;
    expect(gradData().departments.some((d) => master.startsWith(d.name))).toBe(true);
  });

  it('목표가 없어도 두 길을 볼 수 있다', () => {
    const { input, view } = roadOf('oh', 'job');
    expect(input.goal).toBeNull();
    expect(view.lines.map((l) => l.year)).toEqual([1]);
    expect(view.steps.map((s) => s.name)).toContain('포트폴리오 · 이력서 정리');
  });
});

describe('고르면', () => {
  it('8명 · 두 길: 준비가 모두 로드맵에 있고, 다시 보면 넣을 것이 없으며, 졸업 판정과 막는 문제가 그대로다', () => {
    for (const id of STUDENT_ORDER)
      for (const road of ['job', 'grad'] as const) {
        const { input, view } = roadOf(id, road);
        const next = takeRoad(input.roadmap, view);
        const again = buildRoad(road, inputOf(id, next));
        expect(again.fresh, `${id} ${road}`).toBe(0);
        expect(again.chosen, `${id} ${road}`).toBe(true);
        const before = checkRoadmap(input.student, input.roadmap, cur);
        const after = checkRoadmap(input.student, next, cur);
        expect([after.complete, after.graduationTerm], `${id} ${road}`).toEqual([before.complete, before.graduationTerm]);
        const blocking = (c: typeof before) => c.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind)).length;
        expect(blocking(after), `${id} ${road}`).toBe(blocking(before));
      }
  });

  it('빈 로드맵에서 골라도 된다: 1학년은 3 · 4학년에 준비가 놓인다', () => {
    const blank = blankRoadmap(STUDENTS.lee, buildInitialRoadmap('lee', STUDENTS.lee));
    const { view } = roadOf('lee', 'job', blank);
    const next = takeRoad(blank, view);
    expect(next.afterRoad).toBe('job');
    expect(next.terms.filter((t) => t.term >= 7).flatMap((t) => t.items).length).toBeGreaterThan(0);
  });

  it('취업에서 대학원으로 바꾸면 취업 할 일은 빠지고 비교과 · 자격증은 남는다. 다시 취업으로 바꾸면 대학원 할 일이 빠진다', () => {
    const job = takeRoad(inputOf('kim').roadmap, roadOf('kim', 'job').view);
    const { view } = roadOf('kim', 'grad', job);
    expect(view.drops.map((d) => d.name)).toEqual(['포트폴리오 · 이력서 정리', '목표 직무 채용공고 확인하고 지원']);
    const grad = takeRoad(job, view);
    expect(grad.afterRoad).toBe('grad');
    expect(names(grad)).not.toContain('목표 직무 채용공고 확인하고 지원');
    expect(names(grad).some((n) => n.includes('취업캠프'))).toBe(names(job).some((n) => n.includes('취업캠프')));
    const back = takeRoad(grad, roadOf('kim', 'job', grad).view);
    expect(graduateCoursesOf(back).count).toBe(0);
    expect(names(back).some((n) => n.startsWith('학석사연계과정') || n.startsWith('지원할 대학원'))).toBe(false);
  });
});

describe('대학원 길', () => {
  it('학석사연계과정을 지원할 수 있으면 학교가 정한 학기에 지원, 그 뒤에 대학원 과목 2과목 6학점', () => {
    // 1학년: 지원 학기가 모두 남아 있다
    const { input, view } = roadOf('lee', 'grad');
    const track = input.tracks.find((x) => x.track.id === 'regular2')!;
    if (!['now', 'on-track', 'check'].includes(track.overall)) return;
    expect(view.steps[0]).toMatchObject({ term: track.track.applyTerm, name: '학석사연계과정 지원(정규트랙2)' });
    expect(view.why).toBeNull();
    const g = graduateCoursesOf(takeRoad(input.roadmap, view));
    expect([g.count, g.credits, g.done]).toEqual([2, 6, true]);
  });

  it('편입생 · 유학생은 연계과정 대신 일반 입학으로 준비하고 까닭을 말한다', () => {
    const base = inputOf('lee');
    const view = buildRoad('grad', inputOf('lee', base.roadmap, { transfer: true }));
    expect(view.why).toContain('편입생');
    expect(view.steps.map((s) => s.name)).toEqual(['지원할 대학원 학과와 연구 분야 정하기', '대학원 원서 접수 기간 확인하고 지원']);
  });
});
