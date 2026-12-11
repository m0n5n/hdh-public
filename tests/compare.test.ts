// "만약에" 비교함(M-3, lib/compare): 판 = 지금 로드맵 + 바꾼 것 목록.
// 송바름 기본 세 판의 기대값은 J 단계 자료(docs/scenarios.md "트랙 바꿀 때와 안 바꿀 때", tests/song-bareum.test.ts·song-screens.test.ts)의 숫자다.
// "융합보안 + 계절학기 1과목"은 자료에 기대값이 없어 학점 출처(K-1) 화면과 같은 계산(직접 입력 과목을 넣은 로드맵의 checkRoadmap)과 일치하는지로 본다.
// 나머지 바꾸기(휴학·교환학생·현장실습·K-MOOC·학점교류·과목 옮기기)도 각 기존 화면 함수의 결과와 같은지 본다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildOutlookViewModel } from '../src/features/change/viewModel';
import { buildCompareViewModel, defaultVariantList, tweakText } from '../src/features/compare/viewModel';
import { checkChange, graduationOutlook, plannedRequest } from '../src/lib/change';
import {
  adoptVariant,
  applyVariant,
  compareVariants,
  defaultVariants,
  evaluateVariant,
  MAX_SIDE_BY_SIDE,
  PlanVariantSchema,
  restoreVariant,
  seasonalFillTweaks,
  TweakSchema,
  type PlanVariant,
} from '../src/lib/compare';
import {
  checkRoadmap,
  compareLeave,
  criticalPath,
  diplomaPreview,
  draftPlan,
  inProgressOf,
  newKmoocItem,
  withExchangeTerm,
  withInProgress,
  withPracticumTerm,
  type InProgressCourse,
  type Roadmap,
} from '../src/lib/roadmap';
import { cur, kim, roadmapFor, song } from './fixtures';

// 체험 모드 대표 로드맵과 같은 방법(tests/song-screens.test.ts): 2026-2는 수강 중 7과목, 그 뒤는 초안
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const songRoadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);
const kimRoadmap: Roadmap = roadmapFor(kim, draftPlan(kim, cur).terms);
const degree = (g: { degree: { year: number; month: number } }) => ko.nav.degree(g.degree.year, g.degree.month);

describe('판 데이터 모양', () => {
  it('바꾼 것은 여덟 가지이고, 판은 이름·바꾼 것 목록·(되돌리기용) 바탕 로드맵으로 저장한다', () => {
    const v = PlanVariantSchema.parse({ id: 'v1', name: '융합보안으로 + 계절 1과목', tweaks: [{ kind: 'change', request: { type: 'slot', role: 'secondary', unit: 'dept-convergence-security' } }, { kind: 'seasonal', term: 7, credits: 3, area: 'free' }] });
    expect(v.tweaks.map((t) => t.kind)).toEqual(['change', 'seasonal']);
    expect(PlanVariantSchema.parse({ id: 'b', name: '바꾸기 전', tweaks: [], base: kimRoadmap }).base?.id).toBe('r-test');
    expect(TweakSchema.safeParse({ kind: 'seasonal', term: 7, credits: 9, area: 'free' }).success).toBe(false);
    expect(TweakSchema.safeParse({ kind: 'leave', leave: 'general', start: '2027-3', terms: 1 }).success).toBe(false);
    expect(TweakSchema.parse({ kind: 'practicum' })).toEqual({ kind: 'practicum', id: 'domestic-4m' });
  });

  it('바꾸려는 계획이 있는 학생(송바름)은 기본 판 셋, 없는 학생(김상상)은 지금 하나', () => {
    expect(defaultVariants(song, true).map((v) => [v.id, v.tweaks.map((t) => t.kind)])).toEqual([
      ['now', []],
      ['planned', ['change']],
      ['planned-seasonal', ['change', 'seasonal']],
    ]);
    // 2026-2 수강 중이라 계절학기는 그다음 정규 학기(7학기 = 2027-1) 뒤 여름
    expect(defaultVariants(song, true)[2].tweaks[1]).toEqual({ kind: 'seasonal', term: 7, credits: 3, area: 'free' });
    expect(defaultVariants(kim, false).map((v) => v.id)).toEqual(['now']);
    expect(defaultVariantList(song, cur, true).map((v) => v.name)).toEqual(['지금', '제2트랙 융합보안학과', '융합보안학과 + 계절학기 1과목']);
  });
});

describe('송바름 기본 세 판: J 단계 비교 기대값과 같은 숫자', () => {
  const variants = defaultVariantList(song, cur, inProgressOf(song, songRoadmap).length > 0);
  const [now, security, seasonal] = compareVariants(song, songRoadmap, variants, cur);

  it('지금: 남은 학점 51, 정규·계절학기를 다 써도 48이라 21학점 학기가 필요(extended), 졸업 내비(초안) 2029년 2월', () => {
    expect(now.metrics.outlook).toMatchObject({ remainingCredits: 51, majorRemaining: 51, verdict: 'extended', regularTerms: [7, 8] });
    expect(degree(now.metrics.graduation)).toBe('2029년 2월');
    expect(now.metrics.units.map((u) => u.unitName)).toEqual(['금융·데이터분석트랙', '기업ㆍ경제분석트랙']);
  });

  it('제2트랙 융합보안: 남은 학점 42, 남은 전공 42, 계절학기 6학점이면 2028년 2월 가능(seasonal), 졸업 내비(초안) 2028년 8월', () => {
    expect(security.metrics.outlook).toMatchObject({ remainingCredits: 42, majorRemaining: 42, verdict: 'seasonal', seasonalCredits: 6 });
    // 손으로 센 값: 지난 일반선택 36학점 가운데 융합보안 과목 3개(9학점)가 전공으로 빠지고(27), 경제원론I과 수강 중 조세경제학(6학점)이 일반선택이 된다(33)
    expect(security.metrics.outlook?.assessment.report.free).toEqual({ earned: 33, required: 21 });
    expect(degree(security.metrics.graduation)).toBe('2028년 8월');
    expect(security.metrics.units.map((u) => u.unitName)).toEqual(['금융·데이터분석트랙', '융합보안학과']);
    expect(security.roadmap.slots.secondary).toBe('dept-convergence-security');
  });

  it('두 판의 숫자는 트랙 바꾸면? 화면(buildOutlookViewModel)의 숫자와 같다', () => {
    const request = plannedRequest(song)!;
    const inProgress = inProgressOf(song, songRoadmap);
    const vm = buildOutlookViewModel({
      student: song,
      cur,
      now: graduationOutlook(song, cur, { inProgress }),
      after: graduationOutlook(song, cur, { inProgress, request }),
      check: checkChange(song, request, cur, { inProgress }),
      inProgress: inProgress.length,
    });
    // #76(2026-12-01): 트랙 바꾸면?의 "지금"은 홈과 같은 배치기(자동 배치)로 세어 2028년 8월이다. 이 테스트의 "지금 그대로" 판은 초안(draftPlan)으로 만든 로드맵이라 2029년 2월로 남는다
    // (앱의 비교함은 기준 계획 로드맵에서 시작하므로 홈과 같다). 바꾼 판은 두 배치기가 같은 값을 낸다
    expect(degree(now.metrics.graduation)).toBe('2029년 2월');
    expect(vm.nav).toEqual({ now: '2028년 8월', after: degree(security.metrics.graduation) });
    expect(vm.rows.find((r) => r.label === ko.change.outlook.remaining)).toMatchObject({ now: '51학점', after: '42학점' });
  });

  it('융합보안 + 계절학기 1과목: 융합보안 판 로드맵에 7학기 뒤 여름 계절학기 3학점(일반선택)만 더한 것과 같다(학점 출처 화면과 같은 계산)', () => {
    const added = seasonal.roadmap.terms.flatMap((t) => t.items.filter((i) => i.kind === 'custom').map((i) => ({ term: t.term, ...i })));
    expect(added).toEqual([expect.objectContaining({ term: 7, source: 'regular', season: 'summer', credits: 3, recognition: 'free' })]);
    const withoutItem: Roadmap = { ...seasonal.roadmap, terms: seasonal.roadmap.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'custom') })) };
    expect(withoutItem.terms).toEqual(security.roadmap.terms);
    const direct = checkRoadmap(seasonal.student, seasonal.roadmap, cur);
    expect(seasonal.check.terms.find((t) => t.term === 7)).toMatchObject({ seasonalCredits: 3, seasonalCap: 6 });
    expect(direct.projected?.report.free).toEqual(seasonal.check.projected?.report.free);
    // 일반선택은 이미 넘게 들어 계절 3학점은 일반선택에 더 쌓이기만 하고, 남은 학점(전공)은 그대로다
    expect(seasonal.metrics.free.earned - security.metrics.free.earned).toBe(3);
    expect(seasonal.metrics.outlook?.remainingCredits).toBe(42);
    expect(seasonal.metrics.graduation.term).toBe(criticalPath(seasonal.student, seasonal.roadmap, cur, { check: direct }).graduation.term);
  });

  it('3판 비교 화면: 졸업 칸은 지금과 다른 두 판을 강조하고, 결론은 가장 빠른 판', () => {
    const vm = buildCompareViewModel([now, security, seasonal], song, cur);
    expect(vm.columns.map((c) => c.name)).toEqual(['지금', '제2트랙 융합보안학과', '융합보안학과 + 계절학기 1과목']);
    const grad = vm.rows.find((r) => r.key === 'graduation')!;
    expect(grad.cells.map((c) => [c.text, c.strong])).toEqual([
      ['2029년 2월', false],
      ['2028년 8월', true],
      ['2028년 8월', true],
    ]);
    expect(vm.rows.find((r) => r.key === 'remaining')!.cells.map((c) => [c.text, c.strong])).toEqual([
      ['51학점', false],
      ['42학점', true],
      ['42학점', true],
    ]);
    expect(vm.rows.find((r) => r.key === 'unit-secondary')!.cells.map((c) => c.strong)).toEqual([false, true, true]);
    expect(vm.summary).toBe('제2트랙 융합보안학과 판이 2028년 8월 졸업으로 가장 빨라요(지금 2029년 2월)');
    expect(vm.columns[2].tweaks).toEqual(['제2트랙을 융합보안학과로', '2027-1학기 뒤 계절학기 3학점(일반선택)']);
    expect(vm.columns[0].loads.map((l) => l.term)).toEqual(['2026-2학기', '2027-1학기', '2027-2학기', '2028-1학기']);
    expect(vm.columns[1].brief).toEqual({ name: '제2트랙 융합보안학과', graduation: '2028년 8월', remaining: '42학점', outcome: '졸업요건을 채워요' });
  });

  it('나란히 보는 판은 최대 3개', () => {
    const four: PlanVariant[] = [...variants, { id: 'x', name: 'x', tweaks: [{ kind: 'kmooc', term: 7, credits: 1 }] }];
    expect(compareVariants(song, songRoadmap, four, cur)).toHaveLength(MAX_SIDE_BY_SIDE);
  });
});

describe('판 계산 = 각 기존 화면의 계산', () => {
  it('휴학: 휴학 타임머신(compareLeave)의 휴학 판과 같은 로드맵·졸업 학기', () => {
    const v: PlanVariant = { id: 'l', name: '휴학', tweaks: [{ kind: 'leave', leave: 'general', start: '2027-1', terms: 1 }] };
    const r = evaluateVariant(kim, kimRoadmap, v, cur);
    const c = compareLeave(kim, kimRoadmap, cur, { kind: 'general', start: '2027-1', terms: 1 });
    expect(r.roadmap).toEqual(c.after.roadmap);
    expect(r.metrics.graduation).toEqual(c.after.graduation);
    expect(r.outcomes).toEqual([{ kind: 'leave', applied: true, term: c.afterTerm }]);
  });

  it('교환학생·현장실습: 졸업장 미리보기 "이렇게 바꾸면?"(withExchangeTerm·withPracticumTerm)과 같은 로드맵·졸업장 표기', () => {
    const ex = evaluateVariant(kim, kimRoadmap, { id: 'e', name: 'e', tweaks: [{ kind: 'study-abroad' }] }, cur);
    const exScreen = withExchangeTerm(kim, kimRoadmap, cur)!;
    expect(ex.roadmap).toEqual(exScreen.roadmap);
    expect(ex.metrics.diploma.global).toBe(diplomaPreview(kim, exScreen.roadmap, cur).global.earned);
    const pr = evaluateVariant(kim, kimRoadmap, { id: 'p', name: 'p', tweaks: [{ kind: 'practicum', id: 'domestic-4m' }] }, cur);
    const prScreen = withPracticumTerm(kim, kimRoadmap, cur, 'domestic-4m')!;
    expect(pr.roadmap).toEqual(prScreen.roadmap);
    expect(pr.metrics.diploma.industry).toBe(diplomaPreview(kim, prScreen.roadmap, cur).industry.earned);
    expect(pr.outcomes[0]).toEqual({ kind: 'practicum', applied: true, term: prScreen.term });
  });

  it('K-MOOC: 학점 출처 화면(newKmoocItem)으로 넣은 로드맵과 같은 점검(한도 밖 학점)', () => {
    const r = evaluateVariant(kim, kimRoadmap, { id: 'k', name: 'k', tweaks: [{ kind: 'kmooc', term: 7, credits: 3 }] }, cur);
    const item = newKmoocItem(kimRoadmap, 7, { name: 'K-MOOC 강좌', credits: 3 });
    const screen: Roadmap = { ...kimRoadmap, terms: kimRoadmap.terms.map((t) => (t.term === 7 ? { ...t, items: [...t.items, item] } : t)) };
    expect(r.roadmap).toEqual(screen);
    expect(r.check.terms.find((t) => t.term === 7)?.outsideCapCredits).toBe(3);
    expect(r.metrics.loads.find((l) => l.term === 7)?.outside).toBe(3);
  });

  it('학점교류 계절·과목 옮기기·지난 학기', () => {
    const ex = evaluateVariant(kim, kimRoadmap, { id: 'x', name: 'x', tweaks: [{ kind: 'exchange', term: 7, credits: 3, season: true }] }, cur);
    expect(ex.check.terms.find((t) => t.term === 7)).toMatchObject({ seasonalCredits: 3 });
    const code = kimRoadmap.terms.find((t) => t.term === 7)!.items.find((i) => i.kind === 'course')!;
    if (code.kind !== 'course') throw new Error('과목 없음');
    const moved = applyVariant(kim, kimRoadmap, { id: 'm', name: 'm', tweaks: [{ kind: 'move-course', code: code.code, to: 8 }] }, cur).roadmap;
    expect(moved.terms.find((t) => t.term === 7)!.items.some((i) => i.kind === 'course' && i.code === code.code)).toBe(false);
    expect(moved.terms.find((t) => t.term === 8)!.items.some((i) => i.kind === 'course' && i.code === code.code)).toBe(true);
    const past = applyVariant(kim, kimRoadmap, { id: 'p', name: 'p', tweaks: [{ kind: 'seasonal', term: 1, credits: 3, area: 'free' }] }, cur);
    expect(past.outcomes).toEqual([{ kind: 'seasonal', applied: false, reason: 'past-term' }]);
    expect(past.roadmap).toBe(kimRoadmap);
    expect(tweakText({ kind: 'move-course', code: code.code, to: 8 }, kim, kimRoadmap, cur)).toContain('옮기기');
  });

  it('학점 채우는 방법 → 비교함: 정규 학기만으로 모자란 학점을 남은 정규 학기 뒤 계절학기에 6학점씩', () => {
    expect(seasonalFillTweaks({ regularTerms: [7, 8], seasonalMax: 6 }, 9)).toEqual([
      { kind: 'seasonal', term: 7, credits: 6, area: 'free' },
      { kind: 'seasonal', term: 8, credits: 3, area: 'free' },
    ]);
    expect(seasonalFillTweaks({ regularTerms: [7], seasonalMax: 6 }, 13)).toEqual([{ kind: 'seasonal', term: 7, credits: 6, area: 'free' }]);
    expect(seasonalFillTweaks({ regularTerms: [7, 8], seasonalMax: 6 }, 0)).toEqual([]);
  });
});

describe('이 판을 내 로드맵으로 · 되돌리기', () => {
  const variants = defaultVariantList(song, cur, true);
  it('판의 로드맵을 지금 로드맵 자리(같은 id·이름·대표)에 놓고, 예전 로드맵은 판으로 남긴다', () => {
    const current = { ...songRoadmap, representative: true };
    const { roadmap, backup } = adoptVariant(song, current, variants[1], cur, { id: 'backup', name: '바꾸기 전 로드맵' });
    expect([roadmap.id, roadmap.title, roadmap.representative, roadmap.slots.secondary]).toEqual([current.id, current.title, true, 'dept-convergence-security']);
    expect(backup).toEqual({ id: 'backup', name: '바꾸기 전 로드맵', tweaks: [], base: current });
    // 되돌리면 예전 로드맵 그대로
    expect(restoreVariant(roadmap, backup)).toEqual(current);
    // 남겨 둔 판을 비교함에서 세면 예전 지금 판과 같은 숫자
    const back = evaluateVariant(song, roadmap, backup, cur);
    expect(back.metrics.outlook?.remainingCredits).toBe(51);
    expect(degree(back.metrics.graduation)).toBe('2029년 2월');
    // 바꾼 로드맵이 새 "지금"이 되면 지금 판이 융합보안 숫자
    const nowAfter = evaluateVariant(song, roadmap, variants[0], cur);
    expect(nowAfter.metrics.outlook?.remainingCredits).toBe(42);
    expect(restoreVariant(roadmap, { id: 'x', name: 'x', tweaks: [] })).toBeNull();
  });
});
