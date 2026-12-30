// AO-1 빈 로드맵에서 시작하기: 마친 학기만 채워진 로드맵에서 "넣을 과목"을 하나씩 놓거나 한 번에 채우면, 다 짠 계획과 같은 졸업 시기로 끝난다.
import { describe, expect, it } from 'vitest';
import { build } from '../src/content/build';
import { ko } from '../src/content/ko';
import { blankRoadmap, buildInitialRoadmap, cur } from '../src/features/demo/data';
import { STUDENTS, STUDENT_ORDER } from '../src/features/demo/state';
import { buildTray, hasMissing, isBuilding, placeRest, trayChoices, trayTarget } from '../src/features/roadmap/tray';
import { freshPairStudent } from '../src/features/explore/pairs';
import { addRest, changeRoadmap, referenceRoadmap, restItems } from '../src/lib/change';
import { goalCourseCodes } from '../src/lib/career/goalCourses';
import type { Student } from '../src/lib/curriculum/schema';
import { checkRoadmap, type Roadmap } from '../src/lib/roadmap';

const labels = ko.autoPlan.customName;
const codes = (r: Roadmap, from = 1) => r.terms.filter((t) => t.term >= from).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
const goals = (s: Student, r: Roadmap) => goalCourseCodes(s, r, cur);
const done = (s: Student, r: Roadmap) => {
  const c = checkRoadmap(s, r, cur);
  return { credits: c.shortfall?.credits, units: c.shortfall?.units.length, liberal: c.shortfall?.liberal, term: c.graduationTerm };
};

describe('체험 학생: 빈 로드맵에서 시작', () => {
  it.each(STUDENT_ORDER)('%s: 다음 학기부터 비어 있고, 한 번에 채우면 다 짠 예시와 같은 학기에 졸업한다', (id) => {
    const s = STUDENTS[id];
    const full = buildInitialRoadmap(id, s);
    const blank = blankRoadmap(s, full);
    const now = Math.max(...blank.terms.map((t) => t.term));
    expect(now).toBeLessThanOrEqual(s.completedTerms + 1);
    expect(blank.terms.flatMap((t) => t.items).some((i) => i.kind === 'credits')).toBe(false);
    // 자동 배치가 저절로 채우지 않는다
    expect(referenceRoadmap(s, blank, cur, labels).source).toBe('mine');
    expect(isBuilding(s, blank, checkRoadmap(s, blank, cur))).toBe(true);
    const filled = addRest(blank, restItems(s, blank, cur, { prefer: goals(s, blank), labels }));
    expect(done(s, filled)).toEqual(done(s, full));
    expect(new Set(codes(filled)).size).toBe(codes(filled).length);
    expect(isBuilding(s, filled, checkRoadmap(s, filled, cur))).toBe(false);
    expect(restItems(s, filled, cur, { labels })).toEqual([]);
  });

  it('고르지 않은 칸은 잘게 나뉘지 않는다: 학기마다 3학점보다 작은 자율교양 · 일반선택 칸은 자리마다 하나까지(AO-3)', () => {
    for (const id of STUDENT_ORDER) {
      const s = STUDENTS[id];
      const blank = blankRoadmap(s, buildInitialRoadmap(id, s));
      for (const t of addRest(blank, restItems(s, blank, cur, { labels })).terms) {
        const small = t.items.flatMap((i) => (i.kind === 'credits' && !i.liberalArea && !i.category && i.credits < 3 ? [i.area] : []));
        expect(new Set(small).size, `${id} ${t.term}학기`).toBe(small.length);
      }
    }
  });

  it.each(['lee', 'kim', 'song', 'han'] as const)('%s: 하나씩 추천 학기에 놓아도 끝까지 가고 졸업 시기가 늦어지지 않는다', (id) => {
    const s = STUDENTS[id];
    const full = buildInitialRoadmap(id, s);
    let r = blankRoadmap(s, full);
    const goalCodes = new Set(goals(s, r));
    for (let i = 0; i < 60; i++) {
      const tray = buildTray({ student: s, roadmap: r, cur, goalCodes });
      const next = tray.terms[0]?.items[0];
      if (!next) break;
      const to = trayTarget(trayChoices({ student: s, roadmap: r, cur, check: checkRoadmap(s, r, cur) }, next.rest), next.rest.term);
      expect(to, next.name).not.toBeNull();
      r = placeRest(r, next.rest, to!);
    }
    expect(done(s, r)).toEqual(done(s, full));
    const over = checkRoadmap(s, r, cur).problems.filter((p) => p.kind === 'over-credit-cap' && p.term > s.completedTerms + 1);
    expect(over).toEqual([]);
  });

  it('거의 다 짠 계획에서 한 과목을 빼면 짜는 중이 아니라 고칠 점이고, 뺀 만큼 넣을 과목이 나온다', () => {
    const s = STUDENTS.kim;
    const full = { ...buildInitialRoadmap('kim', s), chosen: true };
    const cut = { ...full, terms: full.terms.map((t) => (t.term === 7 ? { ...t, items: t.items.filter((_, i) => i !== 1) } : t)) };
    const check = checkRoadmap(s, cut, cur);
    expect(hasMissing(cut, check)).toBe(true);
    expect(isBuilding(s, cut, check)).toBe(false);
    expect(buildTray({ student: s, roadmap: cut, cur, goalCodes: new Set() }).credits).toBe(3);
  });

  it('늦게 트랙을 바꿔 학기가 다 찬 계획은 짜는 중이 아니다(졸업이 늦어지는 계획으로 말한다)', () => {
    const s = STUDENTS.choi;
    const made = changeRoadmap(s, buildInitialRoadmap('choi', s), { type: 'slot', role: 'secondary', unit: 'dept-convergence-security' }, cur, labels)!;
    const r = { ...made.roadmap, chosen: true };
    const check = checkRoadmap(s, r, cur);
    expect(check.shortfall!.credits).toBeGreaterThan(9);
    expect(isBuilding(s, r, check)).toBe(false);
  });

  it('지난 학기 기록과 지금 듣는 과목은 그대로 둔다', () => {
    const s = STUDENTS.kim;
    const full = buildInitialRoadmap('kim', s);
    const blank = blankRoadmap(s, full);
    const keep = full.terms.filter((t) => t.term <= 6).map((t) => t.items.filter((i) => i.kind === 'course'));
    expect(blank.terms.map((t) => t.items.filter((i) => i.kind === 'course'))).toEqual(keep);
    expect(blank.afterGraduation).toEqual([]);
  });
});

describe('처음 온 1학년: 여덟 학기가 모두 빈칸', () => {
  const s = freshPairStudent('track-bigdata', 'track-biz-econ', 2026, () => ({ affiliation: '컴퓨터공학부', college: 'IT공과대학' }) as never);
  const blank = { ...blankRoadmap(s, buildInitialRoadmap('me', s, [])), title: build.title };

  it('과목이 하나도 없고, 넣을 과목은 1학년 1학기부터 나온다', () => {
    expect(blank.terms).toEqual([]);
    const tray = buildTray({ student: s, roadmap: blank, cur, goalCodes: new Set() });
    expect(tray.terms[0].term).toBe(1);
    expect(tray.terms.map((t) => t.term)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(tray.credits).toBeGreaterThanOrEqual(130);
  });

  it('학생이 놓은 과목은 그 학기에 그대로 두고 나머지만 추천한다', () => {
    const tray = buildTray({ student: s, roadmap: blank, cur, goalCodes: new Set() });
    const pick = tray.terms.flatMap((t) => t.items).find((x) => x.rest.item.kind === 'course' && x.rest.term >= 3)!;
    const to = trayChoices({ student: s, roadmap: blank, cur, check: checkRoadmap(s, blank, cur) }, pick.rest).findLast((c) => c.state === 'ok')!.term;
    const r = placeRest(blank, pick.rest, to);
    const rest = restItems(s, r, cur, { labels });
    const code = (pick.rest.item as { code: string }).code;
    expect(rest.some((x) => x.item.kind === 'course' && x.item.code === code)).toBe(false);
    const filled = addRest(r, rest);
    expect(filled.terms.find((t) => t.term === to)!.items.some((i) => i.kind === 'course' && i.code === code)).toBe(true);
    expect(done(s, filled)).toMatchObject({ credits: 0, units: 0, liberal: 0 });
  });

  it('열리지 않는 학기에는 놓을 수 없고 까닭을 말한다', () => {
    const tray = buildTray({ student: s, roadmap: blank, cur, goalCodes: new Set() });
    const only = tray.terms.flatMap((t) => t.items).find((x) => x.rest.item.kind === 'course' && cur.catalog.get(x.rest.item.code)!.offered.length === 1)!;
    const choices = trayChoices({ student: s, roadmap: blank, cur, check: checkRoadmap(s, blank, cur) }, only.rest);
    const no = choices.filter((c) => c.state === 'no');
    expect(no.length).toBeGreaterThan(0);
    expect(no.every((c) => c.note.length > 0)).toBe(true);
  });
});
