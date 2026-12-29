// 진로 로드맵 "목표에서 시작하는 한 장 지도"(RM-1): 목표 머리의 결론 한 문장, 자동 배치 제안, 한 장 지도 화면 값.
// 계산은 하지 않는 화면 값이라, 로드맵 점검(checkRoadmap)·점검판(buildCheckPanel)·졸업 내비(criticalPath)·목표 패키지(careerPackage)의 결과가 그대로 칸에 담기는지 본다.
// 체험 학생 8명(휴학 3년 #song, 학과 소속, 1학년, 추가 학기) 모두 지도가 만들어지고, 옛 로드맵 데이터(goalJobId 없음)도 그대로 열린다.
import { describe, expect, it } from 'vitest';
import { buildAutoPlan } from '../src/features/roadmap/autoPlan';
import { buildCheckPanel, itemPlaces } from '../src/features/roadmap/checkPanel';
import { autoProposal, buildGoalHead } from '../src/features/roadmap/goal';
import { LANES, buildRoadmapMap, laneOf, shortTerm } from '../src/features/roadmap/map';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { JOB_OF, buildInitialRoadmap } from '../src/features/demo/data';
import { NO_GOAL, careerPackage, goalItemOf, goalLinks, loadJobs, roadmapGoal, type PackageData } from '../src/lib/career';
import { loadCertCatalog } from '../src/lib/certifications';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { loadExCatalog } from '../src/lib/extracurricular';
import { loadOperated } from '../src/lib/extracurricular/operated-data';
import { gradData } from '../src/lib/grad';
import { RoadmapSchema, checkRoadmap, criticalPath, type Roadmap } from '../src/lib/roadmap';
import { ko } from '../src/content/ko';
import { cur } from './fixtures';

const data: PackageData = { cur, certs: loadCertCatalog(), ex: loadExCatalog(), operated: loadOperated(), styles: loadCourseStyles(), grad: gradData() };
const certNames = data.certs.certifications.map((c) => c.name);

/** basis를 주지 않으면 화면의 기본(지금 트랙 기준, AC-1). 'planned'는 학생이 바꿀 트랙 기준을 골랐을 때 */
function viewOf(id: (typeof STUDENT_ORDER)[number], patch: (r: Roadmap) => Roadmap = (r) => r, basis?: 'current' | 'planned') {
  const student = STUDENTS[id];
  const roadmap = patch(buildInitialRoadmap(id, student));
  const goal = roadmapGoal(roadmap, JOB_OF[id]);
  const pkg = goal.kind === 'job' ? careerPackage(goal.job, student, roadmap, data) : null;
  const links = pkg ? goalLinks(pkg, roadmap) : null;
  const panel = buildCheckPanel({ student, roadmap, cur, basis });
  const check = checkRoadmap(student, roadmap, cur);
  const places = itemPlaces(student, panel.roadmap, cur, panel.moved, panel.hues);
  const path = check.combinationError ? null : criticalPath(student, roadmap, cur, { check });
  const map = buildRoadmapMap({ student, roadmap, cur, check, places, path, goal: { name: goal.kind === 'job' ? goal.job.name : null, pkg }, certNames });
  return { student, roadmap, goal, pkg, links, panel, check, map, head: buildGoalHead({ goal, links, panel }) };
}

describe('로드맵의 목표(로드맵마다 하나)', () => {
  it('goalJobId가 없는 옛 데이터도 그대로 열린다: 체험 학생의 희망 직무로, 없으면 적어 둔 글자, 그것도 없으면 목표 없음', () => {
    const old = RoadmapSchema.parse({ id: 'r', title: '옛 로드맵', program: 'convergence-1', slots: { primary: 'a' }, terms: [] });
    expect(old.goalJobId).toBeUndefined();
    expect(roadmapGoal(old, 'fds')).toMatchObject({ kind: 'job', job: { id: 'fds' } });
    expect(roadmapGoal({ ...old, targetJob: '게임 기획자' })).toEqual({ kind: 'text', text: '게임 기획자' });
    expect(roadmapGoal(old)).toEqual({ kind: 'none' });
    expect(roadmapGoal({ ...old, goalJobId: NO_GOAL, targetJob: '게임 기획자' }, 'fds')).toEqual({ kind: 'none' });
    expect(roadmapGoal({ ...old, goalJobId: 'ux' }, 'fds')).toMatchObject({ kind: 'job', job: { id: 'ux' } });
  });

  it('목표 준비: 패키지 항목마다 했어요 · 로드맵에 있어요 · 아직 없어요, 합이 전체와 같다', () => {
    const { pkg, links, roadmap } = viewOf('song');
    expect(pkg && links).toBeTruthy();
    expect(links!.total).toBe(pkg!.courses.length + pkg!.certs.length + pkg!.programs.length);
    expect(links!.done + links!.planned + links!.missing).toBe(links!.total);
    for (const c of pkg!.courses) expect(links!.items.find((i) => i.kind === 'course' && i.key === c.code)!.state).toBe(c.passed ? 'done' : c.planned ? 'planned' : 'missing');
    // 자격증 시험을 교외활동으로 넣으면 "로드맵에 있어요", 마침으로 바꾸면 "했어요". 접으면 다시 없는 것
    const cert = pkg!.certs[0];
    // 송바름의 로드맵에는 자격증 준비가 이미 있다(D-058). 빼고 본다
    const bare: Roadmap = { ...roadmap, terms: roadmap.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'external') })) };
    const withCert = (status: 'planned' | 'done' | 'dropped'): Roadmap => ({ ...bare, terms: bare.terms.map((t) => (t.term === 7 ? { ...t, items: [...t.items, { kind: 'external' as const, name: `${cert.name} 필기`, status }] } : t)) });
    const stateOf = (r: Roadmap) => goalLinks(pkg!, r).items.find((i) => i.kind === 'cert' && i.key === cert.id)!.state;
    expect(stateOf(bare)).toBe('missing');
    expect(stateOf(withCert('planned'))).toBe('planned');
    expect(stateOf(withCert('done'))).toBe('done');
    expect(stateOf(withCert('dropped'))).toBe('missing');
    expect(goalItemOf({ kind: 'external', name: '토익 응시', status: 'planned' }, pkg!)).toBeNull();
  });
});

describe('목표 머리: 결론은 한 문장, 졸업 시기는 점검판과 같은 값', () => {
  it('송바름(바꿀 트랙 기준을 골랐을 때): 까닭과 "쯤 졸업" 연월이 점검판 판정과 같고, 목표 준비는 아래 한 줄에 세 숫자로', () => {
    const { head, panel, links } = viewOf('song', (r) => r, 'planned');
    const o = panel.outcome!;
    expect(o.complete).toBe(false);
    expect(head.title).toBe('목표: 금융 이상거래탐지(FDS) 분석가');
    expect(head.tone).toBe('warn');
    expect(head.conclusion).toBe(ko.roadmapGoal.later(o.later!, o.reason!, o.more));
    // AC-1: 목표 준비 셈법은 하나(전체 = 마침 + 로드맵에 있음 + 없음)
    expect(head.note).toBe(ko.roadmapGoal.prep(links!.total, links!.done, links!.planned, links!.missing));
    expect(links!.done + links!.planned + links!.missing).toBe(links!.total);
    expect(panel.basis!.notice).toBe('바꿀 트랙 기준(융합보안학과)으로 보는 중');
    expect(panel.verdict.detail).toContain(o.later!);
    expect(panel.verdict.text).toContain(o.reason!);
  });

  it('다 채우는 로드맵: "지금 계획이면 ○년 ○월 졸업이에요"', () => {
    const { head, panel } = viewOf('kim');
    expect(panel.outcome!.complete).toBe(true);
    expect(head.conclusion.startsWith(ko.roadmapGoal.ok(panel.outcome!.date))).toBe(true);
    expect(head.tone).toBe('ok');
  });

  it('목표가 없으면 고르라는 문장, 적은 글자뿐이면 "연결 자료 없음". 졸업 문장은 그대로 나온다', () => {
    const none = viewOf('oh');
    expect(none.goal.kind).toBe('none');
    expect(none.head).toMatchObject({ hasGoal: false, title: ko.roadmapGoal.emptyTitle, prep: null, note: ko.roadmapGoal.noGoalSub });
    expect(none.head.conclusion).toMatch(/\d{4}년 \d{1,2}월/);
    const text = viewOf('oh', (r) => ({ ...r, targetJob: '게임 기획자' }));
    expect(text.head).toMatchObject({ hasGoal: true, linked: false, title: '목표: 게임 기획자', prep: null, note: ko.roadmapGoal.textOnly });
  });

  it('체험 학생 8명 모두 결론에 졸업 연월이 한 번만 나온다', () => {
    for (const id of STUDENT_ORDER) {
      const { head } = viewOf(id);
      expect(head.conclusion.match(/\d{4}년 \d{1,2}월/g), id).toHaveLength(1);
    }
  });
});

describe('자동 배치는 제안 한 줄', () => {
  it('송바름: 내 로드맵보다 이른 안이면 "자동으로 채우면 …까지 당길 수 있어요"와 차이 보기·이대로 바꾸기', () => {
    const { student, roadmap, panel } = viewOf('song', (r) => r, 'planned');
    const screen = buildAutoPlan({ student, roadmap, cur });
    const p = autoProposal(screen, panel.outcome);
    expect(screen.plan.verdict.ok).toBe(true);
    expect(screen.plan.verdict.graduation.term).toBeLessThan(panel.outcome!.laterTerm!);
    expect(p.text).toMatch(/^자동으로 채우면 \d{4}년 \d{1,2}월까지 당길 수 있어요$/);
    expect(p.diff).toBe(screen.diff.count);
    expect(p.open).toBe(ko.roadmapGoal.proposal.diff(screen.diff.count));
    expect(p.canAdopt).toBe(true);
  });

  it('자동 배치와 같은 로드맵이면 졸업 연월을 되풀이하지 않고 "이대로 바꾸기"도 없다', () => {
    const { student, roadmap, panel } = viewOf('kim');
    const screen = buildAutoPlan({ student, roadmap, cur });
    const p = autoProposal(screen, panel.outcome);
    if (screen.diff.count === 0) expect(p).toMatchObject({ text: ko.roadmapGoal.proposal.identical, canAdopt: false, open: ko.roadmapGoal.proposal.open });
    else expect(p.text).toBe(ko.roadmapGoal.proposal.same);
    expect(p.text).not.toMatch(/\d{4}년/);
  });
});

describe('한 장 지도', () => {
  it('체험 학생 8명: 1-1부터 마지막 학기까지 빠짐없이, 줄 4개, 지금 여기는 하나', () => {
    for (const id of STUDENT_ORDER) {
      const { map, student, roadmap } = viewOf(id);
      const last = Math.max(8, ...roadmap.terms.map((t) => t.term));
      expect(map.terms.map((t) => t.term), id).toEqual(Array.from({ length: last }, (_, i) => i + 1));
      expect(map.terms.filter((t) => t.now).map((t) => t.term), id).toEqual([student.completedTerms + 1]);
      for (const t of map.terms) expect(Object.keys(t.cells)).toEqual([...LANES]);
      expect(map.years.flatMap((y) => y.terms), id).toEqual(map.terms.map((t) => t.term));
      // AK-2: 졸업 후 5년은 적은 해 모두와 첫 빈 해 하나(다 적었으면 빈 칸 없음)
      const filled = map.after.filter((a) => a.text.trim()).length;
      expect(map.after.length - filled, id).toBe(filled === 5 ? 0 : 1);
      expect(map.after.map((a) => a.year), id).toEqual([...map.after.map((a) => a.year)].sort((a, b) => a - b));
    }
  });

  it('송바름: 휴학은 길 위의 쉼표(2022-1 → 2024-2 쉼 4학기, 2024-2 → 2026-1 쉼 2학기), 9학기는 "추가"', () => {
    const { map } = viewOf('song');
    expect(map.terms.map((t) => t.calendar).slice(0, 6)).toEqual(['2021-1', '2021-2', '2022-1', '2024-2', '2026-1', '2026-2']);
    expect(map.terms.filter((t) => t.leaveBefore > 0).map((t) => [t.term, t.leaveBefore, t.leaveText])).toEqual([
      [4, 4, '쉼 4학기'],
      [5, 2, '쉼 2학기'],
    ]);
    expect(map.terms.at(-1)).toMatchObject({ term: 9, short: '추가', extra: true, year: 5 });
    expect(map.years.map((y) => y.label)).toEqual(['1학년', '2학년', '3학년', '4학년', '추가 학기']);
    expect(shortTerm(5)).toBe('3-1');
  });

  it('교과 칸의 학점은 로드맵 점검의 학기 학점과 같고, 칸 상태는 마침 · 수강 중 · 계획 · 비어 있음', () => {
    const { map, check, student } = viewOf('song');
    const now = student.completedTerms + 1;
    for (const t of map.terms.filter((x) => !x.past)) {
      const sum = check.terms.find((x) => x.term === t.term)!;
      expect(t.cells.course.summary).toBe(`${sum.credits}학점${sum.outsideCapCredits > 0 ? ` + K-MOOC ${sum.outsideCapCredits}(예상)` : ''}`);
    }
    // AL-1: 이번 학기는 졸업요건 · 학기 카드와 같은 21학점이고 K-MOOC 예상 1학점은 따로 적는다(예전에는 22학점)
    expect(map.terms.find((t) => t.term === now)!.cells.course.summary).toBe('21학점 + K-MOOC 1(예상)');
    expect(map.terms.find((t) => t.term === 1)!.cells.course.state).toBe('done');
    expect(map.terms.find((t) => t.term === now)!.cells.course.state).toBe('enrolled');
    expect(map.terms.find((t) => t.term === now + 1)!.cells.course.state).toBe('planned');
    // 지난 학기의 빈 칸은 넣을 수 없고, 지금 학기부터의 빈 칸은 "+"로 넣는다
    expect(map.terms.find((t) => t.term === 1)!.cells.external).toMatchObject({ state: 'empty', canAdd: false });
    expect(map.terms.find((t) => t.term === now)!.cells.external).toMatchObject({ state: 'empty', canAdd: true });
    for (const t of map.terms) expect(t.cells.course.chips.length).toBeLessThanOrEqual(3);
  });

  it('줄 나누기: 자격증 이름이 든 교외활동은 비교과·자격증 줄, 그 밖의 교외활동은 교외활동·취업 준비 줄', () => {
    expect(laneOf({ kind: 'external', name: '정보보안기사 필기', status: 'planned' }, certNames)).toBe('activity');
    expect(laneOf({ kind: 'external', name: '금융보안 직무 인턴 지원', status: 'planned' }, certNames)).toBe('external');
    expect(laneOf({ kind: 'program', name: '교환학생', status: 'planned' }, certNames)).toBe('program');
    expect(laneOf({ kind: 'activity', name: 'HSP 프로젝트', points: 40, status: 'planned' }, certNames)).toBe('activity');
    expect(laneOf({ kind: 'credits', area: 'liberal', credits: 3 }, certNames)).toBe('course');
  });

  it('목표와 이어진 표시는 목표 패키지에 있는 과목·자격증·활동에만 붙는다', () => {
    const { map, pkg, roadmap } = viewOf('song');
    const codes = new Set(pkg!.courses.map((c) => c.code));
    const names = new Map<string, Roadmap['terms'][number]['items'][number]>(roadmap.terms.flatMap((t) => t.items.map((item, i) => [`${t.term}:${i}`, item] as const)));
    const chips = map.terms.flatMap((t) => LANES.flatMap((l) => t.cells[l].chips));
    expect(chips.some((c) => c.goal)).toBe(true);
    for (const c of chips.filter((x) => x.goal)) {
      const item = names.get(c.key)!;
      expect(goalItemOf(item, pkg!)).not.toBeNull();
      if (item.kind === 'course') expect(codes.has(item.code)).toBe(true);
    }
    // 목표가 없으면 표시도 없다
    const none = viewOf('oh');
    expect(none.map.terms.flatMap((t) => LANES.flatMap((l) => t.cells[l].chips)).some((c) => c.goal)).toBe(false);
    expect(none.map.goal).toBeNull();
  });

  it('길 위 경고는 한 학기에 하나: 학점 한도를 넘긴 학기는 "한도를 넘어요"와 그 학기 열기', () => {
    const { map: before } = viewOf('kim');
    const term = before.current + 1;
    const extra = ['R01F002', 'R010012', 'R010005', 'R010009', 'R010108', 'R01F004', 'R010090', 'CTA0001', 'CTA0002', 'CTA0003'].map((code) => ({ kind: 'course' as const, code, area: 'free' as const, status: 'planned' as const }));
    const { map, check } = viewOf('kim', (r) => ({ ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, ...extra] } : t)) }));
    const over = check.terms.find((t) => t.term === term)!.problems.find((p) => p.kind === 'over-credit-cap');
    expect(over).toBeTruthy();
    const w = map.terms.find((t) => t.term === term)!.warning!;
    expect(w.kind).toBe('over-cap');
    expect(w.fix).toEqual({ kind: 'open', term, label: ko.roadmapMap.warn.fixOpen });
    for (const t of map.terms.filter((x) => x.past)) expect(t.warning).toBeNull();
  });

  it('학사제도 줄: 바꾸려는 계획의 신청 학기와 이 학생에게 해당하는 신청 기간이 안내 칩으로 들어간다', () => {
    const student = STUDENTS.song;
    const roadmap = buildInitialRoadmap('song', student);
    const check = checkRoadmap(student, roadmap, cur);
    const map = buildRoadmapMap({ student, roadmap, cur, check, places: {}, path: null, goal: { name: null, pkg: null }, certNames, notices: [{ term: 7, title: '트랙변경 신청', period: '2027.1.18~1.22', soon: true, deadline: true }] });
    const cell = map.terms.find((t) => t.term === 7)!.cells.program;
    expect(cell.names).toContain('융합보안학과로 바꾸기 신청');
    expect(cell.names).toContain('트랙변경 신청 2027.1.18~1.22');
    expect(map.terms.find((t) => t.term === 7)!.warning).toMatchObject({ kind: 'deadline', fix: { kind: 'go', to: 'calendar' } });
  });

  it('졸업 후 5년은 지도의 끝 구간: 적은 연차만 채워지고 목표 이름이 끝에 온다', () => {
    const { map, roadmap } = viewOf('kim');
    expect(map.after.filter((a) => a.text).map((a) => a.year)).toEqual(roadmap.afterGraduation.map((a) => a.year));
    expect(map.afterFilled).toBe(roadmap.afterGraduation.length);
    expect(map.goal).toBe(loadJobs().find((j) => j.id === JOB_OF.kim)!.name);
  });
});
