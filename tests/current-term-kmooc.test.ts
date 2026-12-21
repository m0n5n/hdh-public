// Y-1(2026-12-01): 졸업요건의 기본 기준 "이번 학기 포함"과 K-MOOC 빠른 입력.
// 기준 학기 계산은 K-5(lib/roadmap/basis.ts)와 로드맵 점검 그대로, K-MOOC 규칙은 K-1(lib/roadmap/credit-sources·engine/credit-sources) 그대로다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { kmoocCreditsOfHours, kmoocItems, quickKmoocItem, quickKmoocResult, withoutCustom } from '../src/features/creditSources/quickKmooc';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { courseName } from '../src/features/names';
import { basisAssessment, defaultBasisMode, requiredChips } from '../src/features/status/basis';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { planSummaryBase, planSummaryOf } from '../src/features/summary/compute';
import { referenceRoadmap } from '../src/lib/change';
import { kmoocLimits } from '../src/lib/engine/credit-sources';
import { demoStudents } from '../src/lib/school';
import { criticalPath } from '../src/lib/roadmap';
import { cur } from './fixtures';

const STUDENTS = demoStudents();
const labels = ko.autoPlan.customName;
const song = STUDENTS.song;
const songRoadmap = buildInitialRoadmap('song', song);
const names = (codes: string[]) => codes.map((c) => courseName(cur, c));

/** 여름방학 날짜: 체험 학생의 다음 학기(2026-2)가 아직 이번 학기가 아니다 */
const SUMMER = '2026-07-15';

describe('#song 졸업요건: 직전 학기까지 → 이번 학기 포함', () => {
  const now = basisAssessment(song, songRoadmap, cur, 'now');
  const current = basisAssessment(song, songRoadmap, cur, 'current');

  it('기본 기준은 "이번 학기 포함"(수강 중 과목이 있는 학생), 수강 중 과목이 없고 방학이면 "직전 학기까지"', () => {
    expect(basisAssessment(song, songRoadmap, cur).mode).toBe('current');
    expect(current.modes).toEqual(['now', 'current', 'plan']);
    expect(defaultBasisMode(['now', 'plan'])).toBe('now');
    const kim = STUDENTS.kim;
    // 여름방학(이번 학기 = 2026-1, 김상상의 다음 학기 2026-2는 아직 시작 전)이면 수강 중 표시가 없다(AK-2: 날짜는 인자로 고정)
    expect(basisAssessment(kim, buildInitialRoadmap('kim', kim, undefined, SUMMER), cur).mode).toBe('now');
    // 수업 기간이면(오늘이 그 학기) 수강 중 표시가 없어도 이번 학기 포함이 기본이고, 숫자는 직전 학기와 같다
    const inSession = { year: 2026, semester: 2 as const };
    const kimNow = basisAssessment(kim, buildInitialRoadmap('kim', kim, undefined, SUMMER), cur, null, inSession);
    expect([kimNow.mode, kimNow.assessment.report.total.earned]).toEqual(['current', 85]);
  });

  it('직전 학기까지: 총 80 / 130, 남은 66학점(모두 전공: 78 − 12)', () => {
    const r = now.assessment.report;
    expect([r.total.earned, r.total.required, r.remaining.credits, r.remaining.majorCredits]).toEqual([80, 130, 66, 66]);
    expect(r.slots.map((s) => [s.earned, s.required])).toEqual([[9, 39], [3, 39]]);
    expect(now.enrolledCodes).toEqual([]);
  });

  it('이번 학기 포함: 수강 중 7과목 21학점을 이수한 것으로 세어 총 101 / 130, 남은 51학점(모두 전공)', () => {
    // 손으로 센 값(가상 학생 송바름의 2026-2 수강 중, src/lib/school/demo.ts): 제1트랙 4과목 12학점(보험시장론·노동경제학·SAS데이터분석·화폐금융론),
    // 제2트랙 1과목 3학점(조세경제학), 일반선택 2과목 6학점(컴퓨터 프로그래밍 기초·확률 및 통계). K-MOOC 데이터 시각화 기초는 학점 심의 전(0학점)
    const r = current.assessment.report;
    expect([r.total.earned, r.total.required]).toEqual([80 + 21, 130]);
    expect(r.slots.map((s) => [s.earned, s.required])).toEqual([[9 + 12, 39], [3 + 3, 39]]);
    expect(r.free.earned).toBe(36 + 6);
    // 남은 학점은 전공 15학점만큼만 준다(일반선택은 이미 21학점을 넘겼다): 66 − 15 = 51
    expect([r.remaining.credits, r.remaining.majorCredits]).toEqual([51, 51]);
    expect(current.enrolledCodes).toHaveLength(7);
    // 막대의 수강 중 부분 = 이번 학기 포함 − 직전 학기까지
    expect(r.total.earned - current.graded.report.total.earned).toBe(21);
  });

  it('남은 필수 칩: 이번 학기에 듣는 보험시장론·노동경제학은 남은 필수에서 빠지고 "수강 중" 칩으로', () => {
    const before = now.assessment.report.slots[0].missingRequired;
    const after = current.assessment.report.slots[0].missingRequired;
    expect(names(before)).toEqual(['국제금융론', '노동경제학', '보험시장론', '파생상품론(선물과 옵션)', '행동경제학 캡스톤디자인']);
    expect(names(after)).toEqual(['국제금융론', '파생상품론(선물과 옵션)', '행동경제학 캡스톤디자인']);
    const chips = requiredChips(before, after, current.enrolledCodes);
    expect(names(chips.enrolled)).toEqual(['노동경제학', '보험시장론']);
    expect(chips.missing).toEqual(after);
    // 직전 학기까지 기준에서는 수강 중 칩이 없다
    expect(requiredChips(before, before, now.enrolledCodes).enrolled).toEqual([]);
  });

  it('로드맵대로: 계획을 다 이수하면 남은 학점 0', () => {
    const plan = basisAssessment(song, songRoadmap, cur, 'plan');
    expect([plan.mode, plan.assessment.report.remaining.credits]).toEqual(['plan', 0]);
  });

  it('홈 3문장·이수 현황판·졸업요건이 같은 기본값을 쓴다(화면마다 숫자가 같다)', () => {
    const ref = referenceRoadmap(song, songRoadmap, cur, labels);
    const input = { student: song, representative: ref.roadmap, reference: ref, isDept: false, cur };
    const home = planSummaryOf(input, planSummaryBase(input));
    const req = basisAssessment(song, ref.roadmap, cur).assessment.report;
    const board = buildCreditsBoard(song, ref.roadmap, cur, basisAssessment(song, ref.roadmap, cur).mode);
    expect(home.totalLine).toContain(`총학점 ${req.total.earned} / ${req.total.required}`);
    expect(home.totalLine).toContain(`${req.remaining.credits}학점`);
    expect([board.mode, board.total.earned]).toEqual(['current', req.total.earned]);
    // 졸업 시기는 기준과 상관없이 기준 계획 하나(X-1)
    expect(home.when.degree).toBe('2028년 8월');
    expect(criticalPath(song, ref.roadmap, cur).graduation.degree).toEqual({ year: 2028, month: 8 });
  });
});

describe('K-MOOC 빠른 입력(K-1 규칙 그대로)', () => {
  it('이수 시간 → 학점: 15시간 1학점 · 30시간 2학점 · 45시간 3학점, 모자라면 0', () => {
    expect([14, 15, 29, 30, 45, 100].map(kmoocCreditsOfHours)).toEqual([0, 1, 1, 2, 3, 3]);
  });

  it('넣는 항목은 직접 입력 과목: 자율교양·P/F·전공 불가, 이번 학기면 수강 중', () => {
    const item = quickKmoocItem(songRoadmap, song, { name: ' AI 입문 ', hours: 15, term: 6 });
    expect(item).toMatchObject({ kind: 'custom', name: 'AI 입문', credits: 1, source: 'kmooc', recognition: 'liberal', majorApproved: false, grade: 'P', status: 'enrolled' });
    expect(quickKmoocItem(songRoadmap, song, { name: 'x', credits: 2, term: 7 }).status).toBe('planned');
    expect(quickKmoocItem(songRoadmap, song, { name: '', hours: 15, term: 6 }).name).toBe(ko.quickKmooc.defaultName);
  });

  it('#song: 1학점을 넣어도 남은 51학점은 그대로(교양·일반선택은 이미 채워 남은 것이 전공뿐), 졸업은 2028년 8월 그대로', () => {
    const x = quickKmoocResult(song, songRoadmap, cur, { name: 'AI 입문', hours: 15, term: 6, step: 'certified' }, { labels });
    expect([x.credits, x.remaining, x.graduation.before, x.graduation.after, x.graduation.degree]).toEqual([1, { before: 51, after: 51 }, 9, 9, '2028년 8월']);
    expect(x.line).toBe('K-MOOC 1학점을 넣어도 남은 학점은 51 그대로예요(자율교양으로만 인정돼 전공·필수는 줄지 않아요). 졸업은 2028년 8월 그대로예요');
    expect(x.problems).toEqual([]);
    expect(x.note).toContain('학교 확인 필요');
  });

  it('#lee(교양이 남은 1학년): 1학점을 넣으면 남은 학점 113 → 112, 졸업은 2030년 2월 그대로', () => {
    const lee = STUDENTS.lee;
    const roadmap = buildInitialRoadmap('lee', lee, undefined, SUMMER);
    // 손으로 센 값: 이수 17 / 130, 교양 11 / 31이라 자율교양 1학점이 그대로 남은 학점을 줄인다
    expect(basisAssessment(lee, roadmap, cur).assessment.report.remaining.credits).toBe(113);
    const one = quickKmoocResult(lee, roadmap, cur, { name: 'K-MOOC 강좌', hours: 15, term: 2, step: 'certified' }, { labels });
    expect(one.remaining).toEqual({ before: 113, after: 112 });
    expect(one.line).toBe('K-MOOC 1학점을 넣으면 남은 학점 113 → 112, 졸업은 2030년 2월 그대로예요');
    const three = quickKmoocResult(lee, roadmap, cur, { name: 'K-MOOC 강좌', hours: 45, term: 2, step: 'certified' }, { labels });
    expect(three.remaining).toEqual({ before: 113, after: 110 });
    // 넣은 뒤 다시 세어도 같다(저장한 로드맵 = 미리 본 로드맵)
    expect(basisAssessment(lee, three.roadmap, cur).assessment.report.remaining.credits).toBe(110);
  });

  it('이수 시간이 모자라면 0학점(심의 전): 남은 학점은 그대로이고 "학교 확인 필요"', () => {
    const x = quickKmoocResult(song, songRoadmap, cur, { name: '짧은 강좌', hours: 10, term: 6, step: 'certified' }, { labels });
    expect([x.credits, x.remaining.before, x.remaining.after]).toEqual([0, 51, 51]);
    expect(x.line).toBe('인정 학점이 정해지기 전이라 남은 학점은 그대로예요. 졸업은 2028년 8월 그대로예요');
  });

  it('한도 초과 경고: 학기 3학점·재학 중 3학점(K-1 한도)을 넘으면 그 자리에서 알린다', () => {
    const limits = kmoocLimits();
    expect([limits.perTerm, limits.total]).toEqual([3, 3]);
    // 송바름의 데이터 시각화 기초(수강 중, 시간 모름)가 1학점으로 어림되므로(AF-5) 2학점을 더하면 학기 3학점에 꼭 맞는다
    const first = quickKmoocResult(song, songRoadmap, cur, { name: '첫 강좌', credits: 2, term: 6 }, { labels });
    expect(first.problems).toEqual([]);
    const second = quickKmoocResult(song, first.roadmap, cur, { name: '둘째 강좌', credits: 1, term: 6 }, { labels });
    expect(second.problems).toEqual(['K-MOOC 학기당 한도 3학점 넘음(4학점) · 넘는 학점은 세지 않았어요', 'K-MOOC 재학 중 한도 3학점 넘음(4학점) · 넘는 학점은 세지 않았어요']);
    // 다른 학기에 나눠 넣어도 재학 중 한도는 넘는다
    const later = quickKmoocResult(song, first.roadmap, cur, { name: '둘째 강좌', credits: 1, term: 7 }, { labels });
    expect(later.problems.some((p) => p.includes('재학 중 한도'))).toBe(true);
  });

  it('넣은 강좌는 목록에 보이고 지울 수 있다', () => {
    const x = quickKmoocResult(song, songRoadmap, cur, { name: 'AI 입문', hours: 15, term: 6, step: 'certified' }, { labels });
    const listed = kmoocItems(x.roadmap);
    expect(listed.map((i) => i.text)).toContain('AI 입문 · 예상 1학점');
    // 송바름이 이미 듣고 있는 데이터 시각화 기초(K-MOOC, 시간 모름 → 예상 1학점, AF-5)도 목록에 있다
    expect(listed.map((i) => i.text)).toContain('데이터 시각화 기초(K-MOOC) · 예상 1학점');
    const removed = withoutCustom(x.roadmap, x.item.id);
    expect(kmoocItems(removed).map((i) => i.id)).not.toContain(x.item.id);
    expect(kmoocItems(removed)).toHaveLength(listed.length - 1);
  });
});
