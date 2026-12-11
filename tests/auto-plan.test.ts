// 학년·학기별 자동 배치(P-1)와 남은 정규 학기(추가 요청 1). 기대값은 2026-11-28에 손으로 센 값:
// 송바름은 5학기를 다녔고 2026-2(6학기째)를 수강 중이라 정규 남은 학기는 2027-1·2027-2 두 개, 정규 마지막 학기 2027-2 → 2028년 2월 졸업.
// 융합보안학과로 바꾸면 남은 42학점(졸업 전망과 같은 값)을 18학점 두 학기(36)에 다 넣을 수 없어 계절학기 6학점이 있어야 한다(tests/song-bareum.test.ts의 seasonal 6).
import { describe, expect, it } from 'vitest';
import { adoptAutoPlan, autoBases, autoPlanFor, graduationOutlook } from '../src/lib/change';
import { variantStudent } from '../src/lib/compare';
import { checkRoadmap, inProgressOf, isExtraTerm, regularTerms, type AutoPlan, type InProgressCourse } from '../src/lib/roadmap';
import { cur, kim, lee, park, roadmapFor, oh, withStudent, song } from './fixtures';

const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const enrolled = (term: number, list: InProgressCourse[]) => [{ term, items: list.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) }];
const songRoadmap = roadmapFor(song, enrolled(6, NOW));
const TO_SECURITY = { type: 'slot', role: 'secondary', unit: 'dept-convergence-security' } as const;

/** 계획의 모든 과목이 그 학기에 열리고, 학기 한도를 넘지 않고, 같은 과목이 두 번 없고, 이미 들은 과목이 없다 */
function expectValid(plan: AutoPlan, passed: Set<string>) {
  const codes: string[] = [];
  for (const t of plan.terms) {
    expect(t.credits).toBeLessThanOrEqual(t.cap);
    for (const i of t.items) {
      if (!i.code) continue;
      codes.push(i.code);
      expect(cur.catalog.get(i.code)!.offered, `${i.code}는 ${t.calendar.year}-${t.calendar.semester}에 열려야 한다`).toContain(t.calendar.semester);
      expect(passed.has(i.code)).toBe(false);
    }
  }
  expect(new Set(codes).size).toBe(codes.length);
}

describe('남은 정규 학기: 정규 8학기 기준(다닌 학기·수강 중 학기를 빼고, 휴학은 세지 않음)', () => {
  it('송바름: 5학기 다님 + 2026-2 수강 중 → 2027-1·2027-2 두 학기, 정규 마지막 학기 2027-2 → 2028년 2월', () => {
    const r = regularTerms(song, songRoadmap);
    expect([r.attending, r.terms, r.count, r.target]).toEqual([6, [7, 8], 2, 8]);
    expect([r.graduation.calendar, r.graduation.degree]).toEqual([
      { year: 2027, semester: 2 },
      { year: 2028, month: 2 },
    ]);
    // 휴학 6학기(2022-2부터 4, 2025-1부터 2)는 세지 않는다
    expect(song.pastLeaves?.reduce((a, l) => a + l.terms, 0)).toBe(6);
  });

  it('수강 중 항목이 없으면 이번 학기도 남은 학기로 센다(로드맵에서 아직 고칠 수 있는 학기)', () => {
    expect(regularTerms(song, roadmapFor(song)).count).toBe(3);
  });

  it('군휴학 뒤 복학한 학생(오누리, 4학기 다님 + 2026-2 수강 중): 남은 3학기, 정규 마지막 학기 2028-1 → 2028년 8월', () => {
    const r = regularTerms(oh, roadmapFor(oh, enrolled(5, [{ code: 'Y040010', area: 'primary' }])));
    expect([r.count, r.graduation.calendar, r.graduation.degree]).toEqual([3, { year: 2028, semester: 1 }, { year: 2028, month: 8 }]);
  });

  it('지금 휴학 중인 학생(5학기 다님, 2027-2 복학): 남은 3학기, 휴학한 학기는 세지 않고 졸업 달력만 밀린다', () => {
    const onLeave = withStudent(kim, { upcomingTerm: '2027-2' });
    const r = regularTerms(onLeave, roadmapFor(onLeave));
    expect([r.attending, r.terms, r.graduation.calendar]).toEqual([null, [6, 7, 8], { year: 2028, semester: 2 }]);
  });

  it('1학년 학생(이새로이, 1학기 다님): 수강 중이면 6학기, 아니면 7학기', () => {
    expect(regularTerms(lee, roadmapFor(lee)).count).toBe(7);
    expect(regularTerms(lee, roadmapFor(lee, enrolled(2, [{ code: 'CTS0007', area: 'free' }]))).count).toBe(6);
  });

  it('정규 마지막 학기 뒤는 추가 학기', () => {
    expect([8, 9, 10].map(isExtraTerm)).toEqual([false, true, true]);
  });
});

describe('자동 배치: 송바름, 융합보안학과로 바꾸면', () => {
  const bases = autoBases(song, songRoadmap, cur);
  const change = bases.find((b) => b.id === 'change')!;
  const result = autoPlanFor(song, songRoadmap, change, cur);
  const outlook = graduationOutlook(song, cur, { inProgress: inProgressOf(song, songRoadmap), request: TO_SECURITY });
  const passed = new Set(change.student.records.map((r) => r.code));

  it('기준은 지금 조합과 바꾸려는 계획(plannedChange) 두 개', () => {
    expect(bases.map((b) => b.id)).toEqual(['now', 'change']);
    expect(change.student.slots.secondary).toBe('dept-convergence-security');
  });

  it('시작 숫자는 졸업 전망(트랙 바꾸면? 비교)과 같다: 남은 42학점, 남은 전공 42학점', () => {
    expect(result.main.start).toEqual({ remainingCredits: outlook.remainingCredits, majorRemaining: outlook.majorRemaining });
    expect(result.main.start).toEqual({ remainingCredits: 42, majorRemaining: 42 });
  });

  it('2027-1·2027-2 두 학기만 쓰고, 학기 한도 18을 넘지 않고, 열리는 학기에만 넣는다', () => {
    expect(result.main.terms.map((t) => `${t.calendar.year}-${t.calendar.semester}`)).toEqual(['2027-1', '2027-2']);
    expect(result.main.terms.map((t) => [t.credits, t.cap])).toEqual([
      [18, 18],
      [18, 18],
    ]);
    expectValid(result.main, passed);
  });

  it('남은 전공필수(융합보안 5과목 + 금융·데이터분석 1과목)를 먼저 넣는다', () => {
    const required = result.main.terms.flatMap((t) => t.items.filter((i) => i.category === '전공필수').map((i) => i.code));
    expect(required).toHaveLength(6);
    const credits = (area: string) => result.main.terms.flatMap((t) => t.items).filter((i) => i.area === area && i.category === '전공필수').reduce((a, i) => a + i.credits, 0);
    expect([credits('primary'), credits('secondary')]).toEqual([3, 15]);
  });

  it('18학점 두 학기로는 6학점이 모자라(졸업 전망 seasonal 6) 목표 학기엔 어렵고, 대안 두 개가 나온다', () => {
    expect(outlook).toMatchObject({ verdict: 'seasonal', seasonalCredits: 6 });
    expect(result.main.verdict.ok).toBe(false);
    expect(result.main.unmet.filter((u) => u.kind === 'course' || u.kind === 'credits').reduce((a, u) => a + ('credits' in u ? u.credits : 0), 0)).toBe(6);
    expect(result.alternatives).not.toBeNull();
  });

  it('(가) 계절학기·학점교류·K-MOOC를 켜면 계절학기 6학점으로 2028년 2월에 졸업한다', () => {
    const a = result.alternatives!.extras;
    expect(a.verdict.ok).toBe(true);
    expect(a.verdict.graduation.degree).toEqual({ year: 2028, month: 2 });
    expect(a.seasons.reduce((s, x) => s + x.credits, 0)).toBe(6);
    expect(a.terms.map((t) => t.term)).toEqual([7, 8]);
    expectValid(a, passed);
  });

  it('(나) 한 학기 늦추면 2028-1까지 다녀 2028년 8월에 졸업한다', () => {
    const b = result.alternatives!.later;
    expect(b.verdict.ok).toBe(true);
    expect(b.targetTerm).toBe(9);
    expect(b.verdict.graduation.degree).toEqual({ year: 2028, month: 8 });
    expectValid(b, passed);
  });

  it('판정은 졸업요건 엔진과 같다: (가)의 로드맵을 점검하면 남는 학점이 없고, (나)도 같다', () => {
    for (const p of [result.alternatives!.extras, result.alternatives!.later]) {
      const check = checkRoadmap(change.student, roadmapFor(change.student, p.roadmapTerms), cur);
      expect(check.shortfall?.credits).toBe(0);
      expect(check.shortfall?.units).toEqual([]);
      expect(p.verdict.remainingCredits).toBe(0);
    }
    const mainCheck = checkRoadmap(change.student, roadmapFor(change.student, result.main.roadmapTerms), cur);
    expect(mainCheck.shortfall?.credits).toBe(result.main.verdict.remainingCredits);
    expect(result.main.verdict.remainingCredits).toBe(6);
  });

  it('학기당 21학점(조건 바꾸기)이면 계절학기 없이 두 학기 안에 되지만 성적 우수·학점이월 조건이 붙는다', () => {
    const r = autoPlanFor(song, songRoadmap, change, cur, { termCredits: 21 });
    expect(r.main.verdict.ok).toBe(true);
    expect(r.main.extendedCap).toBe(true);
    expect(r.main.terms.every((t) => t.credits <= 21)).toBe(true);
  });

  it('과목 바꾸기: 뺀 과목은 다시 넣지 않고, 고른 과목은 그 학기에 그대로 둔다', () => {
    const t8 = result.main.terms[1];
    const out = t8.items.find((i) => i.code && i.category === '전공선택')!.code!;
    const pick = 'Y040007';
    const r = autoPlanFor(song, songRoadmap, change, cur, { exclude: [out], fixed: [{ term: 7, code: pick }] });
    const all = r.main.terms.flatMap((t) => t.items.map((i) => ({ term: t.term, ...i })));
    expect(all.some((i) => i.code === out)).toBe(false);
    expect(all.find((i) => i.code === pick)).toMatchObject({ term: 7, fixed: true, reason: { kind: 'fixed' } });
    expectValid(r.main, passed);
  });

  it('이 계획을 내 로드맵으로: 조합을 바꾸고 2026-2 수강 중 과목은 그대로, 2027-1부터 계획 과목으로', () => {
    const plan = result.alternatives!.extras;
    const adopted = adoptAutoPlan(song, songRoadmap, change, plan, cur);
    expect(adopted.slots.secondary).toBe('dept-convergence-security');
    expect(adopted.terms.find((t) => t.term === 6)!.items.filter((i) => i.kind === 'course' && i.status === 'enrolled')).toHaveLength(7);
    const planned = adopted.terms.filter((t) => t.term >= 7).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
    expect(planned.sort()).toEqual(plan.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : []))).sort());
    // 비교함·트랙 바꾸면?과 같은 가정(일반선택으로 들은 융합보안 과목을 새 전공으로 센다, variantStudent)으로 점검한다
    const check = checkRoadmap(variantStudent(song, adopted, cur), adopted, cur);
    expect(check.shortfall?.credits).toBe(0);
    expect(check.graduationTerm).toBe(8);
  });
});

describe('자동 배치: 송바름, 지금 트랙 그대로', () => {
  const now = autoBases(song, songRoadmap, cur)[0];
  const result = autoPlanFor(song, songRoadmap, now, cur);
  const outlook = graduationOutlook(song, cur, { inProgress: inProgressOf(song, songRoadmap) });

  it('시작 숫자는 졸업 전망과 같다: 남은 51학점, 남은 전공 51학점', () => {
    expect(result.main.start).toEqual({ remainingCredits: outlook.remainingCredits, majorRemaining: outlook.majorRemaining });
    expect(result.main.start).toEqual({ remainingCredits: 51, majorRemaining: 51 });
  });

  it('두 학기 한도를 지키고, 계절학기를 다 써도 모자라(졸업 전망 extended) 한 학기 늦춘 안만 2028년 8월에 된다', () => {
    expect(outlook.verdict).toBe('extended');
    expectValid(result.main, new Set(now.student.records.map((r) => r.code)));
    expect(result.main.verdict.ok).toBe(false);
    expect(result.alternatives!.extras.verdict.ok).toBe(false);
    expect(result.alternatives!.later.verdict).toMatchObject({ ok: true, graduation: { degree: { year: 2028, month: 8 } } });
  });
});

describe('자동 배치: 다른 학생도 오류 없이', () => {
  for (const s of [kim, park, lee, oh]) {
    it(`${s.name}: 첫 학기부터 정규 마지막 학기까지, 한도·개설 학기·중복을 지킨다`, () => {
      const roadmap = roadmapFor(s);
      for (const b of autoBases(s, roadmap, cur)) {
        const r = autoPlanFor(s, roadmap, b, cur);
        expect(r.main.combinationError).toBeNull();
        expect(r.main.terms[0].term).toBe(s.completedTerms + 1);
        expect(r.main.terms.at(-1)!.term).toBe(8);
        expectValid(r.main, new Set(b.student.records.map((x) => x.code)));
        // 교과는 다 넣었고 비교과 포인트만 모자랄 수 있다(빈 로드맵이라 비교과 계획이 없음)
        expect(r.main.unmet.filter((u) => u.kind !== 'points')).toEqual([]);
      }
    });
  }
});
