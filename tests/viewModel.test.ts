// 화면에 나가는 문장 검사. 프로토타입의 배치가 바뀌어도 이 문장들은 계산 결과와 맞아야 한다.
import { describe, expect, it } from 'vitest';
import kimJson from '../src/data/scenarios/kim-sangsang.json';
import { buildStatusViewModel } from '../src/features/status/viewModel';
import { StudentSchema } from '../src/lib/curriculum/schema';
import { applyChange, assess } from '../src/lib/engine';

const kim = StudentSchema.parse(kimJson);

describe('내 현황 화면 값', () => {
  it('상태 한 문장과 적용 기준', () => {
    const vm = buildStatusViewModel(assess(kim));
    expect(vm.headline).toBe('졸업까지 45학점, 비교과 280점 남았어요');
    expect(vm.detail).toBe('그중 전공이 39학점이에요. 4학년 2학기에 졸업해요');
    expect(vm.basis).toBe('2024학번 교육과정 · 융합전공 I');
    // 평점 표시는 학교 성적 화면처럼 소수 셋째 자리에서 버린다(3.8166… → 3.81, features/gpa.ts). 판정 값(report.gpa.value)은 반올림 3.82 그대로
    expect(vm.gpa).toEqual({ text: '3.81', ok: true });
    // 김상상: 교양 31 / 31, 24학번은 세부 요건이 없어 "완료"
    expect(vm.liberalCredits).toEqual({ text: '완료', done: true, enoughButDetailLeft: false });
  });

  it('트랙 카드의 칸', () => {
    const vm = buildStatusViewModel(assess(kim));
    expect(vm.slots[0].label).toBe('제1트랙');
    expect(vm.slots[1].label).toBe('제2트랙');
    expect(vm.slots[0].cells).toEqual([
      { label: '전공기초', text: '3 / 3', done: true },
      { label: '전공필수', text: '9 / 15', done: false },
      { label: '전공선택', text: '12 / 21', done: false },
    ]);
  });

  it('할 일 상세의 문장: 전공필수는 남은 과목 가운데에서 골라 듣는다고 알린다', async () => {
    const { ko } = await import('../src/content/ko');
    const gaps = [{ slotLabel: '제1트랙', credits: 6 }, { slotLabel: '제2트랙', credits: 6 }];
    expect(ko.todoScreen.gaps(gaps)).toBe('제1트랙 6학점, 제2트랙 6학점 남음 · 아래에서 골라요');
    expect(ko.todoScreen.todoReason(gaps, ['조세경제학', '노동경제학', '법경제학', '보험시장론'])).toBe('제1트랙 6학점, 제2트랙 6학점 남음 · 조세경제학, 노동경제학, 법경제학 등이 열려요');
    expect(ko.basis(2024, 2026, 11, 26)).toBe('2024학번 졸업요건 · 과목표는 학교 홈페이지 현재 교육과정(적용 학번 확인 필요) · 규칙 갱신 2026. 11. 26. · 가상 학생');
  });

  it('졸업이 늦어지는 경우의 문장', () => {
    const vm = buildStatusViewModel(assess(applyChange(kim, { additions: [{ type: 'minor', unit: 'track-bigdata' }] })));
    expect(vm.detail).toContain('5학년 1학기에 졸업해요. 한 학기 늦어져요');
  });
});

describe('트랙 변경 확인 화면 값', () => {
  it('조건, 학점 처리, 졸업 시기를 문장으로 만든다', async () => {
    const { buildChangeViewModel } = await import('../src/features/change/viewModel');
    const { checkChange } = await import('../src/lib/change');
    const { loadCurriculum } = await import('../src/lib/curriculum/load');
    const cur = loadCurriculum();
    const vm = buildChangeViewModel(checkChange(kim, { type: 'slot', role: 'secondary', unit: 'track-bigdata' }, cur), cur);
    expect(vm.title).toBe('경제금융투자트랙 → 빅데이터트랙');
    expect(vm.route).toBe('트랙 변경');
    expect(vm.verdict).toEqual({ tone: 'warn', text: '신청 전에 확인할 것이 있어요' });
    expect(vm.conditions[0].text).toBe('3~7번째 학기에 신청(지금 6번째)');
    expect(vm.credits!.lines).toEqual([
      '새 전공에서 그대로 인정되는 과목은 없어요',
      '15학점은 전공에서 빠지고 일반선택 학점으로 남아요',
      // 전공기초 3 + 전공필수 15 = 18학점. 후보는 전공기초 1과목 + 전공필수 7과목
      '전공기초·전공필수 18학점을 8과목 가운데에서 골라 들어요',
    ]);
    expect(vm.credits!.convertedCourses).toEqual(['경제 금융투자 이해(거시경제기초)', '거시경제학', '금융통계학', '화폐금융론', '국제금융론']);
    expect(vm.numbers).toEqual({ remainingBefore: 45, remainingAfter: 54, graduationBefore: '4학년 2학기', graduationAfter: '4학년 2학기', ifDenied: null });
  });

  it('맨 위 결론: 졸업 연월과 남은 학점을 지금 → 바꾸면으로, 늦어지면 몇 학기인지', async () => {
    const { buildChangeImpact } = await import('../src/features/change/viewModel');
    const { checkChange } = await import('../src/lib/change');
    const { loadCurriculum } = await import('../src/lib/curriculum/load');
    const cur = loadCurriculum();
    // 위와 같은 값: 남은 45 → 54학점, 4학년 2학기(2028년 2월) 그대로
    expect(buildChangeImpact(checkChange(kim, { type: 'slot', role: 'secondary', unit: 'track-bigdata' }, cur), kim)).toEqual([
      { id: 'graduation', label: '졸업 시기', before: '2028년 2월', after: '2028년 2월', delta: '그대로예요', tone: 'same' },
      { id: 'remaining', label: '남은 학점', before: '45학점', after: '54학점', delta: '9학점 더 들어요', tone: 'warn' },
    ]);
    // 부전공을 더하면 60학점, 한 학기 늦어짐(위 "졸업이 늦어지는 경우의 문장"과 같은 상황)
    const minor = buildChangeImpact(checkChange(kim, { type: 'add', addition: 'minor', unit: 'track-bigdata' }, cur), kim)!;
    expect(minor[0]).toMatchObject({ after: '2028년 8월', delta: '한 학기 늦어져요', tone: 'warn' });
    expect(minor[1]).toMatchObject({ after: '60학점', delta: '15학점 더 들어요' });
  });
});

describe('로드맵 화면 값', () => {
  it('고칠 곳을 과목 이름이 든 문장으로 알려 준다(선수과목 문장을 보려고 예시 교육과정으로 확인)', async () => {
    const { buildRoadmapViewModel } = await import('../src/features/roadmap/viewModel');
    const { checkRoadmap, RoadmapSchema } = await import('../src/lib/roadmap');
    const { cur, kim } = await import('./sample');
    const roadmap = RoadmapSchema.parse({
      id: 'r', title: '테스트', program: kim.program, slots: kim.slots,
      terms: [{ term: 6, items: [{ kind: 'course', code: 'EC490', area: 'primary' }, { kind: 'course', code: 'EF320', area: 'secondary' }] }],
    });
    const vm = buildRoadmapViewModel(checkRoadmap(kim, roadmap, cur), roadmap, cur);
    expect(vm.terms[0].problems).toEqual(['캡스톤디자인(경제) 전에 계량경제학을 먼저 들어야 해요', '기업재무는 2학기에는 열리지 않아요']);
    expect(vm.lead.tag).toBe('고칠 곳이 2군데 있어요');
    expect(vm.lead.text).toMatch(/^계획을 다 마쳐도 \d+학점, 비교과 280점이 모자라요$/);
  });
});

describe('조사 고르기', () => {
  it('받침과 괄호를 보고 고른다', async () => {
    const { eun, ro, eul } = await import('../src/content/korean');
    expect([eun('기업재무'), eun('계량경제학'), eun('캡스톤디자인(경제)'), ro('빅데이터트랙'), ro('서울'), eul('EC305')]).toEqual([
      '기업재무는', '계량경제학은', '캡스톤디자인(경제)은', '빅데이터트랙으로', '서울로', 'EC305를',
    ]);
  });
});
