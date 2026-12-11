// 송바름(#song) 화면 값: 내 현황, 트랙 바꾸면?, 졸업 내비, 휴학 타임머신, 교양 빙고, 졸업장 미리보기, Wrapped, 상담 준비 카드, 로드맵, 학사일정이
// 계산 오류 없이 만들어지는지와, 이 학생에게 새로 붙인 값(졸업 가능 여부, 트랙변경 알림·할 일, 지난 휴학)을 확인한다.
// 체험 모드의 대표 로드맵(features/demo/data.ts buildInitialRoadmap)과 같은 방법으로 로드맵을 만든다: 2026-2는 수강 중 7과목, 그 뒤는 초안.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildBingoViewModel } from '../src/features/bingo/viewModel';
import { buildCalendarViewModel, calendarFile, plannedChangeTodo } from '../src/features/calendar/viewModel';
import { buildChangeViewModel, buildOutlookViewModel } from '../src/features/change/viewModel';
import { signalQuestion } from '../src/features/consult/viewModel';
import { buildDiplomaViewModel } from '../src/features/diploma/viewModel';
import { buildActivitiesViewModel } from '../src/features/extracurricular/viewModel';
import { buildNavViewModel } from '../src/features/navigate/viewModel';
import { buildRoadmapViewModel } from '../src/features/roadmap/viewModel';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { buildStatusViewModel } from '../src/features/status/viewModel';
import { buildLeaveViewModel } from '../src/features/timemachine/viewModel';
import { buildWrappedViewModel } from '../src/features/wrapped/viewModel';
import { loadCalendar } from '../src/lib/calendar';
import { checkChange, graduationOutlook, plannedRequest } from '../src/lib/change';
import { buildCard, collectSignals } from '../src/lib/consult';
import { assess } from '../src/lib/engine';
import { checkRoadmap, compareLeave, criticalPath, diplomaPreview, draftPlan, inProgressOf, usedLeaveTerms, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, roadmapFor, withStudent, song } from './fixtures';

const cal = loadCalendar();
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const roadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);
const request = plannedRequest(song)!;

describe('송바름 화면: 계산 오류 없이 열린다', () => {
  const assessment = assess(song, cur);
  const check = checkRoadmap(song, roadmap, cur);

  it('내 현황·이수 현황판: 평점 3.68(버림 표시), 21학번 판 경고', () => {
    const vm = buildStatusViewModel(assessment, cur);
    expect(vm.gpa).toEqual({ text: '3.68', ok: true });
    expect(assessment.report.versionNotes).toHaveLength(2);
    expect(ko.versionNote(2021, 2023)).toBe('21학번 과목표가 없어 2023학번 기준으로 계산했어요. 학부(과)에 확인해요');
    expect(() => buildCreditsBoard(song, roadmap, cur, 'now')).not.toThrow();
  });

  it('로드맵: 2026-2 수강 중 21학점이 한도(학점이월 21) 안이고 조합 오류가 없다', () => {
    expect(check.combinationError).toBeNull();
    expect(inProgressOf(song, roadmap)).toHaveLength(7);
    expect(check.terms.find((t) => t.term === 6)).toMatchObject({ credits: 21, creditCap: 21 });
    expect(check.problems.filter((p) => p.kind === 'over-credit-cap')).toEqual([]);
    expect(() => buildRoadmapViewModel(check, roadmap, cur)).not.toThrow();
  });

  it('졸업 내비·교양 빙고·졸업장 미리보기·Wrapped·비교과가 만들어진다(비교과는 졸업 기준 채움)', () => {
    const nav = criticalPath(song, roadmap, cur, { check });
    expect(nav.combinationError).toBeNull();
    expect(() => buildNavViewModel(nav, song, roadmap, cur)).not.toThrow();
    expect(() => buildBingoViewModel({ student: song, roadmap, cur })).not.toThrow();
    expect(() => buildDiplomaViewModel(diplomaPreview(song, roadmap, cur), cur.updatedAt)).not.toThrow();
    const wrapped = buildWrappedViewModel({ student: song, roadmap, cur, today: '2026-11-27', cal, todos: [], showGpa: true });
    expect(wrapped.cards.length).toBeGreaterThan(0);
    // 역량별 포인트 자료가 없어도 맞춤 추천이 오류 없이 돈다
    expect(song.competencyPoints).toBeUndefined();
    const ex = buildActivitiesViewModel(song, roadmap, cur);
    expect(ex.plan.status).toBe(ko.extracurricular.status.done(800));
  });
});

describe('송바름 화면: 트랙 바꾸면?(제2트랙 → 융합보안학과가 기본)', () => {
  const inProgress = inProgressOf(song, roadmap);
  const check = checkChange(song, request, cur, { inProgress });
  const vm = buildOutlookViewModel({
    student: song,
    cur,
    now: graduationOutlook(song, cur, { inProgress }),
    after: graduationOutlook(song, cur, { inProgress, request }),
    check,
    inProgress: inProgress.length,
  });

  it('바꾸려는 계획이 트랙 바꾸면?의 기본 대상이다', () => {
    expect(request).toEqual({ type: 'slot', role: 'secondary', unit: 'dept-convergence-security' });
    expect(buildChangeViewModel(check, cur, '2026-11-27').title).toBe('기업ㆍ경제분석트랙 → 융합보안학과');
  });

  it('수강 중 과목을 마쳤다고 보면 일반선택으로 들은 융합보안 5과목(15학점)을 전공으로 센다(학교 확인 필요)', () => {
    expect(check.credits?.pending.map((p) => p.code)).toEqual(['Y040015', 'Y040001', 'Y040002', 'Y040005', 'Y040004']);
    expect(check.credits?.pendingCredits).toBe(15);
    expect(check.credits?.converted.sort()).toEqual(['CTS0013', 'R013009']);
    expect(vm.pendingNote).toBe(ko.change.outlook.pendingNote);
  });

  it('졸업 가능 여부 한 줄: 지금은 21학점 학기가 필요해 2028년 2월 졸업이 어렵고, 바꾸면 계절학기 6학점으로 2028년 2월 가능', () => {
    expect(vm.feasibility.now).toEqual({ text: '계절학기까지 48학점(필요 51) · 21학점 학기가 있어야 2028년 2월 졸업', tone: 'warn' });
    expect(vm.feasibility.after).toEqual({ text: '정규 2학기 18학점씩 + 계절 6학점이면 2028년 2월 졸업', tone: 'ok' });
    expect(vm.rows.map((r) => [r.label, r.now, r.after])).toEqual([
      ['제1트랙', '금융·데이터분석트랙 21 / 39', '금융·데이터분석트랙 21 / 39'],
      ['제2트랙', '기업ㆍ경제분석트랙 6 / 39', '융합보안학과 15 / 39'],
      ['전공 합계', '27 / 78 · 남은 전공 51', '36 / 78 · 남은 전공 42'],
      ['남은 학점', '51학점', '42학점'],
    ]);
  });

  it('졸업 내비(정규 학기만) 예상 졸업을 두 경우 모두 보인다', () => {
    // #76(2026-12-01): 졸업 시기는 홈·로드맵과 같은 배치기(자동 배치, 기본 조건)로 센다. 지금 조합은 남은 51학점을 2027-1·2027-2·2028-1에 18·18·15학점으로 넣어 2028년 8월(홈과 같음).
    // 고치기 전에는 초안 배치(draftPlan)가 10학기까지 밀어 2029년 2월이라고 해서 홈(2028년 8월)과 달랐다
    expect(vm.nav).toEqual({ now: '2028년 8월', after: '2028년 8월' });
  });

  it('바꾼 뒤 남은 전공필수 후보를 열리는 학기로 묶는다', () => {
    expect(vm.required).toEqual([
      { unitName: '금융·데이터분석트랙', groups: [
        { label: '1학기만', courses: ['국제금융론', '파생상품론(선물과 옵션)'] },
        { label: '2학기만', courses: ['행동경제학 캡스톤디자인'] },
      ] },
      { unitName: '융합보안학과', groups: [
        { label: '1학기만', courses: expect.arrayContaining(['암호프로그래밍 기초', '융합보안 캡스톤 디자인']) },
        { label: '2학기만', courses: expect.arrayContaining(['파이썬프로그래밍', '보안프로그래밍', '위성정보 이해와 처리', '컴퓨터네트워크']) },
      ] },
    ]);
  });

  it('상담 준비 카드: 바꾸기 계획이면 일반선택 과목 전공 인정 질문, 7학기 재학생이면 마지막 7월 신청 질문', () => {
    const plain = checkChange(song, request, cur);
    const signals = collectSignals({ completedTerms: song.completedTerms, assessment: assess(song, cur), roadmap: checkRoadmap(song, roadmap, cur), change: plain, creditsOf: (c) => cur.catalog.get(c)?.credits ?? 3, plannedChange: true });
    const questions = signals.map((s) => signalQuestion(cur, s));
    // AE-1: 6학기 재학 중이라 다음 1월 신청은 마지막이 아니다(마지막은 7학기 = 4-1 끝난 7월, 전공트랙제도 6213 + 학사 담당 부서 답변)
    expect(questions).toEqual(expect.arrayContaining(['일반선택으로 들은 융합보안 과목이 전공으로 인정되나요?']));
    expect(signals.some((s) => s.kind === 'change-last-chance')).toBe(false);
    expect(signals[0].kind).toBe('change-pending');
    const seventh = withStudent(song, { completedTerms: 6 });
    const last = collectSignals({ completedTerms: 6, assessment: assess(seventh, cur), change: checkChange(seventh, request, cur), creditsOf: () => 3, plannedChange: true });
    expect(last[0]).toMatchObject({ kind: 'change-last-chance', term: 7 });
    expect(signalQuestion(cur, last[0])).toBe('마지막 7월 트랙변경 신청 날짜는 언제 나오나요?');
    expect(() => buildCard({ student: song, assessment: assess(song, cur), cur, roadmap, roadmapCheck: checkRoadmap(song, roadmap, cur), signals })).not.toThrow();
    // 계획이 없으면 마지막 기회 신호는 내지 않는다(다른 학생의 트랙 바꾸면? 결과는 그대로)
    const noPlan = collectSignals({ completedTerms: song.completedTerms, assessment: assess(song, cur), change: plain, creditsOf: () => 3 });
    expect(noPlan.some((s) => s.kind === 'change-last-chance')).toBe(false);
  });
});

describe('송바름 화면: 학사일정 알림(트랙변경 신청 2027.1.18~1.22)', () => {
  const vmAt = (today: string) => buildCalendarViewModel({ student: song, cur, cal, today, roadmap });

  it('D-30부터 곧 마감 카드 맨 앞에 보인다', () => {
    // AE-1: 6학기 뒤 1월 신청은 마지막 기회가 아니다(마지막은 4-1 끝난 7월)
    const title = '트랙변경 신청 2027.1.18~1.22';
    expect(vmAt('2026-12-19').soon.map((s) => s.title)).toContain(title);
    expect(vmAt('2026-12-19').soon[0]).toMatchObject({ title, planned: true, kind: 'track-change' });
    // D-31에는 아직 곧 마감이 아니다
    expect(vmAt('2026-12-18').soon.map((s) => s.title)).not.toContain(title);
    expect(vmAt('2026-12-18').items.map((s) => s.title)).toContain(title);
  });

  it('할 일에 자동으로 들어가고 마감일은 신청 끝날, 옆에 누구에게 물어보지?(트랙 선택·변경)와 질문이 붙는다', () => {
    expect(plannedChangeTodo(song, cur, cal, '2026-11-27')).toEqual({
      id: 'planned-change|2027-01-18|트랙변경 신청',
      title: '트랙변경 신청하기(2027.1.18~1.22)',
      reason: '융합보안학과로 바꾸려면 2027.1.22까지 신청',
      due: '2027-01-22',
      start: '2027-01-18',
      topic: 'track',
      questions: ['일반선택으로 들은 융합보안 과목이 전공으로 인정되나요?'],
    });
    expect(plannedChangeTodo({ ...song, plannedChange: undefined }, cur, cal, '2026-11-27')).toBeNull();
  });

  it('같은 학생에게 4학년 수강신청(2027.2.16)과 다전공 신청·변경(2027.2.1~2.5)도 보이고, 캘린더 파일에 기본으로 들어간다', () => {
    const vm = vmAt('2026-11-27');
    const titles = vm.items.map((i) => `${i.title} ${i.period}`);
    expect(titles).toEqual(expect.arrayContaining(['4학년 수강신청 2027.2.16', '제3트랙·다전공 신청·변경 2027.2.1~2.5']));
    const all = new Set(vm.items.map((i) => i.id));
    const file = calendarFile(vm, all, '2026-11-27');
    expect(file.text).toContain('트랙변경 신청 2027.1.18~1.22');
    expect(file.text).toContain('DTSTART;VALUE=DATE:20270118');
  });
});

describe('송바름 화면: 휴학 타임머신(지난 일반휴학 6학기)', () => {
  it('지난 휴학으로 일반휴학 6학기를 쓴 것으로 보고, 일반휴학을 더 고르면 통산 6학기를 다 썼다고 알린다', () => {
    expect(usedLeaveTerms(song, 'general')).toBe(6);
    const c = compareLeave(song, roadmap, cur, { kind: 'general', start: '2027-1', terms: 1 });
    expect(c.issues).toContainEqual({ kind: 'over-total', leave: 'general', used: 6, terms: 1, total: 6 });
    const vm = buildLeaveViewModel(c, cur, false);
    expect(JSON.stringify(vm)).toContain('일반휴학 통산 6학기를 다 썼어요');
  });
});
