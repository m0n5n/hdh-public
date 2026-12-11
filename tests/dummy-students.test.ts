// 더미 학생(S-2): 모두 가상(_dummy), 학생 스키마 통과, 규칙 위반 0, 판정·졸업 내비·자동 배치가 오류 없이 돈다, 시드가 같으면 결과가 같다.
import { describe, expect, it } from 'vitest';
import { assess } from '../src/lib/engine';
import { StudentSchema } from '../src/lib/curriculum/schema';
import { autoPlan, criticalPath } from '../src/lib/roadmap';
import { checkDummyRules, generateDummyStudents, rng } from '../src/lib/school/dummyGen';
import { DUMMY_META, loadDummyRecords, createGeneratedDummySource } from '../src/lib/school/dummyData';
import { buildDummyStats } from '../src/features/admin/dummyStats';
import { DEMO_STUDENT_IDS } from '../src/lib/school';
import { cur, roadmapFor } from './fixtures';

const saved = loadDummyRecords();

describe('저장한 더미 60명(src/data/dummy/students.json)', () => {
  it('60명, 모두 _dummy·이름 "더미 번호"·학번 없음', () => {
    expect(saved).toHaveLength(60);
    expect(DUMMY_META).toEqual({ seed: 20261130, upcomingTerm: '2026-2', count: 60 });
    for (const r of saved) {
      expect(r._dummy).toBe(true);
      expect(r.student.name).toMatch(/^더미 \d{3}$/);
      expect(r.student.id).toMatch(/^dummy-\d{3}$/);
      expect(StudentSchema.safeParse(r.student).success).toBe(true);
    }
  });
  it('생성기를 같은 시드로 다시 돌린 결과와 같다(손으로 고치지 않았다)', () => {
    const again = generateDummyStudents(cur, { count: DUMMY_META.count, seed: DUMMY_META.seed, upcomingTerm: DUMMY_META.upcomingTerm });
    expect(JSON.parse(JSON.stringify(again))).toEqual(JSON.parse(JSON.stringify(saved)));
  });
  it('규칙 위반 0(개설 학기·선수과목·학기 한도·폐지 과목·중복 이수·학번)', () => {
    expect(saved.flatMap((r) => checkDummyRules(cur, r))).toEqual([]);
  });
  it('이수 판정·졸업 내비·자동 배치가 모두 오류 없이 돈다', () => {
    for (const { student } of saved) {
      expect(() => assess(student, cur)).not.toThrow();
      expect(() => criticalPath(student, roadmapFor(student), cur)).not.toThrow();
      expect(() => autoPlan(student, cur)).not.toThrow();
    }
  });
  it('분포: 입학년도 2020~2026이 모두 있고, 트랙제·학과·휴학·재수강·마이크로디그리가 섞여 있다', () => {
    const years = new Set(saved.map((r) => r.student.admissionYear));
    expect([...years].sort()).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    const stats = buildDummyStats(cur, saved);
    expect(stats.trackStudents).toBeGreaterThan(0);
    expect(stats.departmentStudents).toBeGreaterThan(0);
    expect(stats.withLeave).toBeGreaterThan(0);
    expect(stats.withRetake).toBeGreaterThan(0);
    expect(saved.some((r) => r.student.additions.length > 0)).toBe(true);
    expect(stats.errors).toBe(0);
    expect(stats.gpaMean).toBeGreaterThan(2.8);
    expect(stats.gpaMean).toBeLessThan(3.8);
    expect(stats.outlook.onTime + stats.outlook.oneLate + stats.outlook.twoOrMoreLate).toBe(60);
  });
  it('체험 학생 목록에는 더미가 없다(체험은 8명 유지)', () => {
    expect(DEMO_STUDENT_IDS).toHaveLength(8);
    expect(DEMO_STUDENT_IDS.some((id) => id.startsWith('dummy'))).toBe(false);
  });
  it('dummy 구현(연결 자리)으로도 같은 학생을 준다', async () => {
    const src = createGeneratedDummySource();
    const s = saved[0].student;
    expect((await src.profile.getProfile({ userId: s.id })).admissionYear).toBe(s.admissionYear);
    expect(await src.enrollment.getEnrollments({ userId: s.id }, '2026-2')).toEqual(saved[0].enrolled);
  });
});

describe('생성기', () => {
  it('시드가 같으면 결과가 같고, 다르면 다르다', () => {
    const a = generateDummyStudents(cur, { count: 5, seed: 7, upcomingTerm: '2026-2' });
    const b = generateDummyStudents(cur, { count: 5, seed: 7, upcomingTerm: '2026-2' });
    const c = generateDummyStudents(cur, { count: 5, seed: 8, upcomingTerm: '2026-2' });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
  it('rng는 0 이상 1 미만, 같은 시드는 같은 수열', () => {
    const r1 = rng(1);
    const r2 = rng(1);
    const xs = Array.from({ length: 100 }, () => r1.next());
    expect(xs).toEqual(Array.from({ length: 100 }, () => r2.next()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
  it('검사기는 개설 학기 위반을 잡는다', () => {
    const r = structuredClone(saved.find((x) => x.student.records.length > 0)!);
    const rec = r.student.records[0];
    const k = cur.catalog.get(rec.code)!;
    if (k.offered.length === 2) return; // 매 학기 열리는 과목이면 이 검사는 뜻이 없다
    rec.term = rec.term.replace(/-(1|2)$/, (_, s) => `-${s === '1' ? 2 : 1}`);
    expect(checkDummyRules(cur, r).some((v) => v.kind === 'not-offered')).toBe(true);
  });
  it('기준 학기 바로 앞까지 성적, 다닌 학기 수와 성적 학기 수가 같다', () => {
    for (const { student } of saved) {
      const terms = new Set(student.records.map((x) => x.term));
      expect(terms.size).toBe(student.completedTerms);
      expect([...terms].every((t) => t < '2026-2')).toBe(true);
    }
  });
});

describe('운영자 화면 더미 통계 값', () => {
  it('"더미 60명 기준"을 밝히고, 비율은 엔진 판정을 센 값이다', async () => {
    const { buildDummyView } = await import('../src/features/admin/dummyStats');
    const stats = buildDummyStats(cur, saved);
    const v = buildDummyView(stats, DUMMY_META);
    expect(v.title).toBe('더미 60명 기준 통계 체험');
    expect(v.lead).toContain(`${Math.round((stats.outlook.onTime / 60) * 100)}%`);
    expect(v.outlook.reduce((s, o) => s + o.count, 0)).toBe(60);
    expect(v.combos.length).toBeLessThanOrEqual(5);
    expect(v.basis).toContain('시드 20261130');
  });
});
