// 학사일정(scripts/calendar-import.mts → src/data/calendar)과 학사 규칙(change-rules.json 신청 기간, common.json 재수강·수강신청 학점).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import changeRulesJson from '../src/data/curriculum/change-rules.json';
import { buildCalendar, calendarText } from '../scripts/calendar-import.mjs';
import { loadCalendar, nextPeriod } from '../src/lib/calendar';
import { checkChange } from '../src/lib/change';
import { checkRoadmap } from '../src/lib/roadmap';
import { buildChangeViewModel, nextApplicationText } from '../src/features/change/viewModel';
import { buildRoadmapViewModel } from '../src/features/roadmap/viewModel';
import { ko } from '../src/content/ko';
import { cur, kim, park, roadmapFor, withStudent } from './fixtures';
import { sameData } from './baseline';

const CSV_PATH = 'data-sources/school/학사안내/학사일정_2026_2027.csv';
const csv = readFileSync(join(__dirname, '..', CSV_PATH), 'utf8');
const cal = loadCalendar();

describe('학사일정 넣기', () => {
  it.runIf(sameData)('2026·2027학년도 93줄 가운데 같은 줄 5개를 빼고 88건, 출처는 학부학사일정', () => {
    const built = buildCalendar(csv);
    expect(built.events).toHaveLength(88);
    expect(built.duplicates).toBe(5);
    expect(built.source).toBe('https://www.hansung.ac.kr/hansung/6096/subview.do');
    expect(calendarText(built, CSV_PATH)).toBe(readFileSync(join(__dirname, '../src/data/calendar/haksa-2026-2027.json'), 'utf8'));
  });

  it.runIf(sameData)('신청 기간: 트랙변경 1월·7월, 트랙선택 5월·11월, 일반 전과 5월·11월, 다전공 신청·변경 2월·8월, 다전공 취소 4월·10월', () => {
    const of = (kind: string) => cal.events.filter((e) => e.kind === kind).map((e) => `${e.start}~${e.end}`);
    expect(of('track-change')).toEqual(['2026-01-19~2026-01-23', '2026-07-20~2026-07-24', '2027-01-18~2027-01-22']);
    expect(of('track-select')).toEqual(['2026-05-04~2026-05-22', '2026-11-02~2026-11-20']);
    expect(of('transfer')).toEqual(['2026-05-06~2026-05-12', '2026-11-02~2026-11-06']);
    expect(of('extra-unit')).toEqual(['2026-02-02~2026-02-06', '2026-08-03~2026-08-07', '2027-02-01~2027-02-05']);
    expect(of('extra-unit-cancel')).toEqual(['2026-04-06~2026-04-10', '2026-10-12~2026-10-16']);
  });

  it('가장 가까운 신청 기간은 기준 날짜(인자)로 찾는다', () => {
    expect(nextPeriod(cal, 'track-change', '2026-11-27')).toMatchObject({ start: '2027-01-18', end: '2027-01-22', ongoing: false });
    expect(nextPeriod(cal, 'track-change', '2026-07-21')).toMatchObject({ start: '2026-07-20', ongoing: true });
    expect(nextPeriod(cal, 'track-select', '2026-11-27')).toBeNull();
  });

  it('문장: "다음 트랙 변경 신청: 2027.1.18~1.22", 기간 안이면 "지금 … 기간이에요", 일정에 없으면 학사공지', () => {
    expect(nextApplicationText('track-change', '2026-11-27')).toBe('다음 트랙 변경 신청: 2027.1.18~1.22');
    expect(nextApplicationText('track-change', '2026-07-21')).toBe('지금 트랙 변경 신청 기간이에요: 2026.7.20~7.24');
    expect(nextApplicationText('track-select', '2026-11-27')).toBe(ko.change.noWindow('트랙 선택 신청'));
  });
});

describe('트랙 바꾸면?과 지금 할 일', () => {
  it('트랙 변경 확인에 가장 가까운 신청 기간을 붙인다(날짜를 주지 않으면 붙이지 않는다)', () => {
    const c = checkChange(kim, { type: 'slot', role: 'secondary', unit: 'track-bigdata' }, cur);
    expect(buildChangeViewModel(c, cur, '2026-11-27').nextWindow).toBe('다음 트랙 변경 신청: 2027.1.18~1.22');
    expect(buildChangeViewModel(c, cur).nextWindow).toBeNull();
    const md = checkChange(kim, { type: 'add', addition: 'md', unit: 'md-ai' }, cur);
    expect(buildChangeViewModel(md, cur, '2026-11-27').nextWindow).toBeNull();
    const minor = checkChange(kim, { type: 'add', addition: 'minor', unit: 'track-bigdata' }, cur);
    expect(buildChangeViewModel(minor, cur, '2026-11-27').nextWindow).toBe('다음 다전공(제3트랙) 신청: 2027.2.1~2.5');
  });

});

describe('신청 기준(change-rules.json)', () => {
  const v = changeRulesJson.versions[0];
  it('트랙 변경 신청 달은 학사일정의 1월·7월이고, "신청 기간이 안내 페이지에 없다"는 확인 필요를 지웠다', () => {
    expect(v.trackChange.applicationMonths).toEqual([1, 7]);
    expect(JSON.stringify((v.trackChange as { _unverified?: string[] })._unverified ?? [])).not.toContain("신청 기간");
    // AE-1: 시작 학기 확인 필요를 지우고 3~7학기로 확정(전공트랙제도 6213 + 학사 담당 부서 답변)
    expect(v.trackChange.enrolledTerms).toEqual({ from: 3, to: 7 });
    expect((v.trackChange as { _unverified?: string[] })._unverified).toBeUndefined();
    const c = checkChange(kim, { type: 'slot', role: 'secondary', unit: 'track-bigdata' }, cur);
    expect(c.conditions).toContainEqual(expect.objectContaining({ kind: 'application-window', months: [1, 7] }));
  });

  it('다전공(제3트랙) 신청: 트랙제는 5~8번째 학기(4학기 이상 이수 ~ 8학기 이수 예정), 학과 소속은 3~8번째 학기(2학기 이상 이수)', () => {
    expect(v.extraUnit.applicationMonths).toEqual([2, 8]);
    expect(v.extraUnit.cancelMonths).toEqual([4, 10]);
    const track = checkChange(withStudent(kim, { completedTerms: 3 }), { type: 'add', addition: 'minor', unit: 'track-bigdata' }, cur);
    expect(track.conditions.find((c) => c.kind === 'enrolled-term')).toMatchObject({ status: 'unmet', from: 5, to: 8, current: 4 });
    const dept = checkChange(withStudent(park, { completedTerms: 3 }), { type: 'add', addition: 'minor', unit: 'track-bigdata' }, cur);
    expect(dept.conditions.find((c) => c.kind === 'enrolled-term')).toMatchObject({ status: 'met', from: 3, to: 8, current: 4 });
    expect(dept.conditions).toContainEqual(expect.objectContaining({ kind: 'application-window', months: [2, 8] }));
  });

  it('1학년 트랙 선택 신청은 5월·11월', () => {
    expect(v.trackSelect).toMatchObject({ applicationMonths: [5, 11] });
  });
});

describe('학사 규칙(common.json)', () => {
  const common = cur.commons.find((c) => c.id === 'common-2024')!;
  it('재수강: C+ 이하, 학기당 3학점·재학 중 12학점(4학년은 학기 제한 없음, F·계절학기 재수강은 12학점에 안 넣음), 성적 상한 A0', () => {
    expect(common.retake).toMatchObject({ eligibleUpTo: 'C+', maxGrade: 'A0', perTermCredits: 3, totalCredits: 12, noTermLimitFromYear: 4, excludedFromTotal: ['F 재수강', '계절학기 재수강'] });
  });

  it('수강신청 학점: 6~18학점, 성적 우수 3학점 더, 학사경고 15학점 이하, 학점이월 최대 3학점(최대 21학점), 계절학기 6학점. 기본 한도 18은 그대로', () => {
    expect(common.termCreditCap).toBe(18);
    expect(common.registration).toMatchObject({ minCredits: 6, honors: { minGpa: 4, minCredits: 15, extra: 3 }, probation: { gpaBelow: 1.75, maxCredits: 15 }, carryOver: { max: 3, totalMax: 21 }, seasonalMaxCredits: 6 });
  });

  it('로드맵 점검: 6학점보다 적게 계획한 학기는 막지 않고 알리고, 18학점을 넘기면 늘릴 수 있는 한도(21학점)를 함께 알린다', () => {
    const r = roadmapFor(kim, [
      { term: 6, items: [{ kind: 'credits', area: 'free', credits: 3 }] },
      { term: 7, items: [{ kind: 'credits', area: 'free', credits: 21 }] },
    ]);
    const check = checkRoadmap(kim, r, cur);
    expect(check.problems).toContainEqual({ kind: 'under-credit-min', term: 6, credits: 3, min: 6 });
    expect(check.creditRules).toEqual({ min: 6, cap: 18, extendedCap: 21 });
    const vm = buildRoadmapViewModel(check, r, cur);
    expect(vm.terms.find((t) => t.term === 6)!.problems).toContain('3학점 · 학기당 6학점 이상 신청해요');
    expect(vm.terms.find((t) => t.term === 7)!.problems[0]).toContain('이월을 더해 21학점까지');
  });
});
