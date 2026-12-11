// AE-2 목표에 맞춘 자동 배치: 졸업에 꼭 필요한 과목 다음에 목표 과목을 먼저 넣고, 칸마다 이유(목표 준비)를 보인다.
import { describe, expect, it } from 'vitest';
import { packageData } from '../src/features/career/components/Career';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { buildAutoPlan, reasonText } from '../src/features/roadmap/autoPlan';
import { careerPackage, goalLinks, loadJobs } from '../src/lib/career';
import { goalCourseCodes } from '../src/lib/career/goalCourses';
import { referenceRoadmap } from '../src/lib/change';
import { checkRoadmap } from '../src/lib/roadmap';
import { RECRUIT_ROW, nowRows, type SoonRow } from '../src/features/home/viewModel';
import { buildStatusViewModel } from '../src/features/status/viewModel';
import { assess } from '../src/lib/engine';
import { cur, han, kim, withStudent } from './fixtures';

const job = (id: string) => loadJobs().find((j) => j.id === id)!;
const plannedCodes = (r: { terms: { term: number; items: { kind: string; code?: string }[] }[] }, from: number) =>
  new Set(r.terms.filter((t) => t.term >= from).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.code ? [i.code] : []))));

describe('목표 과목(goalCourseCodes)', () => {
  it('한다온(FDS 분석가): 지금 조합 과목 가운데 이름에 목표 키워드가 있는 과목, 이미 들은 과목은 빼고', () => {
    const rm = buildInitialRoadmap('han', han);
    const codes = goalCourseCodes(han, rm, cur);
    expect(codes.length).toBeGreaterThan(0);
    for (const c of codes) expect(cur.catalog.has(c)).toBe(true);
    const done = new Set(han.records.map((r) => r.code));
    expect(codes.some((c) => done.has(c))).toBe(false);
    // 목표 패키지의 과목 안에 있다(패키지는 수업 스타일로 맞는 과목도 더 보인다)
    const pkg = careerPackage(job('fds'), han, rm, packageData());
    const inPkg = new Set(pkg.courses.map((c) => c.code));
    for (const c of codes) expect(inPkg.has(c)).toBe(true);
  });

  it('목표가 없거나 비웠으면 빈 목록', () => {
    const rm = buildInitialRoadmap('han', han);
    expect(goalCourseCodes(han, { ...rm, goalJobId: undefined }, cur)).toEqual([]);
    expect(goalCourseCodes(han, { ...rm, goalJobId: 'none' }, cur)).toEqual([]);
  });

  it('체험 학생의 첫 로드맵은 희망 직무를 목표로 적어 둔다', () => {
    expect(buildInitialRoadmap('han', han).goalJobId).toBe('fds');
    expect(buildInitialRoadmap('kim', kim).goalJobId).toBe('fin-data');
  });
});

describe('기준 계획(referenceRoadmap)이 목표 과목을 먼저 넣는다', () => {
  for (const [id, s, jobId] of [['han', han, 'fds'], ['kim', kim, 'fin-data']] as const) {
    it(`${id}: 목표를 넘기면 계획에 든 목표 과목이 같거나 많고, 졸업 시기는 그대로`, () => {
      const rm = { ...buildInitialRoadmap(id, s), chosen: false };
      const first = s.completedTerms + 1;
      const goals = goalCourseCodes(s, rm, cur);
      const without = referenceRoadmap(s, rm, cur).roadmap;
      const withGoal = referenceRoadmap(s, rm, cur, undefined, goals).roadmap;
      const count = (r: typeof without) => [...plannedCodes(r, first)].filter((c) => goals.includes(c)).length;
      expect(count(withGoal)).toBeGreaterThanOrEqual(count(without));
      expect(count(withGoal)).toBeGreaterThan(0);
      expect(checkRoadmap(s, withGoal, cur).graduationTerm).toBe(checkRoadmap(s, without, cur).graduationTerm);
      // 목표 준비 "로드맵에 있음"이 0보다 크다
      const links = goalLinks(careerPackage(job(jobId), s, withGoal, packageData()), withGoal);
      expect(links.planned).toBeGreaterThan(0);
    });
  }
});

describe('자동 배치 이유 칩', () => {
  it('목표 과목은 "목표 준비", 전공으로 인정되지 않아 일반선택 자리면 "목표 때문에 넣음"', () => {
    expect(reasonText({ kind: 'prefer' }, 'primary')).toBe('목표 준비');
    expect(reasonText({ kind: 'prefer' }, 'free')).toBe('목표 때문에 넣음');
    expect(reasonText({ kind: 'required' }, 'primary')).toBe('전공필수');
  });

  it('자동 배치 화면은 로드맵 목표의 과목을 넘기고, 목표 과목 칸에 "목표 준비"가 보인다', () => {
    const rm = buildInitialRoadmap('han', han);
    const screen = buildAutoPlan({ student: han, roadmap: rm, cur, basis: 'now' });
    const goals = new Set(goalCourseCodes(han, rm, cur));
    const rows = screen.plan.terms.flatMap((t) => t.items).filter((i) => i.code && goals.has(i.code));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((i) => i.reason.kind === 'prefer')).toBe(true);
  });

  it('학과·트랙을 바꾸는 기준에는 목표 과목을 먼저 넣지 않는다(지금 조합에서 고른 목표라 바꾼 조합의 전공 자리를 밀어내지 않게)', () => {
    const rm = buildInitialRoadmap('han', han);
    const screen = buildAutoPlan({ student: han, roadmap: rm, cur, basis: 'change', request: { type: 'slot', role: 'secondary', unit: 'track-biz-econ' } });
    expect(screen.basis.id).toBe('change');
    expect(screen.plan.terms.flatMap((t) => t.items).some((i) => i.reason.kind === 'prefer')).toBe(false);
  });
});

describe('졸업요건: 두 트랙 모두 · 함께 인정 과목은 한 번만', () => {
  it('트랙 두 개면 "두 트랙을 모두 채워야 졸업해요(트랙마다 39학점)"', () => {
    const vm = buildStatusViewModel(assess(han, cur), cur);
    expect(vm.bothRequired).toBe('두 트랙을 모두 채워야 졸업해요(트랙마다 39학점)');
  });

  it('두 트랙의 전공필수인 과목(SW설계 및 테스트)을 제1트랙으로 들으면 제2트랙 칸에 "함께 인정 · 이 트랙에서는 세지 않음", 학점은 한 번만', () => {
    const s = withStudent(han, { extraRecords: [{ code: 'V020026', term: '2025-1', grade: 'A0', area: 'primary' }] });
    const before = assess(han, cur).report;
    const after = assess(s, cur).report;
    expect(after.slots[0].earned - before.slots[0].earned).toBe(3);
    expect(after.slots[1].earned).toBe(before.slots[1].earned);
    // 한다온은 이미 웹프로그래밍을 제1트랙 학점으로 셌다(두 트랙 전공필수)
    expect(buildStatusViewModel(assess(han, cur), cur).slots[1].shared).toBe('웹프로그래밍 · 함께 인정 · 이 트랙에서는 세지 않음');
    const vm = buildStatusViewModel(assess(s, cur), cur);
    expect(vm.slots[0].shared).toBeNull();
    expect(vm.slots[1].shared).toBe('웹프로그래밍 등 2과목 · 함께 인정 · 이 트랙에서는 세지 않음');
  });
});

describe('홈 "지금 할 일": 비교과 모집 카드를 한 줄로 합침', () => {
  const soon = (id: string, title: string, daysLeft: number): SoonRow => ({ id, kind: 'recruit-deadline', kindLabel: '', title, when: '', date: '', to: 'activities', unread: true, urgent: false, deadline: true, daysLeft, ids: [id], dday: `D-${daysLeft}`, go: 'todo' }) as SoonRow;

  it('내게 맞는 모집은 마감 순으로 끼어 든다(비교과 칩, D-n)', () => {
    const v = nowRows([soon('a', '가', 1), soon('b', '나', 6)], [], { rows: [] }, 3, { name: '겨울 캠프', daysLeft: 4 });
    expect(v.rows.map((r) => r.title)).toEqual(['가', '겨울 캠프', '나']);
    expect(v.rows[1]).toMatchObject({ id: RECRUIT_ROW, chip: '비교과', when: 'D-4' });
  });

  it('마감 줄에 같은 이름이 있으면 한 번만', () => {
    const v = nowRows([soon('a', '겨울 캠프', 4)], [], { rows: [] }, 3, { name: '겨울 캠프', daysLeft: 4 });
    expect(v.total).toBe(1);
  });
});
