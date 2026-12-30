// 처음 온 신입생이 고르는 칸: 상상력인재학부(자유전공), 옛 트랙, 과목표가 짧은 전공, 입학 전 안내.
import { describe, expect, it } from 'vitest';
import { openMajor } from '../src/content/openMajor';
import { cur, directory } from '../src/features/demo/data';
import { affiliationOptions, collegeOfUnit, currentUnits, firstGroups, freshmanProgram, secondGroups, shortCourseList, unitsOfAffiliation } from '../src/features/entry/viewModel';
import { canBeSingle, firstTracks, searchElsewhere, type PlaceOf } from '../src/features/explore/pairs';
import { notYetEnrolled } from '../src/features/home/enrolled';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { collegeOf, OPEN_MAJOR, openMajorEntries } from '../src/lib/curriculum/directory';
import { assess } from '../src/lib/engine';
import { buildStudent } from '../src/lib/entry/build-student';
import type { TranscriptParse } from '../src/lib/entry/parse-transcript';
import { firstMajorUnits, pairUnits } from '../src/lib/pairs';
import { planOnce } from '../src/lib/roadmap/auto-plan';

const NONE: TranscriptParse = { header: { admissionYear: null, affiliation: null, gradeYear: null }, terms: [], courses: [], ungraded: [], overall: null, schoolCategories: null, unitRows: [], unreadLines: [] };
const careers = loadTrackCareers();
const placeOf: PlaceOf = (id) => directory.byUnit.get(id);
const affiliationOf = (id: string) => directory.byUnit.get(id)!.affiliation;
const fresh = (affiliation: string, primary: string, secondary: string | undefined, admissionYear: number) =>
  buildStudent(NONE, { displayName: '나', admissionYear, affiliation, college: collegeOfUnit(directory, primary), program: freshmanProgram(secondary), slots: { primary, ...(secondary ? { secondary } : {}) } });

/** 2026 트랙가이드북에 없는 트랙(손으로 옮긴 이름) */
const OLD_TRACKS = ['영미문학문화트랙', '문학문화콘텐츠트랙', '글로컬역사트랙', '역사문화콘텐츠트랙', '금융·데이터분석트랙', '제품 · 서비스디자인 트랙', '정보시스템트랙', '지능시스템트랙', '사물인터넷트랙', '사이버보안트랙', 'ICT융합엔터테인먼트트랙'];

describe('상상력인재학부(자유전공)', () => {
  // https://www.hansung.ac.kr/hansung/6023/subview.do "1트랙은 예술학부 제외한 43개 전공 중 선택 가능, 2트랙은 예술학부 포함 48개 전공 중 선택 가능"
  it('지금 뽑는 전공은 제1트랙 43개, 제2트랙 48개로 학교 안내와 같다', () => {
    const now = currentUnits(cur, careers, 2027);
    const first = unitsOfAffiliation(directory, cur, OPEN_MAJOR, now);
    expect(first).toHaveLength(43);
    expect(first.filter((u) => affiliationOf(u.id) === '예술학부')).toEqual([]);
    const second = secondGroups(directory, cur, OPEN_MAJOR, '', now).flatMap((g) => g.options);
    expect(second).toHaveLength(48);
    expect(second.filter((u) => affiliationOf(u.id) === '예술학부')).toHaveLength(5);
    for (const u of second) expect(['미래플러스대학', '글로벌인재대학']).not.toContain(directory.byUnit.get(u.id)!.college);
  });

  it('소속 칸에 신입생에게도 재학생에게도 있고, 다니다 온 학생은 옛 트랙까지 고른다', () => {
    for (const offered of [currentUnits(cur, careers, 2027), currentUnits(cur, careers, 2023), undefined]) {
      expect(affiliationOptions(directory, cur, offered).filter((o) => o.id === OPEN_MAJOR)).toEqual([{ id: OPEN_MAJOR, label: '상상력인재학부(자유전공)' }]);
    }
    const names = unitsOfAffiliation(directory, cur, OPEN_MAJOR).map((u) => cur.units.get(u.id)!.name);
    expect(names).toEqual(expect.arrayContaining(['사물인터넷트랙', '융합보안학과', '빅데이터트랙']));
  });

  it('제1트랙 칸은 학부마다 묶고, 다른 소속은 묶지 않는다', () => {
    const units = unitsOfAffiliation(directory, cur, OPEN_MAJOR);
    const groups = firstGroups(directory, OPEN_MAJOR, units)!;
    expect(groups.flatMap((g) => g.options)).toHaveLength(units.length);
    for (const g of groups) for (const o of g.options) expect(affiliationOf(o.id)).toBe(g.label);
    expect(firstGroups(directory, '사회과학부', unitsOfAffiliation(directory, cur, '사회과학부'))).toBeNull();
  });

  it('제2트랙 칸은 제1트랙과 같은 학부가 먼저다(D-067)', () => {
    const [near, rest] = secondGroups(directory, cur, OPEN_MAJOR, 'track-biz-econ');
    expect(near.label).toBe(openMajor.sameSchool);
    expect(near.options.map((o) => o.id)).toContain('track-econ-fin');
    expect(near.options.map((o) => o.id)).not.toContain('track-biz-econ');
    expect(rest.options.some((o) => affiliationOf(o.id) === affiliationOf('track-biz-econ'))).toBe(false);
  });

  it('교양필수는 고른 트랙이 아니라 입학한 학부의 단과대학을 따른다', () => {
    const s = fresh(OPEN_MAJOR, 'track-biz-econ', 'track-econ-fin', 2027);
    expect(s.college).toBe('미래융합사회과학대학');
    expect(collegeOf(s)).toBe('창의융합대학');
    expect(collegeOf({ ...s, affiliation: affiliationOf('track-biz-econ') })).toBe('미래융합사회과학대학');
  });

  for (const year of [2023, 2027]) {
    it(`${year}학번으로 판정하고 졸업까지 계획할 수 있다`, () => {
      const s = fresh(OPEN_MAJOR, 'track-biz-econ', 'dept-convergence-security', year);
      expect(assess(s, cur).report.slots).toHaveLength(2);
      const plan = planOnce(s, cur, {});
      expect(plan).toBeTruthy();
    });
  }

  it('모집단위마다 고를 수 있는 전공은 학교 목록에 있는 것만', () => {
    for (const role of ['primary', 'secondary'] as const) for (const e of openMajorEntries(directory, role)) expect(cur.units.has(e.unitId), e.name).toBe(true);
  });
});

describe('옛 트랙', () => {
  const namesOf = (year: number) => {
    const ok = currentUnits(cur, careers, year);
    const first = affiliationOptions(directory, cur, ok).flatMap((a) => unitsOfAffiliation(directory, cur, a.id, ok));
    const second = secondGroups(directory, cur, '사회과학부', '', ok).flatMap((g) => g.options);
    return { first: first.map((u) => cur.units.get(u.id)!.name), second: second.map((u) => cur.units.get(u.id)!.name) };
  };
  it('신입생(2026학번부터)의 두 칸에는 없고, 고를 트랙이 없는 IT융합공학부도 없다', () => {
    for (const year of [2026, 2027]) {
      const { first, second } = namesOf(year);
      for (const n of OLD_TRACKS) expect([first.includes(n), second.includes(n)], n).toEqual([false, false]);
      expect(affiliationOptions(directory, cur, currentUnits(cur, careers, year)).map((a) => a.id)).not.toContain('IT융합공학부');
    }
  });
  it('재학생(2025학번까지)은 모두 고른다', () => {
    const { first, second } = namesOf(2023);
    expect(first).toEqual(expect.arrayContaining(OLD_TRACKS));
    expect(second).toEqual(expect.arrayContaining(OLD_TRACKS));
  });
  it('학과와 계약학과는 책자에 없어도 남는다', () => {
    expect(namesOf(2027).first).toEqual(expect.arrayContaining(['뷰티매니지먼트학과(계약학과)', '융합보안학과', '호텔외식경영학과']));
  });
});

describe('과목표가 짧은 전공', () => {
  it('손으로 센 빈칸: 네 계약학과와 패션뷰티크리에이션만', () => {
    const found = affiliationOptions(directory, cur)
      .filter((a) => a.id !== OPEN_MAJOR)
      .flatMap((a) => unitsOfAffiliation(directory, cur, a.id).filter((u) => canBeSingle(cur, u.id)).map((u) => [cur.units.get(u.id)!.name, shortCourseList(cur, fresh(a.id, u.id, undefined, 2026))] as const))
      .filter(([, text]) => text !== null);
    expect(Object.fromEntries(found.map(([n, x]) => [n, Number(/전공 (\d+)학점/.exec(x!)![1])]))).toEqual({
      // 전공기초 3 + 전공필수 15가 과목표에 없다
      '뷰티매니지먼트계약 학과': 18,
      '뷰티매니지먼트학과(계약학과)': 18,
      '스마트제조혁신컨설팅학과(계약학과)': 18,
      // 거기에 전공선택 60 - 36
      '디지털콘텐츠디자인학과(계약학과)': 42,
      // 전공선택 60 - 45 - 남는 전공기초 3
      패션뷰티크리에이션: 12,
    });
  });
  it('트랙 둘은 모두 채울 수 있다', () => {
    expect(shortCourseList(cur, fresh('사회과학부', 'track-biz-econ', 'track-econ-fin', 2026))).toBeNull();
  });
});

describe('트랙 조합에서 찾기', () => {
  it('상상력인재학부 · 자유전공은 고르는 때를, 옛 트랙과 다른 학과는 고를 곳을 말한다', () => {
    for (const q of ['상상력인재학부', '상상력 인재', '자유전공', '자유전공학부']) expect(searchElsewhere(cur, q), q).toBe(openMajor.found);
    expect(searchElsewhere(cur, '사물인터넷')).toBe(openMajor.oldTrack('사물인터넷트랙'));
    expect(searchElsewhere(cur, '호텔외식')).toBe(openMajor.otherDept('호텔외식경영학과'));
    for (const q of ['없는직업', '트랙', '학과', '가']) expect(searchElsewhere(cur, q), q).toBeNull();
  });
  it('상상력인재학부 학생의 제1트랙에는 예술학부만 없다', () => {
    const college = (id: string) => placeOf(id)?.college ?? null;
    const all = [...pairUnits(cur, careers, college), ...firstMajorUnits(cur, careers, college)];
    expect(all).toHaveLength(48);
    expect(firstTracks(all, OPEN_MAJOR, placeOf)).toHaveLength(43);
  });
});

describe('입학 전 학생', () => {
  it('입학하는 해 3월 1일 전까지만 입학 전으로 본다', () => {
    const s = { completedTerms: 0, admissionYear: 2027 };
    expect(notYetEnrolled(s, '2026-12-30')).toBe(true);
    expect(notYetEnrolled(s, '2027-02-28')).toBe(true);
    expect(notYetEnrolled(s, '2027-03-01')).toBe(false);
    expect(notYetEnrolled({ completedTerms: 0, admissionYear: 2026 }, '2026-12-30')).toBe(false);
    expect(notYetEnrolled({ completedTerms: 2, admissionYear: 2027 }, '2026-12-30')).toBe(false);
  });
});
