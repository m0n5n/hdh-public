// I-1: 졸업 내비게이션(놓치면 1년 밀리는 과목), 휴학 타임머신, 졸업장 미리보기.
// 기대값은 docs/scenarios.md "졸업 내비 · 휴학 타임머신 · 졸업장 미리보기"에 손으로 센 값이다.
import { describe, expect, it } from 'vitest';
import { loadCalendar } from '../src/lib/calendar';
import { parseCurriculum } from '../src/lib/curriculum/load';
import { applyChange } from '../src/lib/engine';
import {
  calendarOf,
  compareLeave,
  criticalPath,
  diplomaPreview,
  diplomaRules,
  draftPlan,
  leaveRules,
  militaryReturn,
  newPracticumItem,
  plannedPracticumCredits,
  practicumRules,
  requirementBasis,
  withExchangeTerm,
  withPracticumTerm,
  type Roadmap,
} from '../src/lib/roadmap';
import { buildNavViewModel, recalcText } from '../src/features/navigate/viewModel';
import { buildLeaveViewModel, defaultLeaveStart, startOptions } from '../src/features/timemachine/viewModel';
import { buildDiplomaViewModel } from '../src/features/diploma/viewModel';
import { choi, cur, han, kim, lee, park, roadmapFor } from './fixtures';
import * as sample from './sample';

const events = loadCalendar().events;
const draft = (s: typeof kim): Roadmap => roadmapFor(s, draftPlan(s, cur).terms);
/** 로드맵에서 과목 하나를 다른 학기로 옮긴 사본 */
function moveCourse(r: Roadmap, code: string, to: number): Roadmap {
  const item = r.terms.flatMap((t) => t.items).find((i) => i.kind === 'course' && i.code === code)!;
  const without = r.terms.map((t) => ({ ...t, items: t.items.filter((i) => i !== item) }));
  return { ...r, terms: without.some((t) => t.term === to) ? without.map((t) => (t.term === to ? { ...t, items: [...t.items, item] } : t)) : [...without, { term: to, items: [item] }] };
}

describe('졸업 내비게이션: 놓치면 1년 밀리는 과목', () => {
  it('가상 학생 5명의 예상 졸업 시기(로드맵 초안 그대로)', () => {
    const at = (s: typeof kim) => criticalPath(s, draft(s), cur).graduation;
    expect(at(kim)).toMatchObject({ term: 8, calendar: { year: 2027, semester: 2 }, degree: { year: 2028, month: 2 }, overtime: false });
    expect(at(park)).toMatchObject({ term: 8, calendar: { year: 2028, semester: 2 }, degree: { year: 2029, month: 2 } });
    expect(at(lee)).toMatchObject({ term: 8, calendar: { year: 2029, semester: 2 }, degree: { year: 2030, month: 2 } });
    // 한다온은 2024학년도에 쉬어(기록 없음) 순번 8학기가 2027-2학기다
    expect(at(han)).toMatchObject({ term: 8, calendar: { year: 2027, semester: 2 }, degree: { year: 2028, month: 2 } });
    expect(at(choi)).toMatchObject({ term: 8, calendar: { year: 2027, semester: 2 }, degree: { year: 2028, month: 2 } });
  });

  it('김상상: 1학기에만 열리는 전공필수(R013015, 7학기=2027-1)는 여유 0이라 놓치면 1년 밀린다', () => {
    const nav = criticalPath(kim, draft(kim), cur);
    const n = nav.nodes.find((x) => x.id === 'R013015')!;
    expect(n).toMatchObject({ offered: [1], earliest: 7, latest: 7, planned: 7, effective: 7, slack: 0, oneYear: true, late: false });
    expect(nav.nodes.filter((x) => x.oneYear).map((x) => x.id).sort()).toEqual(['R013015', 'R01F005']);
    expect(nav.delayTerms).toBe(0);
  });

  it('1학기에만 열리는 전공필수를 2학기(8학기)로 미루면 다음 1학기(9학기)에야 들을 수 있어 졸업이 2학기(1년) 밀린다', () => {
    const nav = criticalPath(kim, moveCourse(draft(kim), 'R013015', 8), cur);
    const n = nav.nodes.find((x) => x.id === 'R013015')!;
    expect(n).toMatchObject({ planned: 8, effective: 9, latest: 7, slack: -2, late: true, delayTerms: 2 });
    expect(nav.delayTerms).toBe(2);
    expect(nav.graduation).toMatchObject({ term: 10, degree: { year: 2029, month: 2 }, overtime: true });
  });

  it('이미 마친 과목은 빠진다(김상상이 들은 전공필수 R013012)', () => {
    const nav = criticalPath(kim, draft(kim), cur);
    expect(nav.nodes.some((x) => x.code === 'R013012')).toBe(false);
    for (const x of nav.nodes) expect(kim.records.some((r) => r.code === x.code)).toBe(false);
  });

  it('필수 학점을 다른 필수 과목으로 채우는 계획이면, 계획에 없는 남은 필수 과목은 꼭 들어야 하는 과목이 아니다', () => {
    const nav = criticalPath(kim, draft(kim), cur);
    // R013006은 지금 남은 전공필수지만 초안이 다른 전공필수로 15학점을 채워 계획을 마치면 남지 않는다
    expect(nav.nodes.some((x) => x.id === 'R013006')).toBe(false);
  });

  it('선수과목 3단계 체인(예시 교육과정: 통계학개론 → 계량경제학 → 캡스톤디자인)', () => {
    const s = sample.withStudent(sample.kim, { records: sample.kim.records.filter((r) => r.code !== 'EC210') });
    const r = sample.roadmapFor(s, []);
    const at8 = criticalPath(s, r, sample.cur);
    const by = (id: string) => at8.nodes.find((x) => x.id === id)!;
    expect(by('EC490').requires).toEqual(['EC305']);
    expect(by('EC305').requires).toEqual(['EC210']);
    expect(at8.edges).toEqual(expect.arrayContaining([{ from: 'EC305', to: 'EC490', kind: 'official' }, { from: 'EC210', to: 'EC305', kind: 'official' }]));
    // 6학기=2026-2. 가장 이른: EC210 6, EC305(2학기만) 8, EC490(2학기만) 10
    expect([by('EC210').earliest, by('EC305').earliest, by('EC490').earliest]).toEqual([6, 8, 10]);
    // 목표 8학기: 캡스톤 8, 계량경제학 6, 통계학개론 5(지난 학기) → 이미 늦어 2학기 밀린다
    expect([by('EC210').latest, by('EC305').latest, by('EC490').latest]).toEqual([5, 6, 8]);
    expect(at8.delayTerms).toBe(2);
    // 목표를 10학기로 두면 계량경제학·캡스톤은 여유 0, 한 학기에만 열려 놓치면 1년 밀린다
    const at10 = criticalPath(s, r, sample.cur, { targetTerm: 10 });
    const b10 = (id: string) => at10.nodes.find((x) => x.id === id)!;
    expect([b10('EC210').latest, b10('EC305').latest, b10('EC490').latest]).toEqual([7, 8, 10]);
    expect([b10('EC210').oneYear, b10('EC305').oneYear, b10('EC490').oneYear]).toEqual([false, true, true]);
    expect(at10.delayTerms).toBe(0);
  });

  it('개설 정보가 없는 과목(지금 열리지 않는 옛 과목)은 학기를 세지 않고 "학부 확인"으로 둔다', () => {
    const catalog = { courses: (sample.raw.catalog as { courses: { code: string }[] }).courses.map((c) => (c.code === 'EC490' ? { ...c, retired: true } : c)) };
    const cur2 = parseCurriculum({ ...sample.raw, catalog });
    const s = sample.withStudent(sample.kim, { records: sample.kim.records.filter((r) => r.code !== 'EC210') });
    const nav = criticalPath(s, sample.roadmapFor(s, []), cur2, { targetTerm: 10 });
    const n = nav.nodes.find((x) => x.id === 'EC490')!;
    expect(n).toMatchObject({ noOffering: true, offered: [], earliest: null, latest: null, effective: null, late: false, oneYear: false });
    // 캡스톤 뒤를 셀 수 없으니 계량경제학의 가장 늦은 학기는 목표 학기 기준
    expect(nav.nodes.find((x) => x.id === 'EC305')!.latest).toBe(10);
  });

  it('학점 길이: 남은 학점 ÷ 남은 학기를 학기 한도(18, 늘리면 21)와 비교한다', () => {
    expect(criticalPath(kim, draft(kim), cur).load).toEqual({ remaining: 45, terms: 3, average: 15, cap: 18, extendedCap: 21, seasonalMax: 6, level: 'ok' });
    // 한다온: 54학점 ÷ 3학기 = 18 → 기본 한도 안
    expect(criticalPath(han, draft(han), cur).load).toMatchObject({ remaining: 54, terms: 3, average: 18, level: 'ok' });
    // 목표를 7학기로 당기면 54 ÷ 2 = 27 → 21도 넘는다
    expect(criticalPath(han, draft(han), cur, { targetTerm: 7 }).load).toMatchObject({ average: 27, level: 'over' });
  });

  it('화면 값: 띠와 한 줄 결론, 경로 다시 계산', () => {
    const r = draft(kim);
    const nav = criticalPath(kim, r, cur);
    const vm = buildNavViewModel(nav, kim, r, cur);
    expect(vm.degreeText).toBe('2028년 2월');
    expect(vm.band.lead).toBe('지금 로드맵이면 2028년 2월에 졸업해요');
    expect(vm.band.oneYear).toBe('놓치면 1년 밀리는 과목 2개');
    expect(vm.lead.text).toBe('2028년 2월에 졸업해요. 놓치면 1년 밀리는 과목이 2개 있어요');
    const row = vm.rows.find((x) => x.id === 'R013015')!;
    expect(row.chips.map((c) => c.text)).toEqual(['놓치면 1년 밀려요']);
    expect(row.offeredText).toBe('1학기에만 열려요');
    expect(row.windowText).toBe('가장 이른 2027-1학기 · 가장 늦은 2027-1학기');
    expect(row.emphasize).toBe(true);
    const late = criticalPath(kim, moveCourse(r, 'R013015', 8), cur);
    expect(buildNavViewModel(late, kim, r, cur).band.late).toBe('이대로면 졸업이 2학기 밀려요');
    expect(recalcText(nav.graduation, late.graduation)).toEqual({ text: '경로 다시 계산: 졸업 2028-02 → 2029-02', changed: true });
    expect(recalcText(nav.graduation, nav.graduation).changed).toBe(false);
    expect(buildNavViewModel(late, kim, r, cur).overtime?.text).toBe('9학기부터는 신청 학점만큼 등록금(학기초과)');
  });
});

describe('휴학 타임머신', () => {
  it('규칙 데이터는 원문 값과 출처를 갖는다', () => {
    const r = leaveRules();
    expect(r.kinds.general).toMatchObject({ perTime: [1, 2], totalTerms: 6, militaryExcluded: true, freshmanFirstYear: false, counselingRequired: true });
    expect(r.kinds.startup).toMatchObject({ perTime: [1, 2], totalTerms: 4 });
    expect(r.kinds.maternity.calculated).toBe(false);
    expect(r.militaryELearning.maxCredits).toBe(6);
    expect(r.pointsDuringLeave.cap).toBe(200);
    for (const k of Object.values(r.kinds)) expect(k.source).toMatch(/hansung\.ac\.kr\/hansung\/62(48|50)/);
  });

  it('일반휴학 한 학기(2027-1): 그 뒤 학기의 1·2학기가 바뀌어 1학기에만 열리는 과목을 옮기고, 졸업이 한 학기 밀린다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 1 }, events);
    expect(c.issues).toEqual([]);
    expect(c.leaveTerms).toEqual(['2027-1']);
    expect(c.returnTerm).toBe('2027-2');
    expect(c.afterTerm).toBe(6);
    expect(c.before.graduation.degree).toEqual({ year: 2028, month: 2 });
    expect(c.after.graduation.degree).toEqual({ year: 2028, month: 8 });
    // 7학기가 2027-1 → 2027-2로 바뀌어 R013015(1학기만)는 8학기(2028-1)로 간다
    expect(c.moved).toContainEqual({ code: 'R013015', area: 'secondary', from: 7, to: 8 });
    expect(c.after.check.problems.filter((p) => p.kind === 'not-offered')).toEqual([]);
    const shift = c.courses.find((x) => x.id === 'R013015')!;
    expect(shift).toMatchObject({ before: { term: 7, calendar: '2027-1' }, after: { term: 8, calendar: '2028-1' }, returnTermMatch: false });
    // 지금 판은 바뀌지 않는다
    expect(c.before.check.graduationTerm).toBe(8);
    expect(calendarOf(kim, 7)).toEqual({ year: 2027, semester: 1 });
  });

  it('두 학기를 쉬면 1·2학기가 그대로라 옮길 과목이 없고 졸업이 1년 밀린다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 2 }, events);
    expect(c.moved).toEqual([]);
    expect(c.after.graduation.degree).toEqual({ year: 2029, month: 2 });
  });

  it('일반휴학: 1회 1·2학기, 통산 6학기 초과 경고', () => {
    const over = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 2, usedGeneral: 5 }, events);
    expect(over.issues).toContainEqual({ kind: 'over-total', leave: 'general', used: 5, terms: 2, total: 6 });
    const ok = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 2, usedGeneral: 4 }, events);
    expect(ok.issues.some((i) => i.kind === 'over-total')).toBe(false);
    const three = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 3 }, events);
    expect(three.issues).toContainEqual({ kind: 'per-time', leave: 'general', terms: 3, allowed: [1, 2] });
  });

  it('신입생은 입학한 해에 일반휴학을 할 수 없다(군휴학은 된다)', () => {
    expect(compareLeave(lee, draft(lee), cur, { kind: 'general', start: '2026-2', terms: 1 }, events).issues).toContainEqual({ kind: 'freshman-year', year: 2026 });
    expect(compareLeave(lee, draft(lee), cur, { kind: 'general', start: '2027-1', terms: 1 }, events).issues).toEqual([]);
    expect(compareLeave(lee, draft(lee), cur, { kind: 'military', enlist: '2026-12', discharge: '2028-06' }, events).issues.some((i) => i.kind === 'freshman-year')).toBe(false);
  });

  it('군휴학은 일반휴학 통산에 세지 않는다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'military', enlist: '2027-02', discharge: '2028-08', usedGeneral: 6 }, events);
    expect(c.issues).toEqual([]);
    // 2027-02 입영 → 2027-1부터, 2028-08 전역 → 2028-2 복학: 3학기
    expect(c.leaveTerms).toEqual(['2027-1', '2027-2', '2028-1']);
    expect(c.returnTerm).toBe('2028-2');
    expect(c.eLearningCredits).toBe(6);
  });

  it('수업일수 1/4 규칙(대략): 개강일 + 16주의 1/4(28일)', () => {
    // 2028학년도는 학사일정이 없어 학기 개시일(3월 1일)로 센다 → 1/4은 3월 29일 무렵
    expect(militaryReturn('2026-12', '2028-02', events)).toMatchObject({ term: '2028-1', maybe: null, startTerm: '2026-2' });
    expect(militaryReturn('2026-12', '2028-03', events)).toMatchObject({ term: '2028-2', maybe: { term: '2028-1', quarterDate: '2028-03-29' } });
    expect(militaryReturn('2026-12', '2028-04', events)).toMatchObject({ term: '2028-2', maybe: null });
    // 2026-2학기는 학사일정의 개강일(2026-08-31) + 28일 = 2026-09-28
    expect(militaryReturn('2025-03', '2026-09', events).maybe).toEqual({ term: '2026-2', quarterDate: '2026-09-28' });
    // 중간고사(2026-04-21~27) 뒤인 5월 입영이면 중간고사 성적 인정 안내
    expect(militaryReturn('2026-05', '2027-11', events).midtermOption).toBe(true);
    expect(militaryReturn('2026-03', '2027-09', events).midtermOption).toBe(false);
  });

  it('휴학 중 비교과는 200포인트까지만 인정한다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 1, leavePoints: 300 }, events);
    expect(c.issues).toContainEqual({ kind: 'leave-points-cap', points: 300, cap: 200 });
    expect(c.points.duringLeave).toBe(200);
  });

  it('신청 기간은 학사일정에서 찾고, 없으면 원문의 신청 달을 보인다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 1 }, events);
    expect(c.leavePeriod).toEqual({ start: '2027-02-01', end: '2027-02-26', name: '휴·복학 신청' });
    expect(c.returnPeriod).toBeNull();
    const vm = buildLeaveViewModel(c, cur, false);
    expect(vm.lead).toBe('휴학하면 졸업이 2028년 2월에서 2028년 8월로 바뀌어요');
    expect(vm.apply.leave).toBe('휴학 신청: 2027.02.01 ~ 2027.02.26');
    expect(vm.apply.ret).toBe('복학 신청: 7월~8월(학교 공지 확인)');
    expect(vm.notes).toContain('일반휴학은 평생지도교수 상담·승인 필요(신청 뒤 2일 안)');
    expect(vm.critical.find((x) => x.id === 'R013015')).toMatchObject({ before: '2027년 1학기', after: '2028년 1학기', returnMatch: '복학 학기에는 열리지 않아요(1학기에만)' });
  });

  it('트랙 변경·다전공 신청 가능 학기(재학 순번)의 달력 학기가 휴학만큼 밀린다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 1 }, events);
    expect(c.windows.trackChange).toMatchObject({ from: 3, to: 7, before: { from: '2025-1', to: '2027-1' }, after: { from: '2025-1', to: '2027-2' } });
  });

  it('모성보호휴학은 계산하지 않는다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'maternity', start: '2027-1', terms: 2 }, events);
    expect(c.calculated).toBe(false);
    expect(c.issues).toContainEqual({ kind: 'not-calculated', leave: 'maternity' });
    expect(c.after.graduation.degree).toEqual(c.before.graduation.degree);
  });

  it('휴학 판을 로드맵으로 쓰면 그 로드맵만 달력이 밀린다', () => {
    const c = compareLeave(kim, draft(kim), cur, { kind: 'general', start: '2027-1', terms: 1 }, events);
    expect(c.after.roadmap.leaves).toEqual([{ afterTerm: 6, terms: 1, kind: 'general' }]);
    expect(criticalPath(kim, c.after.roadmap, cur).graduation.degree).toEqual({ year: 2028, month: 8 });
  });

  it('시작 학기의 처음 값은 오늘 뒤에 시작하는 첫 학기', () => {
    expect(defaultLeaveStart('2026-11-27', '2026-2')).toBe('2027-1');
    expect(defaultLeaveStart('2026-07-10', '2026-2')).toBe('2026-2');
    expect(defaultLeaveStart('2026-11-27', '2027-1')).toBe('2027-1');
    expect(startOptions('2027-1', 3)).toEqual(['2027-1', '2027-2', '2028-1']);
  });
});

describe('졸업장 미리보기', () => {
  it('학번별 졸업 학점: 15학번 이전 140학점(비교과 해당 없음), 16학번 이후 130학점·800포인트', () => {
    expect(requirementBasis(2015)).toEqual({ credits: 140, points: null });
    expect(requirementBasis(2010)).toEqual({ credits: 140, points: null });
    expect(requirementBasis(2016)).toEqual({ credits: 130, points: 800 });
    expect(requirementBasis(2024)).toEqual({ credits: 130, points: 800 });
  });

  it('김상상: 융합전공 I 두 트랙 모두 학위 칸, 학위 명칭은 비워 둔다', () => {
    const p = diplomaPreview(kim, draft(kim), cur);
    expect(p.outcome).toBe('graduate');
    expect(p.degrees.map((d) => [d.unitName, d.kind, d.met, d.name])).toEqual([
      ['기업ㆍ경제분석트랙', 'degree', true, null],
      ['경제금융투자트랙', 'degree', true, null],
    ]);
    expect(p.requirements.map((r) => [r.id, r.status])).toEqual([
      ['credits', 'met'],
      ['areas', 'met'],
      ['points', 'met'],
      ['gpa', 'met'],
      ['unit', 'self-check'],
    ]);
    expect(p.graduation.degree).toEqual({ year: 2028, month: 2 });
  });

  it('산학협력 15학점 경계', () => {
    expect(diplomaPreview(kim, draft(kim), cur, { industryCreditsEarned: 14 }).industry).toMatchObject({ credits: 14, need: 15, earned: false });
    expect(diplomaPreview(kim, draft(kim), cur, { industryCreditsEarned: 15 }).industry).toMatchObject({ credits: 15, earned: true });
    // 이미 딴 9학점 + 로드맵에 국내현장실습 2개월 6학점 = 15
    const r = draft(kim);
    const withItem: Roadmap = { ...r, terms: r.terms.map((t) => (t.term === 8 ? { ...t, items: [...t.items, newPracticumItem('domestic-2m')] } : t)) };
    expect(plannedPracticumCredits(withItem, kim.completedTerms)).toEqual({ domestic: 6, overseas: 0, total: 6 });
    expect(diplomaPreview(kim, withItem, cur, { industryCreditsEarned: 9 }).industry).toMatchObject({ before: 9, planned: 6, credits: 15, earned: true });
  });

  it('글로벌리더 12학점 경계', () => {
    expect(diplomaPreview(kim, draft(kim), cur, { exchangeCreditsEarned: 11 }).global).toMatchObject({ credits: 11, need: 12, earned: false });
    expect(diplomaPreview(kim, draft(kim), cur, { exchangeCreditsEarned: 12 }).global).toMatchObject({ credits: 12, earned: true });
  });

  it('둘 다 채우면 둘 다 기재', () => {
    const p = diplomaPreview(kim, draft(kim), cur, { industryCreditsEarned: 15, exchangeCreditsEarned: 12 });
    expect([p.industry.earned, p.global.earned]).toEqual([true, true]);
    const vm = buildDiplomaViewModel(p, cur.updatedAt);
    expect(vm.notes.map((n) => n.text)).toEqual(['"산학협력" 기재 조건을 채워요', '"글로벌리더" 기재 조건을 채워요']);
  });

  it('부전공은 학위를 주지 않는다', () => {
    const s = applyChange(kim, { additions: [{ type: 'minor', unit: 'track-bigdata' }] });
    const r = roadmapFor(s, draftPlan(s, cur).terms);
    const p = diplomaPreview(s, r, cur);
    expect(p.degrees.every((d) => d.kind === 'degree')).toBe(true);
    expect(p.additions).toContainEqual(expect.objectContaining({ type: 'minor', unitName: '빅데이터트랙' }));
    const vm = buildDiplomaViewModel(p, cur.updatedAt);
    expect(vm.additions.find((a) => a.key.startsWith('minor'))!.sub).toBe('부전공은 학위를 주지 않아요');
  });

  it('"이렇게 바꾸면?": 교환·방문학생 한 학기(15학점)면 글로벌리더, 현장실습 4개월(15학점)이면 산학협력', () => {
    const r = draft(kim);
    const ex = withExchangeTerm(kim, r, cur)!;
    expect(ex.term).toBe(7);
    expect(diplomaPreview(kim, ex.roadmap, cur).global).toMatchObject({ planned: 15, earned: true });
    const pr = withPracticumTerm(kim, r, cur)!;
    expect(pr.roadmap.terms.find((t) => t.term === pr.term)!.items.some((i) => i.kind === 'credits' && i.practicum === 'domestic-4m')).toBe(true);
    expect(diplomaPreview(kim, pr.roadmap, cur).industry).toMatchObject({ planned: 15, earned: true });
    // 원본은 그대로
    expect(diplomaPreview(kim, r, cur).industry.planned).toBe(0);
  });

  it('화면 값: 워터마크와 제목, 진행 막대 문장', () => {
    const vm = buildDiplomaViewModel(diplomaPreview(kim, draft(kim), cur, { industryCreditsEarned: 9 }), cur.updatedAt);
    expect(vm.title).toBe('내 졸업 미리보기');
    expect(vm.watermark).toBe('미리보기 · 공식 증명서 아님');
    expect(vm.notes[0]).toMatchObject({ credits: '9 / 15학점', percent: 60, text: '산학협력까지 현장실습 6학점 더', earned: false });
    expect(vm.degrees[0].name).toBe('학위 명칭은 학사운영팀 확인');
    expect(vm.when).toBe('예상 졸업 2028년 2월');
  });

  it('규칙 데이터의 출처', () => {
    const r = diplomaRules();
    expect(r.certificateNotes).toMatchObject({ industry: { credits: 15 }, global: { credits: 12 }, both: true });
    expect(r.certificateNotes.source).toContain('PDF 27쪽(인쇄 25쪽)');
    expect(r.degrees.name).toBeNull();
    expect(r.degreeMonths.months).toEqual([2, 8]);
    expect(practicumRules().programs.map((p) => [p.id, p.credits])).toEqual([
      ['domestic-1m', 3],
      ['domestic-2m', 6],
      ['domestic-4m', 15],
      ['ipp-4m', 15],
    ]);
  });
});
