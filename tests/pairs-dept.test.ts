// 학과 · 전공 학생의 트랙 조합: 제1전공은 자기 학과, 제2전공은 자유(학교 전공트랙제도 "전공 및 학과 학생의 트랙 선택").
import { describe, expect, it } from 'vitest';
import { buildCareerSearch, buildPairView, firstTracks, freshPairStudent, type PlaceOf } from '../src/features/explore/pairs';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { firstMajorUnits, freshPairPlan, pairUnits, readPlan } from '../src/lib/pairs';

const cur = loadCurriculum();
const careers = loadTrackCareers();
const directory = loadDirectory();
const placeOf: PlaceOf = (id) => directory.byUnit.get(id);
const collegeOf = (id: string) => placeOf(id)?.college ?? null;
const units = pairUnits(cur, careers, collegeOf);
const all = [...units, ...firstMajorUnits(cur, careers, collegeOf)];
const names = (list: readonly { name: string }[]) => list.map((u) => u.name).sort();
const depts = firstTracks(all, null, placeOf).filter((u) => u.needsCheck);

describe('제1전공으로 고르는 학과 · 전공', () => {
  it('규정에 이름이 있는 학과 · 전공 10개가 제1 칸에 모두 있다', () => {
    expect(names(depts)).toEqual(['AI응용학과', '동양화전공', '문학문화콘텐츠학과', '미래 모빌리티학과', '발레전공', '뷰티디자인매니지먼트 학과', '서양화전공', '융합보안학과', '한국무용전공', '현대무용전공'].sort());
    expect(new Set(all.map((u) => u.id)).size).toBe(all.length);
    // 제2전공 칸의 학과는 그대로 창의융합대학 넷이다
    expect(units.filter((u) => u.needsCheck)).toHaveLength(4);
  });
  it('소속을 알면 그 소속 안에서만: 학과 학생은 자기 학과, 트랙제 학생은 자기 학부의 트랙', () => {
    expect(names(firstTracks(all, '융합보안학과', placeOf))).toEqual(['융합보안학과']);
    expect(firstTracks(all, '예술학부', placeOf)).toHaveLength(5);
    expect(firstTracks(all, '컴퓨터공학부', placeOf).every((u) => !u.needsCheck)).toBe(true);
  });
  it('학과 10개를 제1로 두고 모든 상대와 짝지어도 전공기초 · 필수가 8학기 안에 들어간다', { timeout: 60_000 }, () => {
    let pairs = 0;
    for (const a of depts)
      for (const b of units) {
        if (a.id === b.id) continue;
        const s = freshPairStudent(a.id, b.id, 2026, placeOf);
        expect([s.program, s.slots.primary, s.slots.secondary]).toEqual(['convergence-1', a.id, b.id]);
        const plan = readPlan(freshPairPlan(s, cur, []));
        expect(plan.inEight, `${a.name} + ${b.name}`).toBe(true);
        expect(plan.required.some((r) => r.slot === 'primary') && plan.required.some((r) => r.slot === 'secondary'), `${a.name} + ${b.name}`).toBe(true);
        pairs++;
      }
    expect(pairs).toBe(4 * 41 + 6 * 42);
  });
  it('융합보안학과 + 빅데이터트랙: 학교 추천 조합이고, 자기 학과(제1)에는 졸업요건을 확인하라는 말을 붙이지 않는다', () => {
    const find = (id: string) => all.find((u) => u.id === id)!;
    const v = buildPairView({ cur, careers, a: find('dept-convergence-security'), b: find('track-bigdata'), admissionYear: 2026, career: null, placeOf, mine: null });
    expect(v.inBook).toBe(true);
    expect(v.requiredNote).toContain('융합보안학과는 전공필수');
    expect(v.checks.join()).not.toContain('졸업요건을 학과에 확인하세요');
    // 선발 인원(30%) 안내는 다른 소속 학생이 제2로 고를 때의 말이다
    expect(v.checks.join()).not.toContain('30%');
  });
  it('진로로 찾은 조합도 제1 칸에 있는 전공으로만 채운다', () => {
    const mine = firstTracks(all, '융합보안학과', placeOf);
    const rows = buildCareerSearch(careers, units, mine, '보안').rows.filter((r) => r.a);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.a).toBe('dept-convergence-security');
  });
});
