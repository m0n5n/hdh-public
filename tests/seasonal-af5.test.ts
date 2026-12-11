// AF-5(2026-12-04): 계절학기 한눈에. 원문은 학교 계절학기 안내(hansung/6224, 2026.01.23 수정) → src/data/rules/seasonal.json.
// 한 계절 최대 6학점(학점교류 포함), 8학기 이내만, 졸업을 얼마나 당기는지, 지금 시기(오늘은 인자), 계절학기 공지 필터.
import { describe, expect, it } from 'vitest';
import { buildSeasonalCard, seasonalPullText, seasonalSlotItem, seasonalSlotView } from '../src/features/creditSources/seasonalView';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { buildNoticesViewModel } from '../src/features/notices/viewModel';
import { loadCalendar } from '../src/lib/calendar';
import { seasonWindows, seasonalNow, seasonalRules } from '../src/lib/calendar/seasonal';
import { academicNotices, loadNotices, type NoticeData } from '../src/lib/notices';
import { SEASONAL_ELIGIBLE_TERMS, SEASONAL_MAX_CREDITS, autoPlan, checkRoadmap, criticalPath, seasonalPullForward, withCombination, type PlanItem, type Roadmap } from '../src/lib/roadmap';
import { demoStudents } from '../src/lib/school';
import common from '../src/data/curriculum/common.json';
import { cur } from './fixtures';

const S = demoStudents();
const song = S.song;
const base = buildInitialRoadmap('song', song);
const cal = loadCalendar();
const add = (r: Roadmap, term: number, items: PlanItem[]): Roadmap =>
  r.terms.some((t) => t.term === term) ? { ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, ...items] } : t)) } : { ...r, terms: [...r.terms, { term, items }].sort((a, b) => a.term - b.term) };

describe('규칙 데이터(6224)', () => {
  it('최대 6학점, 8학기 이내, 공지 5월 · 11월, 원문 주소와 수정일', () => {
    const r = seasonalRules();
    expect([r.maxCredits, r.eligibleTerms, r.announceMonths.summer, r.announceMonths.winter, r.updated]).toEqual([6, 8, 5, 11, '2026-01-23']);
    expect([SEASONAL_MAX_CREDITS, SEASONAL_ELIGIBLE_TERMS]).toEqual([6, 8]);
    expect(r.url).toBe('https://www.hansung.ac.kr/hansung/6224/subview.do');
    // 교육과정 공통 규칙(수강신청 학점)과 같은 값
    const values = [...JSON.stringify(common).matchAll(/"seasonalMaxCredits":(\d+)/g)].map((m) => Number(m[1]));
    expect(values.length).toBeGreaterThan(0);
    expect(values.every((v) => v === r.maxCredits)).toBe(true);
  });
});

describe('지금 시기(오늘은 인자, 학사일정에서 개강 · 종강)', () => {
  it('학사일정의 수업 기간: 2026 여름 6/23~7/13, 2026 겨울 12/21~2027-01-12', () => {
    expect(seasonWindows(cal).map((w) => [w.season, w.start, w.end])).toContainEqual(['winter', '2026-12-21', '2027-01-12']);
    expect(seasonWindows(cal).map((w) => [w.season, w.start, w.end])).toContainEqual(['summer', '2026-06-23', '2026-07-13']);
  });
  it('12월 4일은 겨울 계절학기 수강신청 시기(12월 21일 개강), 1월 5일은 수업 중, 3월은 여름 일정 없음 → 5월 학사공지', () => {
    expect(seasonalNow(cal, '2026-12-04')).toEqual({ kind: 'register', season: 'winter', start: '2026-12-21' });
    expect(seasonalNow(cal, '2027-01-05')).toEqual({ kind: 'class', season: 'winter', start: '2026-12-21', end: '2027-01-12' });
    expect(seasonalNow(cal, '2027-03-10')).toEqual({ kind: 'next', season: 'summer', start: null, announceMonth: 5 });
    expect(seasonalNow(cal, '2026-09-01')).toEqual({ kind: 'next', season: 'winter', start: '2026-12-21', announceMonth: 11 });
  });
  it('카드 첫 줄: 12월이면 "겨울 계절학기 수강신청 시기 · 학사공지 확인", 2027년 날짜가 없으면 "5월 · 11월 중 학사공지"', () => {
    const notices = loadNotices();
    expect(buildSeasonalCard({ calendar: cal, today: '2026-12-04', notices, pull: null }).now).toBe('겨울 계절학기 수강신청 시기 · 학사공지 확인(12월 21일 개강)');
    expect(buildSeasonalCard({ calendar: cal, today: '2027-03-10', notices, pull: null }).now).toBe('다음 여름 계절학기 일정은 아직 없어요 · 5월 · 11월 중 학사공지');
    const card = buildSeasonalCard({ calendar: cal, today: '2026-12-04', notices, pull: null });
    expect(card.links.map((l) => l.href)).toEqual(['https://www.hansung.ac.kr/hansung/6224/subview.do', 'https://hansung.ac.kr/hansung/6172/subview.do', '/todo?tab=calendar']);
    expect(card.points).toContain('한 계절학기에 최대 6학점(타대학 학점교류 포함)');
  });
});

describe('로드맵의 계절학기 칸', () => {
  const slot = (credits: number, term = 6) => seasonalSlotItem(base, term, 'winter', SEASONAL_MAX_CREDITS - credits);
  it('칸 하나는 과목 미정 3학점(남은 자리만큼), 일반선택으로 세고 계절학기 표시', () => {
    expect(slot(0)).toMatchObject({ kind: 'custom', source: 'regular', season: 'winter', credits: 3, recognition: 'free' });
    expect(slot(4).credits).toBe(2);
    expect(seasonalSlotView({ term: 6, season: 'winter', credits: 6, cap: 6 })).toEqual({ text: '겨울 계절학기 6 / 6학점', add: null, blocked: '한 계절학기 6학점까지예요' });
  });
  it('한 계절 6학점 한도: 3 + 3은 괜찮고 3 + 3 + 3이면 알린다(학점교류 계절 포함)', () => {
    const one = add(base, 6, [slot(0)]);
    const two = add(one, 6, [{ ...slot(0), id: 'custom-seasonal-6-2' }]);
    expect(checkRoadmap(song, two, cur).problems.filter((p) => p.kind === 'over-seasonal-cap')).toEqual([]);
    const three = add(two, 6, [{ ...slot(0), id: 'custom-seasonal-6-3' }]);
    expect(checkRoadmap(song, three, cur).problems.filter((p) => p.kind === 'over-seasonal-cap')).toEqual([{ kind: 'over-seasonal-cap', term: 6, credits: 9, cap: 6 }]);
    const ex: PlanItem = { kind: 'custom', id: 'custom-exchange-6-1', name: '교류 과목', credits: 3, source: 'exchange', recognition: 'free', majorApproved: false, slot: 'primary', season: 'winter', partner: '가상대학', status: 'planned' };
    expect(checkRoadmap(song, add(two, 6, [ex]), cur).problems.some((p) => p.kind === 'over-seasonal-cap')).toBe(true);
  });
  it('8학기를 넘긴 뒤 방학(9학기 뒤)은 막고 세지 않는다. 8학기 뒤 겨울은 된다', () => {
    const late = seasonalSlotItem(base, 9, 'summer', 6);
    const c9 = checkRoadmap(song, add(base, 9, [late]), cur);
    expect(c9.problems.filter((p) => p.kind === 'seasonal-ineligible').map((p) => [p.term, p.kind === 'seasonal-ineligible' && p.limit])).toEqual([[9, 8]]);
    expect(c9.terms.find((t) => t.term === 9)!.seasonalCredits).toBe(0);
    expect(seasonalSlotView({ term: 9, season: 'summer', credits: 0, cap: 6 })).toMatchObject({ add: null, blocked: '8학기를 넘긴 뒤 방학에는 계절학기를 들을 수 없어요' });
    const c8 = checkRoadmap(song, add(base, 8, [seasonalSlotItem(base, 8, 'winter', 6)]), cur);
    expect(c8.problems.some((p) => p.kind === 'seasonal-ineligible')).toBe(false);
    expect(c8.terms.find((t) => t.term === 8)!.seasonalCredits).toBe(3);
  });
  it('자동 배치도 8학기 뒤 방학에는 계절학기를 넣지 않는다', () => {
    const plan = autoPlan(withCombination(song, base), cur, { extras: { seasonal: true }, targetTerm: 10 }).main;
    expect(plan.seasons.every((s) => s.afterTerm <= SEASONAL_ELIGIBLE_TERMS)).toBe(true);
  });
  it('넣은 계절학기 칸은 졸업 시기 계산에 들어간다: 남은 학점이 칸만큼 준다(로드맵대로)', () => {
    const before = checkRoadmap(song, base, cur).projected!.report.remaining.credits;
    const after = checkRoadmap(song, add(base, 6, [slot(0)]), cur).projected!.report.remaining.credits;
    expect(before - after).toBeGreaterThanOrEqual(0);
    expect(before - after).toBeLessThanOrEqual(3);
  });
});

describe('졸업 당김: "계절학기 n학점이면 졸업이 ○학기 당겨져요"', () => {
  it('#song: 졸업 내비 2028년 8월(9학기) → 겨울 · 여름 계절학기 12학점이면 2028년 2월(8학기), 한 학기 당겨진다', () => {
    const s = withCombination(song, base);
    const g = criticalPath(s, base, cur).graduation;
    expect([g.term, g.degree]).toEqual([9, { year: 2028, month: 8 }]);
    const pull = seasonalPullForward(s, cur, { baseTerm: g.term })!;
    expect([pull.baseTerm, pull.term, pull.terms, pull.credits, pull.degree]).toEqual([9, 8, 1, 12, { year: 2028, month: 2 }]);
    expect(pull.seasons.every((x) => x.credits <= SEASONAL_MAX_CREDITS && x.afterTerm <= SEASONAL_ELIGIBLE_TERMS)).toBe(true);
    expect(seasonalPullText(pull, '2028년 2월')).toBe('계절학기 12학점이면 졸업이 1학기 당겨져요(2028년 2월)');
  });
  it('이미 정규 학기에 졸업하는 학생(#kim)은 당길 학기가 없다', () => {
    const kim = S.kim;
    const r = buildInitialRoadmap('kim', kim);
    const s = withCombination(kim, r);
    expect(seasonalPullForward(s, cur, { baseTerm: criticalPath(s, r, cur).graduation.term })).toBeNull();
    expect(seasonalPullText(null)).toBe('지금 계획에서는 계절학기를 넣어도 졸업 학기는 그대로예요');
  });
});

describe('계절학기 공지(제목 · 날짜 · 링크만)', () => {
  const fake: NoticeData = {
    asOf: '2026-12-01',
    sources: [],
    notices: [
      { id: 'a', category: '학사', detail: '', title: '2026학년도 겨울 계절학기 수강신청 안내', department: '학사지원팀', organization: null, postedAt: '2026-11-20', deadline: null, deadlineInTitle: null, url: 'https://hansung.ac.kr/x/a', board: '한성공지', checkedAt: '2026-12-01' },
      { id: 'b', category: '기타', detail: '', title: 'K-MOOC 학점인정 신청 안내', department: '교학팀', organization: null, postedAt: '2026-11-28', deadline: null, deadlineInTitle: null, url: 'https://hansung.ac.kr/x/b', board: '한성공지', checkedAt: '2026-12-01' },
      { id: 'c', category: '현장실습', detail: '', title: '현장실습 모집', department: 'IPP', organization: null, postedAt: '2026-11-29', deadline: null, deadlineInTitle: null, url: 'https://hansung.ac.kr/x/c', board: '한성공지', checkedAt: '2026-12-01' },
      { id: 'd', category: '학사', detail: '', title: '타대학 학점교류 신청 안내', department: '학사지원팀', organization: null, postedAt: '2026-10-01', deadline: null, deadlineInTitle: null, url: 'https://hansung.ac.kr/x/d', board: '한성공지', checkedAt: '2026-12-01' },
      { id: 'e', category: '학사', detail: '', title: '여름 계절학기 성적 안내', department: '학사지원팀', organization: null, postedAt: '2026-08-01', deadline: null, deadlineInTitle: null, url: 'https://hansung.ac.kr/x/e', board: '한성공지', checkedAt: '2026-12-01' },
    ],
  };
  it('카드 아래 최근 3건: 낱말(계절학기 · K-MOOC · 학점교류)이 든 제목, 게시일 늦은 순', () => {
    expect(academicNotices(fake.notices).map((n) => n.id)).toEqual(['b', 'a', 'd']);
    const card = buildSeasonalCard({ calendar: cal, today: '2026-12-04', notices: fake, pull: null });
    expect(card.notices).toEqual([
      { id: 'b', date: '2026-11-28', title: 'K-MOOC 학점인정 신청 안내', url: 'https://hansung.ac.kr/x/b' },
      { id: 'a', date: '2026-11-20', title: '2026학년도 겨울 계절학기 수강신청 안내', url: 'https://hansung.ac.kr/x/a' },
      { id: 'd', date: '2026-10-01', title: '타대학 학점교류 신청 안내', url: 'https://hansung.ac.kr/x/d' },
    ]);
    expect(card.noticesEmpty).toBeNull();
  });
  it('지금 모은 공지(2026-11-26)에는 없어 빈 안내와 기준일', () => {
    const card = buildSeasonalCard({ calendar: cal, today: '2026-12-04', notices: loadNotices(), pull: null });
    expect(card.notices).toEqual([]);
    expect(card.noticesEmpty).toBe('2026-11-26까지 모은 공지에는 없어요 · 학교 공지사항에서 확인해요');
  });
  it('공지 탭 "계절학기" 칩: 학사 분류만 보이고, 없으면 기준일과 함께 빈 안내', () => {
    const vm = buildNoticesViewModel(fake, { today: '2026-12-04', terms: [], filter: '학사', includeClosed: true, isDept: false });
    expect(vm.chips.find((c) => c.id === '학사')!.label).toBe('계절학기');
    expect(vm.items.map((i) => i.id).sort()).toEqual(['a', 'd', 'e']);
    const empty = buildNoticesViewModel(loadNotices(), { today: '2026-12-04', terms: [], filter: '학사', includeClosed: true, isDept: false });
    expect(empty.items).toEqual([]);
    expect(empty.empty).toBe('2026-11-26까지 모은 공지에는 계절학기 · K-MOOC · 학점교류 공지가 없어요. 학교 공지사항에서 확인해요');
  });
});
