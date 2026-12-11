// AC-1(2026-12-02) "답은 하나": 같은 학생이면 화면마다 같은 졸업 시기·남은 학점·목표 준비 수가 나오고, 지난 일은 할 일로 남지 않는다.
// 2026-12-02 배포 화면(#song)에서 찾은 어긋남을 고친 뒤의 기대값이다(docs/demo-check.md).
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildInitialRoadmap, JOB_OF } from '../src/features/demo/data';
import { buildCycleView, compactCycleRows, splitCycleRows } from '../src/features/home/viewModel';
import { expectedGraduation } from '../src/features/numbers';
import { buildCheckPanel } from '../src/features/roadmap/checkPanel';
import { buildGoalHead, graduationSentence, prepLine } from '../src/features/roadmap/goal';
import { buildReviewView, reviewOf } from '../src/features/roadmap/review';
import { buildTermCheck } from '../src/features/roadmap/termCheck';
import { planSummaryBase, planSummaryOf } from '../src/features/summary/compute';
import { checklistFor, checklistProgress, cycleNow, loadCalendar, loadChecklist } from '../src/lib/calendar';
import { careerPackage, goalLinks, roadmapGoal } from '../src/lib/career';
import { referenceRoadmap } from '../src/lib/change';
import { assess, passedCodes } from '../src/lib/engine';
import { consultCardOf } from '../src/features/consult/card';
import { criticalPath } from '../src/lib/roadmap';
import { demoStudents, DEMO_STUDENT_IDS, type DemoStudentId } from '../src/lib/school';
import { packageData } from '../src/features/career/components/Career';
import { cur } from './fixtures';

const STUDENTS = demoStudents();

function screens(id: DemoStudentId) {
  const student = STUDENTS[id];
  const ref = referenceRoadmap(student, buildInitialRoadmap(id, student), cur, ko.autoPlan.customName);
  const roadmap = ref.roadmap;
  const input = { student, representative: roadmap, reference: ref, isDept: false, cur };
  const base = planSummaryBase(input);
  const home = planSummaryOf(input, base);
  const panel = buildCheckPanel({ student, roadmap, cur });
  const goal = roadmapGoal(roadmap, JOB_OF[id]);
  const links = goal.kind === 'job' ? goalLinks(careerPackage(goal.job, student, roadmap, packageData()), roadmap) : null;
  const head = buildGoalHead({ goal, links, panel });
  const path = panel.check.combinationError ? null : criticalPath(student, panel.roadmap, cur, { check: panel.check });
  const review = buildReviewView(reviewOf({ student, roadmap: panel.roadmap, cur, check: panel.check, path, links }), cur, panel.outcome?.reason ?? null);
  return { student, roadmap, ref, base, home, panel, head, links, review, path };
}

describe('찾은 것 1: 홈과 로드맵 머리의 졸업 시기가 같다(체험 학생 8명)', () => {
  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s', (id) => {
    const x = screens(id);
    const home = expectedGraduation(x.base.nav, x.base.regular).degree;
    expect(x.home.when.degree).toBe(home);
    // 로드맵 머리의 결론 한 문장(기본 기준)에 나오는 연월이 홈과 같다
    expect(x.panel.basis?.selected ?? 'current').toBe('current');
    expect(graduationSentence(x.panel.outcome, x.panel.headline).match(/\d{4}년 \d{1,2}월/)?.[0], '로드맵 머리').toBe(home);
    expect(x.head.conclusion.match(/\d{4}년 \d{1,2}월/g), '결론에 연월은 한 번').toEqual([home]);
  });

  it('#song: 예전에는 로드맵만 2029년 8월(바꿀 트랙 기준)이었다. 이제 둘 다 2028년 8월이고, 바꿀 트랙 기준은 골랐을 때만', () => {
    const x = screens('song');
    expect(x.home.when.degree).toBe('2028년 8월');
    expect(x.head.conclusion).toBe('지금 계획이면 2028년 8월 졸업이에요');
    const planned = buildCheckPanel({ student: x.student, roadmap: x.roadmap, cur, basis: 'planned' });
    expect(planned.basis!.notice).toBe('바꿀 트랙 기준(융합보안학과)으로 보는 중');
    expect(graduationSentence(planned.outcome, planned.headline)).toContain('2029년 8월');
  });
});

describe('찾은 것 2: 한 카드 안의 학점은 같은 기준(전공 a / b에서 b − a = 남은 전공 학점)', () => {
  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s', (id) => {
    const { home, base } = screens(id);
    const m = home.creditLine!.match(/전공 (\d+) \/ (\d+)/)!;
    const left = base.report.slots.reduce((a, s) => a + Math.max(0, s.required - s.earned), 0);
    expect(Number(m[2]) - Number(m[1]), home.creditLine!).toBe(left);
    if (left > 0) expect(home.left.text).toContain(`전공 ${left}학점`);
    const t = home.creditLine!.match(/총학점 (\d+) \/ (\d+)/)!;
    expect(Number(t[1])).toBe(Math.min(base.report.total.earned, base.report.total.required));
    // 기준은 카드에 한 번: "… · 2026-2학기 포함 기준"
    expect(home.basisText).toMatch(/^(자동으로 짠 계획|내 로드맵) · \d{4}-[12]학기(?: 포함|까지) 기준$/);
  });

  it('#song: 전공 27 / 78 → 51학점 남음(예전에는 "전공 n학점 남았어요" 아래 직전 학기까지 전공 학점을 따로 보였다)', () => {
    const { home } = screens('song');
    expect(home.left.text).toBe('전공 51학점이 남았어요');
    expect(home.creditLine).toContain('전공 27 / 78');
    expect(home.basisText).toBe('자동으로 짠 계획 · 2026-2학기 포함 기준');
  });
});

describe('찾은 것 7: 목표 준비는 셈법 하나(전체 = 마침 + 로드맵에 있음 + 없음)', () => {
  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s', (id) => {
    const { head, links, review } = screens(id);
    if (!links || links.total === 0) return expect(head.prep).toBeNull();
    expect(links.done + links.planned + links.missing).toBe(links.total);
    expect(head.note).toBe(prepLine(links));
    expect(head.note).toBe(`목표 준비 ${links.total}개 · 마침 ${links.done} · 로드맵에 있음 ${links.planned} · 없음 ${links.missing}`);
    // 결론 한 문장에는 목표 준비 숫자를 섞지 않는다
    expect(head.conclusion).not.toContain('목표 준비');
    // 진단은 머리의 "없음" 수와 같은 수만 이름과 함께 말한다
    const card = review.cards.find((c) => c.id === 'goal');
    if (card && links.missing > 0) expect(card.text.startsWith(`로드맵에 없는 목표 준비 ${links.missing}개`)).toBe(true);
    if (card && links.missing === 0) expect(card.text).toBe('목표 준비가 모두 로드맵에 있어요');
  });
});

describe('찾은 것 5: 기간이 지난 체크리스트 항목은 할 일로 남지 않는다', () => {
  const cal = loadCalendar();
  const items = loadChecklist();
  const viewAt = (today: string, checked: string[] = []) => {
    const now = cycleNow(cal, today);
    if (!now.known) throw new Error(`학사일정에 없는 날: ${today}`);
    return buildCycleView(now, checklistFor(items, cal, now, checked, today));
  };

  it('2026-12-02(학기 중): "수강 포기 기한 확인 · 9.9~9.10"은 지남, 홈에는 앞으로 할 것만', () => {
    const v = viewAt('2026-12-02');
    const drop = v.rows.find((r) => r.date?.includes('9.9~9.10'))!;
    expect(drop.past).toBe(true);
    expect(compactCycleRows(v, 3).some((r) => r.id === drop.id)).toBe(false);
    const past = splitCycleRows(v).past;
    expect(past.map((r) => r.id)).toContain(drop.id);
    // 홈에 보이는 항목과 지난 항목은 겹치지 않는다
    expect(compactCycleRows(v, 9).filter((r) => past.some((x) => x.id === r.id))).toEqual([]);
    // 진행 수는 앞으로 할 수 있는 것만 센다
    expect(v.progress.total).toBe(v.rows.length - past.length);
    expect(v.progress.text).toBe(`체크 0 / ${v.rows.length - past.length}`);
  });

  it('2026-09-08(포기 기간 전날): 같은 항목이 할 일로 보인다', () => {
    const v = viewAt('2026-09-08');
    const drop = v.rows.find((r) => r.date?.includes('9.9~9.10'))!;
    expect(drop.past).toBe(false);
    expect(compactCycleRows(v, 9).some((r) => r.id === drop.id)).toBe(true);
  });

  it('기간 마지막 날은 아직 지나지 않았고, 다음 날부터 지남', () => {
    expect(viewAt('2026-09-10').rows.find((r) => r.date?.includes('9.9~9.10'))!.past).toBe(false);
    expect(viewAt('2026-09-11').rows.find((r) => r.date?.includes('9.9~9.10'))!.past).toBe(true);
  });

  it('지났어도 체크한 항목은 한 것으로 남는다', () => {
    const base = viewAt('2026-12-02');
    const id = base.rows.find((r) => r.past)!.id;
    const v = viewAt('2026-12-02', [id]);
    expect(v.rows.find((r) => r.id === id)).toMatchObject({ done: true, past: false });
    expect(v.progress.done).toBe(1);
    expect(v.progress.total).toBe(v.rows.filter((r) => !r.past).length);
  });

  it('날짜를 하루씩 옮겨도(2026-09-05 ~ 2027-02-28) 홈에 지난 항목이 나오지 않는다', () => {
    for (let t = Date.UTC(2026, 8, 5); t <= Date.UTC(2027, 1, 28); t += 86_400_000) {
      const today = new Date(t).toISOString().slice(0, 10);
      const now = cycleNow(cal, today);
      if (!now.known) continue;
      const entries = checklistFor(items, cal, now, [], today);
      const v = buildCycleView(now, entries);
      for (const r of compactCycleRows(v, 9)) {
        const e = entries.find((x) => x.id === r.id)!;
        if (e.event) expect(e.event.end >= today, `${today} ${r.label} ${r.date}`).toBe(true);
      }
      expect(checklistProgress(entries).total).toBe(v.progress.total);
    }
  });
});

describe('찾은 것 6: 학기 중에는 달성률(%) 대신 상태 개수', () => {
  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s', (id) => {
    const { student, roadmap, path } = screens(id);
    const v = buildTermCheck({ student, roadmap, cur, path, passed: passedCodes(cur, student) });
    expect(v.rate.done + v.rate.doing + v.rate.todo).toBe(v.rate.total);
    if (v.rate.doing > 0) {
      expect(v.rate.final).toBe(false);
      expect(v.rate.text).not.toContain('%');
      expect(v.rate.text).toContain(`하는 중 ${v.rate.doing}`);
    }
  });

  it('하는 중인 것이 없을 때(성적 반영 뒤)에만 "달성률 n%"', () => {
    const { student, roadmap } = screens('kim');
    const term = student.completedTerms + 1;
    const codes = roadmap.terms.find((t) => t.term === term)!.items.flatMap((i) => (i.kind === 'course' ? [i.code] : []));
    const done = { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((i) => i.kind === 'course').map((i) => ({ ...i, status: 'planned' as const })) } : t)) };
    const v = buildTermCheck({ student, roadmap: done, cur, path: null, passed: new Set(codes) });
    expect(v.rate).toMatchObject({ final: true, doing: 0, text: '달성률 100%' });
  });
});

describe('더 찾은 것: 상담 카드의 남은 학점·총학점·졸업 학기도 홈과 같다', () => {
  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s', (id) => {
    const { student, roadmap, base } = screens(id);
    const card = consultCardOf({ student, assessment: assess(student, cur), representative: roadmap, cur });
    expect(card.credits!.remaining).toBe(base.report.remaining.credits);
    expect(card.credits!.total[0]).toBe(base.report.total.earned);
    expect(card.credits!.graduationTerm).toBe(base.nav.graduation.term);
  });
});
