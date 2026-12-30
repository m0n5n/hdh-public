// 전공 설계(/design) 화면 값(#75, D-079): 체험 학생 8명 모두에서 오류 없이 값이 나오는지, 모든 전공과 모든 마이크로디그리를 고를 수 있는지.
import { describe, expect, it } from 'vitest';
import { majors } from '../src/content/majors';
import { buildDesign, DESIGN_SHOWN, designChoices } from '../src/features/explore/viewModel';
import { directory } from '../src/features/demo/data';
import type { Student } from '../src/lib/curriculum/schema';
import { assess } from '../src/lib/engine';
import { demoStudents, DEMO_STUDENT_IDS } from '../src/lib/school';
import { cur } from './fixtures';

const STUDENTS = demoStudents();
const isDeptOf = (id: (typeof DEMO_STUDENT_IDS)[number]) => assess(STUDENTS[id], cur).report.slots[0]?.unitKind === 'department';
const DEPT = DEMO_STUDENT_IDS.filter(isDeptOf);
const choicesOf = (student: Student, keywords: string[] | null = null) => designChoices({ student, cur, directory, keywords });
const look = (student: Student, pick: { partner?: string; md?: string } = {}, isDept = true) => buildDesign({ student, cur, isDept, choices: choicesOf(student), ...pick });

describe('전공 설계 화면 값', () => {
  it('#han(빅데이터트랙 학생): 트랙제라 계산하지 않고 안내문만(null). 전에는 기본 비교 대상 빅데이터트랙이 제1트랙과 같아 BundleError로 화면이 멈췄다', () => {
    expect(isDeptOf('han')).toBe(false);
    expect(look(STUDENTS.han, {}, false)).toBeNull();
    // 이미 고른 전공은 추천에서도, 찾는 목록에서도 빠진다
    const c = choicesOf(STUDENTS.han);
    for (const list of [c.partners, c.allPartners]) expect(list.map((x) => x.id)).not.toContain(STUDENTS.han.slots.primary);
  });

  it.each(DEMO_STUDENT_IDS.map((id) => [id]))('#%s: 화면이 쓰는 값이 오류 없이 나온다(학과 소속이면 세 방식, 아니면 null)', (id) => {
    const s = STUDENTS[id];
    const view = look(s, {}, isDeptOf(id));
    if (!isDeptOf(id)) return expect(view).toBeNull();
    expect(view!.options.map((o) => o.id)).toEqual(['deep', 'convergence-2', 'convergence-1']);
    for (const p of view!.partners) for (const md of ['', 'md-privacy']) expect(look(s, { partner: p.id, md })!.options.length, `${p.name} ${md}`).toBe(3);
  });

  it('학과 소속으로 잘못 넘겨도(트랙제 학생) 멈추지 않는다: 만들 수 없는 조합은 목록에서 빠진다', () => {
    for (const id of DEMO_STUDENT_IDS) expect(() => look(STUDENTS[id], { partner: 'track-bigdata', md: 'md-privacy' }), id).not.toThrow();
  });

  it('목록에 없는 전공이나 마이크로디그리를 고르면 첫 추천으로, MD는 없는 것으로 계산한다', () => {
    const view = look(STUDENTS[DEPT[0]], { partner: 'track-none', md: 'md-none' })!;
    expect(view.partner!.id).toBe(view.partners[0].id);
    expect(view.md).toBeNull();
  });
});

describe('졸업 시기 한 줄', () => {
  it('방식마다 졸업 시기가 다르면 "어느 쪽을 골라도"라고 하지 않는다', () => {
    // 남은 학점이 많은 방식(제2전공)이 한 학기 늦어지는 학생도, 어느 쪽이든 같은 학생도 있다
    const views = DEPT.map((id) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((completedTerms) => look({ ...STUDENTS[id], completedTerms })!)).flat();
    for (const v of views) expect(v.sameGraduation).toBe(new Set(v.options.map((o) => o.x.graduation.label)).size === 1);
    expect(views.some((v) => v.sameGraduation)).toBe(true);
    expect(views.some((v) => !v.sameGraduation)).toBe(true);
  });
});

describe('전공과 마이크로디그리를 모두 고를 수 있다(D-079)', () => {
  const s = STUDENTS[DEPT[0]];
  const units = [...cur.units.values()];

  it('찾는 목록에는 내 전공을 뺀 모든 전공과 모든 마이크로디그리가 있다', () => {
    const c = choicesOf(s);
    expect(c.allPartners).toHaveLength(units.filter((u) => u.kind !== 'md').length - 1);
    expect(c.allMds).toHaveLength(units.filter((u) => u.kind === 'md').length);
    expect(c.allMds.length).toBeGreaterThan(25);
  });

  it('무엇을 골라도 세 방식이 계산되고, 고른 것이 단추에도 보인다', () => {
    const c = choicesOf(s);
    for (const u of c.allPartners) {
      const view = buildDesign({ student: s, cur, isDept: true, choices: c, partner: u.id })!;
      expect(view.options, u.name).toHaveLength(3);
      expect(view.partner, u.name).toMatchObject({ id: u.id, name: u.name });
      expect(view.partners.filter((p) => p.id === u.id), u.name).toHaveLength(1);
      expect(view.partner!.why).not.toBe('');
    }
    for (const u of c.allMds) {
      const view = buildDesign({ student: s, cur, isDept: true, choices: c, md: u.id })!;
      expect(view.options, u.name).toHaveLength(3);
      expect(view.md, u.name).toMatchObject({ id: u.id, name: u.name });
      expect(view.mds.filter((p) => p.id === u.id), u.name).toHaveLength(1);
    }
  });

  it('추천은 과목표가 겹치거나 들은 과목이 있는 전공만, 학교가 고를 수 있다고 안내한 전공 안에서', () => {
    const c = choicesOf(s);
    expect(c.partners.length).toBeGreaterThan(3);
    expect(c.partners.length).toBeLessThanOrEqual(DESIGN_SHOWN);
    expect(new Set(c.partners.map((p) => p.id)).size).toBe(c.partners.length);
    for (const p of c.partners) {
      expect(p.why).not.toBe(majors.partner.apart);
      expect(directory.byUnit.get(p.id)?.notice ?? null, p.name).toBeNull();
      expect(p.name).not.toContain('계약');
    }
    // 같은 입력에는 같은 결과
    expect(choicesOf(s)).toEqual(c);
  });

  it('목표 직무를 정하면 그 직무와 이어진 전공이 추천에 더 들어온다', () => {
    const fresh: Student = { ...s, records: [], completedTerms: 0 };
    const plain = new Set(choicesOf(fresh).partners.map((p) => p.id));
    const goal = choicesOf(fresh, ['데이터', '빅데이터', '통계']);
    expect(goal.partners[0].why).toMatch(/목표 직무|겹쳐요/);
    expect(goal.partners.some((p) => !plain.has(p.id))).toBe(true);
  });

  it('마이크로디그리마다 자기 값을 말한다: 셀 수 없는 과정은 셀 수 없다고, 유형2는 신청 시기를', () => {
    const c = choicesOf(s);
    const md = (id: string) => buildDesign({ student: s, cur, isDept: true, choices: c, md: id })!.md!;
    const none = c.allMds.find((u) => u.versions.at(-1)!.courses.length === 0)!;
    expect(md(none.id).progress).toBe(majors.md.cannot(none.md!.credits));
    for (const u of c.allMds) {
      const view = md(u.id);
      const apply = view.notes.at(-1)!;
      expect(apply, u.name).toBe(majors.md.apply[u.md!.type]);
      const unknown = u.versions.at(-1)!.uncodedCourses.length;
      expect(view.notes.includes(majors.md.unknown(unknown)), u.name).toBe(unknown > 0);
      // 졸업 시기가 그대로라는 말은 과정마다 다르므로 하지 않는다
      expect([view.progress, ...view.notes].join(' ')).not.toContain('졸업');
    }
  });
});
