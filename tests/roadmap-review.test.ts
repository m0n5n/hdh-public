// 로드맵 진단(RM-2, lib/roadmap/review.ts): "잘 짠 로드맵인지"를 규칙으로만 판단한다. 점수·등급은 없다.
// 항목별 통과(good)·주의(look)·실패(fix) 사례, 자료가 없을 때 항목이 꺼지는지, 고치는 동작을 본다.
// 계산은 로드맵 점검(checkRoadmap)과 졸업 내비(criticalPath) 결과를 그대로 읽으므로, 진단 값이 그 결과와 같은지도 확인한다.
import { describe, expect, it } from 'vitest';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { ADVISORY_PROBLEMS, checkRoadmap, criticalPath, earliestTermFor, type Roadmap } from '../src/lib/roadmap';
import { LOAD_SPREAD, REVIEW_IDS, reviewRoadmap, type ReviewInput, type ReviewItem, type ReviewTiming } from '../src/lib/roadmap/review';
import { cur } from './fixtures';
import { buildCheckPanel } from '../src/features/roadmap/checkPanel';
import { buildReviewView, reviewOf, reviewSummary, reviewTiming } from '../src/features/roadmap/review';
import { JOB_OF } from '../src/features/demo/data';
import { calendarProfile } from '../src/features/calendar/viewModel';
import { afterDraft, afterFromOther, bookGoalId, jobById, withGoalJob, careerPackage, fitGoal, goalLinks, loadJobs, roadmapGoal, type PackageData } from '../src/lib/career';
import { loadCalendar } from '../src/lib/calendar';
import { loadCertCatalog } from '../src/lib/certifications';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { loadExCatalog } from '../src/lib/extracurricular';
import { loadOperated } from '../src/lib/extracurricular/operated-data';
import { gradData } from '../src/lib/grad';
import { adoptRoadmap, loadSharedRoadmaps } from '../src/lib/roadmap';
import { ko } from '../src/content/ko';

type Id = (typeof STUDENT_ORDER)[number];
function inputOf(id: Id, patch: (r: Roadmap) => Roadmap = (r) => r, extra: Partial<Omit<ReviewInput, 'roadmap' | 'student'>> = {}): ReviewInput & { roadmap: Roadmap } {
  const student = STUDENTS[id];
  const roadmap = patch(buildInitialRoadmap(id, student));
  const check = checkRoadmap(student, roadmap, cur);
  const path = check.combinationError ? null : criticalPath(student, roadmap, cur, { check });
  return {
    student,
    roadmap,
    check,
    path,
    placeOf: (code) => {
      const at = earliestTermFor(student, roadmap, code, cur);
      return at.ok ? at.term : null;
    },
    ...extra,
  };
}
const item = <K extends ReviewItem['id']>(items: ReviewItem[], id: K) => items.find((i) => i.id === id) as Extract<ReviewItem, { id: K }> | undefined;
const dropTerm = (term: number) => (r: Roadmap) => ({ ...r, terms: r.terms.filter((t) => t.term !== term) });

describe('진단 틀', () => {
  it('항목은 정해진 아홉 가지(AM-1에서 이수 학년 · 고르지 않은 과목을 더함)뿐이고, 켜진 항목 + 꺼진 항목 = 아홉. 점수·등급 같은 값은 없다', () => {
    for (const id of STUDENT_ORDER) {
      const r = reviewRoadmap(inputOf(id));
      expect([...r.items.map((i) => i.id), ...r.off].sort(), id).toEqual([...REVIEW_IDS].sort());
      expect(r.counts.good + r.counts.look + r.counts.fix, id).toBe(r.items.length);
      expect(Object.keys(r).sort()).toEqual(['counts', 'items', 'off']);
      for (const i of r.items) expect(['good', 'look', 'fix']).toContain(i.status);
    }
  });

  it('같은 입력에는 같은 결과', () => {
    const a = inputOf('song');
    expect(reviewRoadmap(a)).toEqual(reviewRoadmap(a));
  });

  it('목표·학사제도 자료를 주지 않으면 그 항목은 꺼진다(지어내지 않는다)', () => {
    const r = reviewRoadmap(inputOf('kim'));
    expect(r.off).toContain('goal');
    expect(r.off).toContain('timing');
    expect(reviewRoadmap(inputOf('kim', (x) => x, { goal: { total: 0, done: 0, planned: 0, missing: [] } })).off).toContain('goal');
  });
});

describe('① 졸업: 로드맵 점검 결과 그대로', () => {
  it('다 채우는 로드맵은 좋아요', () => {
    const input = inputOf('kim');
    expect(input.check.complete).toBe(true);
    expect(item(reviewRoadmap(input).items, 'graduation')).toMatchObject({ status: 'good', credits: 0, action: null });
  });

  it('남은 학기를 하나 비우면 고쳐야 해요: 모자란 학점이 점검 결과와 같고, 고치기는 자동 배치 제안', () => {
    const input = inputOf('kim', dropTerm(8));
    expect(input.check.complete).toBe(false);
    const g = item(reviewRoadmap(input).items, 'graduation')!;
    expect(g).toMatchObject({ status: 'fix', credits: input.check.shortfall!.credits, action: { kind: 'auto-fill' } });
    expect(g.credits).toBeGreaterThan(0);
  });

  it('체험 학생 8명: 좋아요 ⇔ 점검이 다 채운다고 본 로드맵', () => {
    for (const id of STUDENT_ORDER) {
      const input = inputOf(id);
      expect(item(reviewRoadmap(input).items, 'graduation')!.status === 'good', id).toBe(input.check.complete);
    }
  });
});

describe('② 학기 부담', () => {
  it('한 학기에 과목을 몰아 한도를 넘기면 고쳐야 해요, 그 학기를 연다', () => {
    const base = inputOf('kim');
    const term = base.student.completedTerms + 2;
    const extra = ['R01F002', 'R010012', 'R010005', 'R010009', 'R010108', 'R01F004', 'R010090', 'CTA0001', 'CTA0002', 'CTA0003'].map((code) => ({ kind: 'course' as const, code, area: 'free' as const, status: 'planned' as const }));
    const input = inputOf('kim', (r) => ({ ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, ...extra] } : t)) }));
    const l = item(reviewRoadmap(input).items, 'load')!;
    expect(l.status).toBe('fix');
    expect(l.overCap).toContain(term);
    expect(l.action).toEqual({ kind: 'open-term', term });
  });

  it('학점 차이가 9학점 이상 벌어지면 살펴봐요(마지막 학기는 견주지 않는다)', () => {
    const base = inputOf('park');
    const future = base.check.terms.filter((t) => !t.past && t.credits > 0);
    expect(future.length).toBeGreaterThanOrEqual(3);
    const thin = future[1].term;
    // 둘째 남은 학기의 과목을 두 개만 남긴다
    const input = inputOf('park', (r) => ({ ...r, terms: r.terms.map((t) => (t.term === thin ? { ...t, items: t.items.filter((i) => i.kind === 'course').slice(0, 2) } : t)) }));
    const l = item(reviewRoadmap(input).items, 'load')!;
    expect(l.spread).toBeGreaterThanOrEqual(LOAD_SPREAD);
    expect(l.uneven).toBe(true);
    expect(l.min!.term).toBe(thin);
    expect(['look', 'fix']).toContain(l.status);
    expect(l.terms).toContain(thin);
  });

  it('학기 학점은 로드맵 점검의 학기 학점과 같다', () => {
    const input = inputOf('choi');
    const l = item(reviewRoadmap(input).items, 'load')!;
    const of = (term: number) => input.check.terms.find((t) => t.term === term)!;
    expect(l.max!.credits).toBe(of(l.max!.term).credits + of(l.max!.term).outsideCapCredits);
    expect(l.min!.credits).toBe(of(l.min!.term).credits + of(l.min!.term).outsideCapCredits);
  });

  it('남은 학기에 과목이 하나도 없으면 꺼진다', () => {
    const input = inputOf('kim', (r) => ({ ...r, terms: r.terms.filter((t) => t.term <= 5) }));
    expect(reviewRoadmap(input).off).toContain('load');
  });
});

describe('③ 놓치면 밀리는 과목: 졸업 내비 결과 그대로', () => {
  it('늦게 넣은 필수가 있으면 고쳐야 해요, 없고 여유 없는 필수가 빠져 있으면 살펴봐요, 둘 다 없으면 좋아요', () => {
    for (const id of STUDENT_ORDER) {
      const input = inputOf(id);
      const c = item(reviewRoadmap(input).items, 'critical');
      if (!c) continue;
      const late = input.path!.nodes.filter((n) => n.late && n.planned !== null && n.delayTerms > 0);
      const unplaced = input.path!.nodes.filter((n) => n.planned === null && n.oneYear && !n.noOffering);
      expect(c.late.map((x) => x.code), id).toEqual(late.map((n) => n.code));
      expect(c.unplaced.map((x) => x.code), id).toEqual(unplaced.map((n) => n.code));
      expect(c.status, id).toBe(late.length > 0 ? 'fix' : unplaced.length > 0 ? 'look' : 'good');
    }
  });

  it('한 학기에만 열리는 필수를 로드맵에서 빼면 걸리고, 고치기는 넣을 수 있는 가장 이른 학기에 넣기', () => {
    const base = inputOf('park');
    const node = base.path!.nodes.find((n) => n.planned !== null && n.source === 'major' && n.offered.length === 1 && n.slack === 0);
    if (!node) return;
    const input = inputOf('park', (r) => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => !(i.kind === 'course' && i.code === node.code && t.term > base.student.completedTerms)) })) }));
    const c = item(reviewRoadmap(input).items, 'critical')!;
    const hit = c.unplaced.find((u) => u.code === node.code);
    if (!hit) return;
    expect(['look', 'fix']).toContain(c.status);
    if (c.status === 'look' && c.unplaced[0].addTo !== null) expect(c.action).toEqual({ kind: 'add-course', term: c.unplaced[0].addTo, code: c.unplaced[0].code, area: c.unplaced[0].area });
  });
});

describe('④ 비교과', () => {
  it('졸업 기준까지 모자라면 고쳐야 해요(모자란 포인트는 점검 결과), 고치기는 모자란 만큼 채우기', () => {
    const input = inputOf('kim', (r) => ({ ...r, terms: r.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'activity') })) }));
    const p = item(reviewRoadmap(input).items, 'points')!;
    if (input.check.shortfall!.points > 0) expect(p).toMatchObject({ status: 'fix', short: input.check.shortfall!.points, action: { kind: 'fill-points' } });
    else expect(p.status).toBe('good');
  });

  it('체험 학생 8명: 모자란 포인트와 사라지는 포인트가 점검 결과와 같다', () => {
    for (const id of STUDENT_ORDER) {
      const input = inputOf(id);
      const p = item(reviewRoadmap(input).items, 'points')!;
      const lost = input.check.problems.reduce((a, x) => a + (x.kind === 'over-point-cap' && x.term > input.student.completedTerms ? x.lost : 0), 0);
      expect(p.short, id).toBe(input.check.shortfall!.points);
      expect(p.lost, id).toBe(lost);
      expect(p.status, id).toBe(p.short > 0 ? 'fix' : lost > 0 ? 'look' : 'good');
    }
  });
});

describe('⑤ 목표 연결 · ⑥ 학사제도 시기 · ⑦ 졸업 뒤', () => {
  it('목표: 빠진 것이 있으면 살펴봐요(고치기 = 목표에 맞춰 정리하기), 다 있으면 좋아요', () => {
    const missing = [{ kind: 'course', key: 'X', name: '가상 과목' }];
    expect(item(reviewRoadmap(inputOf('kim', (x) => x, { goal: { total: 5, done: 2, planned: 2, missing } })).items, 'goal')).toMatchObject({ status: 'look', total: 5, done: 2, planned: 2, missing, action: { kind: 'fit-goal' } });
    expect(item(reviewRoadmap(inputOf('kim', (x) => x, { goal: { total: 5, done: 2, planned: 3, missing: [] } })).items, 'goal')).toMatchObject({ status: 'good', action: null });
  });

  it('학사제도: 신청하려는 학기가 신청 가능 학기 밖이면 고쳐야 해요, 안이면 좋아요', () => {
    const plan = (term: number): ReviewTiming => ({ kind: 'track-change', term, range: { from: 3, to: 7 }, unitName: '융합보안학과' });
    expect(item(reviewRoadmap(inputOf('song', (x) => x, { timing: [plan(7)] })).items, 'timing')).toMatchObject({ status: 'good', action: null, plans: [{ ok: true }] });
    expect(item(reviewRoadmap(inputOf('song', (x) => x, { timing: [plan(8)] })).items, 'timing')).toMatchObject({ status: 'fix', action: { kind: 'check-change' }, plans: [{ ok: false }] });
  });

  it('졸업 뒤: 졸업 후 5년이 비어 있으면 살펴봐요(고치기 = 졸업 후 5년 적기), 한 줄 있고 4학년에 교외활동이 있으면 좋아요', () => {
    const empty = item(reviewRoadmap(inputOf('oh')).items, 'after')!;
    expect(empty).toMatchObject({ status: 'look', filled: 0, action: { kind: 'edit-after' } });
    const prep = { kind: 'external' as const, name: '포트폴리오 정리', status: 'planned' as const };
    const filled = inputOf('oh', (r) => ({ ...r, afterGraduation: [{ year: 1, text: '보안 직무로 시작' }], terms: r.terms.map((t) => (t.term === 7 ? { ...t, items: [...t.items, prep] } : t)) }));
    expect(item(reviewRoadmap(filled).items, 'after')).toMatchObject({ status: 'good', filled: 1, seniorPrep: 1, action: null });
    const noPrep = inputOf('oh', (r) => ({ ...r, afterGraduation: [{ year: 1, text: '보안 직무로 시작' }] }));
    expect(item(reviewRoadmap(noPrep).items, 'after')).toMatchObject({ status: 'look', seniorPrep: 0, action: { kind: 'open-term', term: 7 } });
  });
});

describe('막는 문제만 센다', () => {
  it('안내만 하는 경고(권장 선수과목·최근 미개설 등)는 졸업 항목의 고칠 곳으로 세지 않는다', () => {
    for (const id of STUDENT_ORDER) {
      const input = inputOf(id);
      const g = item(reviewRoadmap(input).items, 'graduation')!;
      expect(g.blocking, id).toBe(input.check.problems.filter((p) => p.term > input.student.completedTerms && !ADVISORY_PROBLEMS.has(p.kind)).length);
    }
  });
});

// ---------- 화면 값(features/roadmap/review.ts) · 목표에서 거꾸로 채우기 · 졸업 후 5년 초안 ----------

const data: PackageData = { cur, certs: loadCertCatalog(), ex: loadExCatalog(), operated: loadOperated(), styles: loadCourseStyles(), grad: gradData() };
const TODAY = '2026-12-01';

/** 로드맵 화면과 같은 방식: 점검판의 계산 기준(바꾸려는 계획이 있으면 바꿀 트랙 기준)으로 진단한다 */
/** basis를 주지 않으면 화면의 기본(지금 트랙 기준, AC-1) */
function screenReview(id: Id, basis?: 'current' | 'planned') {
  const student = STUDENTS[id];
  const roadmap = buildInitialRoadmap(id, student);
  const goal = roadmapGoal(roadmap, JOB_OF[id]);
  const pkg = goal.kind === 'job' ? careerPackage(goal.job, student, roadmap, data) : null;
  const links = pkg ? goalLinks(pkg, roadmap) : null;
  const panel = buildCheckPanel({ student, roadmap, cur, basis });
  const path = panel.check.combinationError ? null : criticalPath(student, panel.roadmap, cur, { check: panel.check });
  const review = reviewOf({ student, roadmap: panel.roadmap, cur, check: panel.check, path, links });
  return { student, roadmap, goal, pkg, links, panel, review, view: buildReviewView(review, cur, panel.outcome?.reason ?? null) };
}

describe('진단 화면 값', () => {
  // AM-1: 이수 학년 · 고르지 않은 과목 두 항목이 늘고(7 → 9), 전공기초·전공필수가 "몰려 있어요"인 기준이 4과목에서 4과목 초과로 바뀌어(자동 배치의 상한과 같은 값) 학기 부담이 좋아요가 됐다
  it('송바름(기본 = 지금 트랙 기준, AC-1): 졸업 항목은 좋아요이고 고쳐야 할 것이 없다(홈·졸업 내비와 같은 판정)', () => {
    const { view, panel } = screenReview('song');
    expect(panel.basis!.selected).toBe('current');
    expect(panel.basis!.notice).toBeNull();
    expect(view.summary).toBe('9개 중 8개는 좋아요 · 1개는 살펴봐요');
    expect(view.cards.find((c) => c.id === 'graduation')!.status).toBe('good');
  });

  it('송바름(바꿀 트랙 기준을 골랐을 때): 맨 위 한 문장은 "9개 중 6개는 좋아요 · 2개는 살펴봐요 · 1개는 고쳐야 해요", 졸업 항목의 까닭은 목표 머리의 결론과 같다', () => {
    const { view, panel, review } = screenReview('song', 'planned');
    expect(review.off).toEqual([]);
    expect(view.summary).toBe('9개 중 6개는 좋아요 · 2개는 살펴봐요 · 1개는 고쳐야 해요');
    expect(view.worst).toBe('fix');
    const g = view.cards.find((c) => c.id === 'graduation')!;
    expect(g.status).toBe('fix');
    expect(g.text).toBe(ko.roadmapReview.graduation.fix(panel.outcome!.reason!));
    expect(g.action).toMatchObject({ label: '자동으로 채운 안 보기', run: { kind: 'auto-fill' } });
    // 카드 순서: 고쳐야 해요 → 살펴봐요 → 좋아요
    expect(view.cards.map((c) => c.status)).toEqual(['fix', 'look', 'look', 'good', 'good', 'good', 'good', 'good', 'good']);
    expect(view.cards.find((c) => c.id === 'timing')!.text).toBe('융합보안학과로 바꾸기 신청(4학년 1학기)이 신청할 수 있는 학기(3~7학기) 안이에요');
  });

  it('체험 학생 8명: 졸업 항목이 좋아요인 것과 목표 머리의 결론이 "지금 계획이면 …"인 것이 같다(결론과 진단이 다른 말을 하지 않는다)', () => {
    for (const id of STUDENT_ORDER) {
      const { view, panel } = screenReview(id);
      expect(view.cards.find((c) => c.id === 'graduation')!.status === 'good', id).toBe(panel.outcome!.complete);
      expect(view.summary, id).toMatch(/^\d개 (모두 좋아요|중 )/);
      expect(view.summary, id).not.toMatch(/점|등급|%/);
      for (const c of view.cards) {
        expect(c.text.length, `${id}:${c.id}`).toBeGreaterThan(0);
        if (c.status === 'good') expect(c.action, `${id}:${c.id}`).toBeNull();
      }
    }
  });

  it('목표가 없는 학생은 목표 연결이, 바꿀 계획이 없는 학생은 학사제도 시기가 "자료가 없어 보지 않은 항목"으로 적힌다', () => {
    const { view, review } = screenReview('oh');
    expect(review.off).toEqual(['goal', 'timing']);
    expect(view.off).toBe('자료가 없어 보지 않은 항목: 목표 연결, 학사제도 시기');
    expect(view.cards).toHaveLength(7);
  });

  it('바꾸려는 계획의 신청 학기와 신청할 수 있는 학기는 학생 기록과 신청 기준(change-rules)에서 온다', () => {
    const song = STUDENTS.song;
    const t = reviewTiming(song, buildInitialRoadmap('song', song), cur);
    expect(t).toEqual([{ kind: 'track-change', term: 7, range: calendarProfile(song, cur).trackChange, unitName: '융합보안학과' }]);
    expect(reviewTiming(STUDENTS.kim, buildInitialRoadmap('kim', STUDENTS.kim), cur)).toEqual([]);
  });

  it('선배·추천 로드맵을 가져올 때와 공개할 때: 같은 규칙의 요약 한 줄과 좋아요가 아닌 항목의 이유', () => {
    const student = STUDENTS.kim;
    for (const src of loadSharedRoadmaps()) {
      let roadmap;
      try {
        roadmap = adoptRoadmap(src, student, cur, 'preview').roadmap;
      } catch {
        continue;
      }
      const s = reviewSummary({ student, roadmap, cur })!;
      const r = reviewOf({ student, roadmap, cur });
      expect(s.summary).toBe(ko.roadmapReview.summary(r.items.length, r.counts.good, r.counts.look, r.counts.fix));
      expect(s.issues).toHaveLength(r.counts.look + r.counts.fix);
    }
    const mine = reviewSummary({ student, roadmap: buildInitialRoadmap('kim', student), cur })!;
    expect(mine.short).toMatch(/^진단 \d개: 좋아요 \d · 살펴봐요 \d · 고쳐야 해요 \d$/);
  });
});

describe('목표에서 거꾸로 채우기(fitGoal)', () => {
  const ctxOf = (id: Id) => ({ cal: loadCalendar(), profile: calendarProfile(STUDENTS[id], cur), today: TODAY });

  it('놓아 본 안은 원본을 바꾸지 않고, 넣은 수·바뀌는 학기·졸업 학기(로드맵 점검)를 돌려준다', () => {
    const { student, roadmap, pkg } = screenReview('kim');
    const before = JSON.stringify(roadmap);
    const fit = fitGoal(pkg!, student, roadmap, data, ctxOf('kim'), cur);
    expect(JSON.stringify(roadmap)).toBe(before);
    expect(fit.before.term).toBe(checkRoadmap(student, roadmap, cur).graduationTerm);
    expect(fit.after.term).toBe(checkRoadmap(student, fit.plan.roadmap, cur).graduationTerm);
    expect(fit.delayedTerms).toBe(Math.max(0, fit.after.term - fit.before.term));
    expect(fit.terms).toEqual([...new Set(fit.plan.placements.flatMap((p) => (p.term !== null ? [p.term] : [])))].sort((a, b) => a - b));
    for (const t of fit.terms) expect(t).toBeGreaterThan(student.completedTerms);
  });

  it('받아들이면 목표 연결의 빠진 것이 줄어든다(넣은 것이 있을 때)', () => {
    for (const id of ['kim', 'song', 'park'] as const) {
      const { student, roadmap, pkg, links } = screenReview(id);
      const fit = fitGoal(pkg!, student, roadmap, data, ctxOf(id), cur);
      const after = goalLinks(careerPackage(roadmapGoal(roadmap, JOB_OF[id]).kind === 'job' ? loadJobs().find((j) => j.id === JOB_OF[id])! : loadJobs()[0], student, fit.plan.roadmap, data), fit.plan.roadmap);
      if (fit.plan.added > 0) expect(after.missing, id).toBeLessThan(links!.missing);
      else expect(after.missing, id).toBe(links!.missing);
    }
  });
});

describe('졸업 후 5년 초안(afterDraft): 자료에 있는 것만', () => {
  const job = (id: string) => loadJobs().find((j) => j.id === id)!;

  it('목표와 같은 희망 진로의 졸업 동문 로드맵이 있으면 그 졸업 후 계획을 원문 그대로 연차에 둔다', () => {
    const { pkg, links } = screenReview('kim');
    const d = afterDraft(job('fin-data'), pkg!, links);
    const alumni = loadSharedRoadmaps().find((r) => r.id === 'shared-alumni-findata')!;
    const shared = d.lines.filter((l) => l.kind === 'shared');
    expect(shared.map((l) => [l.year, l.kind === 'shared' ? l.text : ''])).toEqual(alumni.afterGraduation.map((a) => [a.year, a.text]));
    for (const l of shared) if (l.kind === 'shared') expect(l.origin).toBe('alumni');
    // 한 연차에 한 줄, 1~5년 안
    expect(new Set(d.lines.map((l) => l.year)).size).toBe(d.lines.length);
    for (const l of d.lines) expect(l.year >= 1 && l.year <= 5).toBe(true);
  });

  it('자격증·대학원 줄은 목표 패키지에 있는 이름만 쓴다', () => {
    for (const id of ['kim', 'song', 'park', 'choi'] as const) {
      const { pkg, links, goal } = screenReview(id);
      if (goal.kind !== 'job') continue;
      const d = afterDraft(goal.job, pkg!, links);
      for (const l of d.lines) {
        if (l.kind === 'cert') expect(pkg!.certs.map((c) => c.name), id).toContain(l.name);
        if (l.kind === 'grad') expect(pkg!.grad.map((g) => g.name), id).toContain(l.name);
      }
    }
  });

  it('이어지는 자료가 하나도 없으면 비어 있다고 알려 준다(화면은 빈칸 채우기 틀만)', () => {
    const d = afterDraft(job('museum'), { certs: [], grad: [] }, null, []);
    expect(d).toEqual({ lines: [], empty: true });
    expect(ko.roadmapReview.afterDraft.template).toHaveLength(5);
    // 희망 진로가 다른 로드맵의 계획은 낱말이 겹쳐도 가져오지 않는다(D-055)
    expect(afterDraft(jobById(bookGoalId('글로벌 데이터서비스 전문가'))!, { certs: [], grad: [] }, null).lines).toEqual([]);
    // 목표를 바꾸면 예전 목표에서 적은 5년 계획이라고 알리고, 되돌리면 알리지 않는다
    const kim = screenReview('kim').roadmap;
    const moved = withGoalJob(kim, 'ux');
    expect(afterFromOther(moved)).toBe('금융 데이터 분석가');
    expect(afterFromOther(withGoalJob(moved, 'fin-data'))).toBeNull();
    expect(afterFromOther(withGoalJob({ ...kim, afterGraduation: [] }, 'ux'))).toBeNull();
  });
});
