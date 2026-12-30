// 1학년 교양필수의 학기: 학교가 단과대학마다 정해 일괄 등록한다(2026학년도 학업이수가이드 p.16).
// 기대값은 안내의 표를 옮긴 것이다. 1학기 사고와 표현 · 청취 · 회화 · 한성 이마기난스: 인문 · 사회 · 디자인 / IT · 창의융합은 2학기. 독해 · 작문과 AI와 SW 기초는 반대.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur, directory } from '../src/features/demo/data';
import { affiliationOptions, collegeOfUnit, freshmanProgram, unitsOfAffiliation } from '../src/features/entry/viewModel';
import { buildStudent } from '../src/lib/entry/build-student';
import { OPEN_MAJOR } from '../src/lib/curriculum/directory';
import { checkRoadmap, draftPlan, planOnce, type Roadmap } from '../src/lib/roadmap';

const EMPTY = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };
const fresh = (affiliation: string, primary: string, secondary?: string, admissionYear = 2027) =>
  buildStudent(EMPTY, { displayName: '나', admissionYear, affiliation, college: collegeOfUnit(directory, primary), program: freshmanProgram(secondary), slots: { primary, ...(secondary ? { secondary } : {}) } });

const THINK = ['GEN0925', 'REQ0421', 'REQ0422', 'REQ0423', 'GEN0924'];
/** 상상력인재학부(2025학번부터)가 한성 이마기난스 대신 듣는 과목(학업이수가이드의 AI+X 전공탐색). 학교가 학기를 정한 표에는 없다 */
const IMAGINANCE = 'GEN0924';
const OPEN_INSTEAD = ['GEN0988', 'GEN1041'];
const READ = ['REQ0311', 'REQ0312', 'REQ0313', 'GEN0926'];
const FIRST: Record<string, readonly string[]> = {
  크리에이티브인문예술대학: THINK,
  미래융합사회과학대학: THINK,
  디자인대학: THINK,
  IT공과대학: READ,
  창의융합대학: READ,
};
const placed = (terms: Roadmap['terms']) => terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [{ term: t.term, code: i.code }] : [])));
/** 학교가 정한 학기에 있지 않은 1학년 교양필수 */
const misplaced = (terms: Roadmap['terms'], college: string) => {
  const first = FIRST[college];
  const second = first === THINK ? READ : THINK;
  return placed(terms).filter((p) => (first.includes(p.code) && p.term !== 1) || (second.includes(p.code) && p.term !== 2)).map((p) => `${cur.catalog.get(p.code)!.name} ${p.term}학기`);
};

const cases = affiliationOptions(directory, cur).flatMap((a) => {
  const units = unitsOfAffiliation(directory, cur, a.id);
  return units.flatMap((u, i) => {
    // 상상력인재학부는 고른 전공이 아니라 입학한 학부의 단과대학(창의융합대학)을 따른다
    const college = a.id === OPEN_MAJOR ? '창의융합대학' : (collegeOfUnit(directory, u.id) ?? '');
    const second = cur.units.get(u.id)!.kind === 'track' ? units[(i + 1) % units.length].id : undefined;
    return FIRST[college] ? [{ label: `${a.label} ${u.label}`, college, affiliation: a.id, primary: u.id, second }] : [];
  });
});

describe('신입생의 교양필수는 학교가 정한 학기에 놓인다', () => {
  it('학교 표에 있는 다섯 단과대학의 전공을 모두 본다', () => {
    expect(new Set(cases.map((c) => c.college))).toEqual(new Set(Object.keys(FIRST)));
    expect(cases.length).toBeGreaterThan(50);
  });
  it.each(cases)('$label', ({ college, affiliation, primary, second }) => {
    for (const year of [2026, 2027]) {
      const s = fresh(affiliation, primary, second, year);
      const r = buildInitialRoadmap('me', s, [], '2027-01-11');
      expect(misplaced(r.terms, college), `${year}학번`).toEqual([]);
      // 학기를 정해 두어도 네 과목(이마기난스 포함 다섯)이 빠지지 않고, 8학기에 졸업한다
      const codes = placed(r.terms).map((p) => p.code);
      const five = affiliation === OPEN_MAJOR ? [...THINK, ...READ, ...OPEN_INSTEAD].filter((c) => c !== IMAGINANCE) : [...THINK, ...READ];
      expect(codes.filter((c) => five.includes(c)).length, `${year}학번`).toBe(5);
      if (affiliation === OPEN_MAJOR) expect(codes.includes(IMAGINANCE), `${year}학번`).toBe(false);
      expect([checkRoadmap(s, r, cur).complete, checkRoadmap(s, r, cur).graduationTerm], `${year}학번`).toEqual([true, 8]);
    }
  });
});

describe('학기를 정하지 않는 때', () => {
  const cs = { affiliation: '컴퓨터공학부', primary: 'track-bigdata', secondary: 'track-engineering-4910' };
  it('학생이 이미 다른 학기에 놓은 과목은 옮기지 않는다', () => {
    const s = fresh(cs.affiliation, cs.primary, cs.secondary);
    const plan = planOnce(s, cur, { fixed: [{ code: 'GEN0925', term: 1 }] });
    expect(plan.terms.find((t) => t.term === 1)!.items.some((i) => i.code === 'GEN0925' && i.fixed)).toBe(true);
  });
  it('정해진 학기에 더 넣지 않으면(closed) 남은 1학년 학기에 놓는다', () => {
    const s = fresh(cs.affiliation, cs.primary, cs.secondary);
    const plan = planOnce(s, cur, { closed: [1] });
    const at = plan.terms.filter((t) => t.items.some((i) => i.code && READ.includes(i.code))).map((t) => t.term);
    expect(at.length).toBeGreaterThan(0);
    expect(at).not.toContain(1);
  });
  it('1학년이 지난 학생은 두 학기 모두 고를 수 있어 정하지 않는다', () => {
    const s = { ...fresh(cs.affiliation, cs.primary, cs.secondary, 2025), completedTerms: 2 };
    const plan = planOnce(s, cur, {});
    expect(plan.terms.flatMap((t) => t.items).filter((i) => i.code && [...THINK, ...READ].includes(i.code)).length).toBe(5);
    // 1학년 학기는 이미 지나 3번째 학기부터 놓인다
    expect(plan.terms.every((t) => t.term > 2)).toBe(true);
  });
  it('초안(draftPlan)도 같은 규칙을 쓴다', () => {
    const s = fresh(cs.affiliation, cs.primary, cs.secondary);
    const at = new Map(placed(draftPlan(s, cur).terms).map((p) => [p.code, p.term]));
    for (const [code, term] of at) if (READ.includes(code) && term <= 2) expect(term, code).toBe(1);
    for (const [code, term] of at) if (THINK.includes(code) && term <= 2) expect(term, code).toBe(2);
  });
});
