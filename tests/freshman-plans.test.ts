// AN-1 신입생 자동 계획: 모든 학부·학과의 신입생(가상)이 오류 · 겹친 과목 · 1·2학년의 안 열린 과목 없이 시작한다. 전 → 후 표는 docs/measure/freshman-plans.md
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur, directory } from '../src/features/demo/data';
import { affiliationOptions, collegeOfUnit, freshmanProgram, freshmanYear, unitsOfAffiliation, welcomeText, yearRuleNote } from '../src/features/entry/viewModel';
import { earliestAutoTerm } from '../src/lib/curriculum/course-year';
import { buildStudent } from '../src/lib/entry/build-student';
import { assess } from '../src/lib/engine';
import { ADVISORY_PROBLEMS, checkRoadmap } from '../src/lib/roadmap';
import { courseNameKey, isEarlierPart } from '../src/lib/roadmap/terms';

const EMPTY = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };
const fresh = (affiliation: string, primary: string, secondary?: string) =>
  buildStudent(EMPTY, { displayName: '나', admissionYear: 2026, affiliation, college: collegeOfUnit(directory, primary), program: freshmanProgram(secondary), slots: { primary, ...(secondary ? { secondary } : {}) } });

describe('신입생 자동 계획(AN-1)', () => {
  it.each(affiliationOptions(directory, cur).map((a) => [a.label, a.id] as const))('%s: 오류 0, 겹침 0, 1·2학년의 안 열린 과목 0, 8학기 졸업', (_, id) => {
    const units = unitsOfAffiliation(directory, cur, id);
    units.forEach((u, i) => {
      const s = fresh(id, u.id, cur.units.get(u.id)!.kind === 'track' ? units[(i + 1) % units.length].id : undefined);
      const r = buildInitialRoadmap('me', s, [], '2027-01-11');
      const check = checkRoadmap(s, r, cur);
      expect(check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind)), u.label).toEqual([]);
      expect([check.complete, check.graduationTerm], u.label).toEqual([true, 8]);
      const placed = r.terms.flatMap((t) => t.items.flatMap((x) => (x.kind === 'course' ? [{ term: t.term, code: x.code }] : [])));
      const names = placed.map((p) => courseNameKey(cur.catalog.get(p.code)!.name));
      expect(new Set(names).size, u.label).toBe(names.length);
      expect(placed.filter((p) => p.term <= 4 && cur.catalog.get(p.code)!.recentOffering), u.label).toEqual([]);
      const name = (code: string) => cur.catalog.get(code)!.name;
      expect(placed.filter((a) => placed.some((b) => isEarlierPart(name(a.code), name(b.code)) && b.term >= a.term)).map((a) => name(a.code)), u.label).toEqual([]);
    });
  });
  it('과목표의 필수가 모자란 조합은 고칠 것이 아니라 학과에 확인할 것으로 알린다', () => {
    // 영미문화콘텐츠와 영미문학문화의 전공필수는 같은 6과목(18학점)이라 두 트랙의 15 + 15학점을 과목으로 다 채울 수 없다
    const s = fresh('크리에이티브인문학부', 'track-hmnart-5643', 'track-hmnart-5572');
    const check = checkRoadmap(s, buildInitialRoadmap('me', s, [], '2027-01-11'), cur);
    expect(check.problems.some((p) => p.kind === 'required-confirm')).toBe(true);
    expect(check.complete).toBe(true);
  });
  it('놓친 필수는 학과에 확인할 것이 아니라 고칠 것이고, 과목표의 필수를 들어도 확인이 고칠 것으로 바뀌지 않는다', () => {
    const s = { ...fresh('IT융합공학부', 'track-engineering-4966', 'track-engineering-4980'), completedTerms: 4 };
    const required = cur.units.get('track-engineering-4980')!.versions.at(-1)!.courses.filter((c) => c.category === '전공필수');
    const base = buildInitialRoadmap('me', s, [], '2027-01-11');
    const missed = { ...base, terms: [{ term: 2, items: required.map((c) => ({ kind: 'course' as const, code: c.code, area: 'secondary' as const, status: 'planned' as const })) }, { term: 7, items: [{ kind: 'credits' as const, area: 'secondary' as const, category: '전공필수' as const, credits: 3 }] }] };
    const kinds = checkRoadmap(s, missed, cur).problems.map((p) => p.kind);
    expect(kinds).toContain('required-placeholder');
    expect(kinds).not.toContain('required-confirm');
    // 글로컬역사 + 역사문화큐레이션: 계획대로 1학기를 A0으로 마쳐도 막는 문제가 생기지 않는다
    const t = fresh('크리에이티브인문학부', 'track-hmnart-5601', 'track-hmnart-5629');
    const plan = buildInitialRoadmap('me', t, [], '2027-01-11');
    const records = [1, 2].flatMap((n) => plan.terms.find((x) => x.term === n)!.items.flatMap((i) => (i.kind === 'course' ? [{ term: `2026-${n}`, code: i.code, grade: 'A0' as const, area: i.area }] : [])));
    const after = checkRoadmap({ ...t, completedTerms: 2, records }, plan, cur);
    expect(after.problems.some((p) => p.kind === 'required-confirm')).toBe(true);
    expect(after.problems.some((p) => p.kind === 'required-placeholder')).toBe(false);
  });
  it('이름이 같은 필수가 두 과목표에 있으면 둘 다 인정되는지 확인하라고 말한다', () => {
    const s = fresh('미래플러스대학', 'dept-futureplus-739', 'dept-design-5182');
    const hit = checkRoadmap(s, buildInitialRoadmap('me', s, [], '2027-01-11'), cur).problems.find((p) => p.kind === 'required-confirm');
    expect(hit?.kind === 'required-confirm' && hit.sameName && cur.catalog.get(hit.sameName)?.name).toBe('기초에스테틱');
  });
  it('자료가 없어 정한 배치 규칙: 안 열린 과목 · 캡스톤 · 종합설계는 3학년부터, 전공필수는 2학년부터', () => {
    const c = (name: string) => ({ code: 'ZZZ0000', name });
    expect(earliestAutoTerm(c('패션유통관리'), '전공선택', true)).toBe(5);
    expect(earliestAutoTerm(c('가상현실 애니메이션 캡스톤디자인'), '전공필수', false)).toBe(5);
    expect(earliestAutoTerm(c('외식창업종합설계2'), '전공선택', false)).toBe(5);
    // 이수 학년 자료가 있어도 3학년 과목이면 3학년부터(모션그래픽-캡스톤디자인), 프리캡스톤(2학년)은 2학년부터
    expect(earliestAutoTerm({ code: 'T02B016', name: '모션그래픽-캡스톤디자인' }, '전공선택', false)).toBe(5);
    expect(earliestAutoTerm({ code: 'R012009', name: '글로벌시대 경영학 프리캡스톤디자인' }, '전공선택', false)).toBe(3);
    expect(earliestAutoTerm(c('색채학'), '전공필수', false)).toBe(3);
    expect(earliestAutoTerm(c('색채학'), '전공선택', false)).toBe(1);
  });
});

describe('이어지는 과목', () => {
  it('이름 끝의 번호로 앞 편을 안다', () => {
    expect([isEarlierPart('회로이론 Ⅱ', '회로이론 Ⅰ'), isEarlierPart('회화연구2', '회화연구Ⅰ'), isEarlierPart('한국무용2-2', '한국무용2-1'), isEarlierPart('회로이론 Ⅰ', '회로이론 Ⅱ'), isEarlierPart('CAD2', '열역학1')]).toEqual([true, true, true, false, false]);
  });
});

describe('신입생 문구(AN-1)', () => {
  it('들은 과목이 없으면 성적표 이야기를 하지 않는다', () => {
    const s = fresh('컴퓨터공학부', 'track-bigdata', 'track-engineering-4910');
    expect(welcomeText(0, assess(s, cur).report)).toBe('4년 계획을 만들었어요. 졸업까지 130학점이에요');
  });
  it('규칙 자료에 없는 학번만 어느 학번 기준인지 알린다', () => {
    expect(yearRuleNote(cur, 2026)).toBeNull();
    expect(yearRuleNote(cur, 2027)).toBe('2027학번 요건이 나오면 바뀔 수 있어요. 지금은 2024~2026학번 기준이에요');
  });
  it('입학연도 처음 값: 12월부터 다음 해', () => {
    expect([freshmanYear('2026-11-30'), freshmanYear('2026-12-24'), freshmanYear('2027-01-11')]).toEqual([2026, 2027, 2027]);
  });
});
