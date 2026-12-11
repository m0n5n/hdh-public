// 진로 로드맵 졸업 점검판(M-0): 점검판 숫자가 이수 현황판의 "로드맵대로 하면"·졸업 내비와 같은 엔진 결과인지,
// 트랙 기준 바꿔 보기(지금 트랙 / 바꿀 트랙)에서 과목이 실제로 세어지는 자리, 남은 전공필수 목록과 "넣기" 배치를 확인한다.
// 기대값: 송바름(#song)은 제2트랙 기업ㆍ경제분석트랙 → 융합보안학과로 바꿀 계획(plannedChange, 2027-1)이다. 경제원론I(CTS0013)은 제2트랙 전공기초로 들었다(학교판정_기대값.md).
import { describe, expect, it } from 'vitest';
import { basisRoadmap, buildCheckPanel, defaultBasis, itemPlaces, plannedLastTerm, verdictReasons } from '../src/features/roadmap/checkPanel';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { basisTarget, checkRoadmap, criticalPath, draftPlan, earliestTermFor, rebaseRoadmap, withCourse, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, park, roadmapFor, song } from './fixtures';

const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
/** 체험 모드와 같은 로드맵(2026-2 수강 중 7과목 + 초안)에 4학년 2학기 융합보안 과목 둘(파이썬프로그래밍, 보안프로그래밍)을 일반선택으로 넣었다 */
const base: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);
const songRoadmap: Roadmap = {
  ...base,
  terms: base.terms.map((t) => (t.term === 8 ? { ...t, items: [...t.items, ...['Y040033', 'Y040012'].map((code) => ({ kind: 'course' as const, code, area: 'free' as const, status: 'planned' as const }))] } : t)),
};
const kimRoadmap = roadmapFor(kim, draftPlan(kim, cur).terms);
const indexOf = (r: Roadmap, term: number, code: string) => r.terms.find((t) => t.term === term)!.items.findIndex((i) => i.kind === 'course' && i.code === code);

describe('점검판 숫자 = 같은 엔진(이수 현황판 로드맵대로, 로드맵 점검, 졸업 내비)', () => {
  it('김상상: 단위별 막대 글자·소계, 총학점·비교과·평점이 이수 현황판 로드맵대로 보기와 같다', () => {
    const v = buildCheckPanel({ student: kim, roadmap: kimRoadmap, cur });
    const board = buildCreditsBoard(kim, kimRoadmap, cur, 'plan');
    expect(v.basis).toBeNull();
    expect(v.units.map((u) => [u.label, u.unitName, u.total.text])).toEqual(board.cards.map((c) => [c.label, c.unitName, c.totalBar.text]));
    expect(v.units.map((u) => u.bars.map((b) => b.text))).toEqual(board.cards.map((c) => c.bars.map((b) => b.text)));
    expect(v.units[0].bars.map((b) => b.label)).toEqual(['전공기초', '전공필수', '전공선택']);
    const sum = (id: string) => board.summary.find((s) => s.id === id)!.text;
    expect(v.rows.slice(0, 3).map((r) => r.text)).toEqual([sum('total'), sum('extracurricular'), sum('gpa')]);
  });

  it('졸업 판정 한 줄: 계획대로면 졸업하는 학기의 학위 연월(졸업 내비의 졸업 연월과 같다)', () => {
    const v = buildCheckPanel({ student: kim, roadmap: kimRoadmap, cur });
    const nav = criticalPath(kim, kimRoadmap, cur);
    expect(checkRoadmap(kim, kimRoadmap, cur).complete).toBe(true);
    expect(v.verdict).toMatchObject({ tone: 'ok', text: `${nav.graduation.degree.year}년 ${nav.graduation.degree.month}월 졸업 가능` });
    expect(v.verdict.text).toBe('2028년 2월 졸업 가능');
  });

  it('졸업이 어려우면 가장 큰 까닭: 계획을 다 마친 판정에서 가장 많이 모자란 전공기초·전공필수', () => {
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'planned' });
    const { roadmap } = basisRoadmap(song, songRoadmap, cur, basisTarget(song, songRoadmap, cur), 'planned');
    const check = checkRoadmap(song, roadmap, cur);
    const sec = check.projected!.report.slots.find((s) => s.unitId === 'dept-convergence-security')!;
    const gap = sec.byCategory.전공필수.required - sec.byCategory.전공필수.earned;
    expect(gap).toBeGreaterThan(0);
    expect(verdictReasons(check)[0]).toBe(`융합보안학과 전공필수 ${gap}학점 부족`);
    expect(v.verdict.tone).toBe('warn');
    expect(v.verdict.text.startsWith(`이대로면 `)).toBe(true);
    expect(v.verdict.text).toContain(`졸업이 어려워요: 융합보안학과 전공필수 ${gap}학점 부족`);
    // 계획의 마지막 학기(5학년 1학기 = 2028-1) → 2028년 8월 학위
    expect(plannedLastTerm(song, roadmap)).toBe(9);
    expect(v.verdict.text).toContain('2028년 8월');
  });

  it('경고 줄의 수는 로드맵 점검의 문제 수와 같고, 누르면 그 문제가 처음 나오는 학기로 간다', () => {
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'current' });
    const future = v.check.problems.filter((p) => p.term > song.completedTerms);
    const cap = future.filter((p) => p.kind === 'over-credit-cap');
    const row = v.rows.find((r) => r.id === 'cap')!;
    expect(row.text).toBe(`${cap.length}건`);
    expect(row.term).toBe(cap.length > 0 ? Math.min(...cap.map((p) => p.term)) : null);
    expect(v.rows.map((r) => r.id)).toEqual(['total', 'points', 'gpa', 'cap', 'offered', 'prereq']);
  });

  it('교양 줄: 교양필수 묶음과 선택필수교양 영역(19~23학번은 3개 영역)', () => {
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur });
    expect(v.liberal!.lines[0]).toMatch(/^교양필수 \d \/ 4묶음$/);
    expect(v.liberal!.lines[1]).toMatch(/^선택필수교양 \d \/ 3영역$/);
  });
});

describe('트랙 기준 바꿔 보기', () => {
  // AC-1(2026-12-02): 기본 기준을 "지금 트랙 기준"으로 바꿨다. 바꿀 트랙 기준이 기본이면 같은 학생의 졸업 시기가 홈(2028년 8월)과 로드맵(2029년 8월)에서 달랐다
  it('바꾸려는 계획(plannedChange)이 있어도 기본은 "지금 트랙 기준". 바꿀 트랙 기준은 고를 수 있고, 고르면 화면 위에 한 번 알린다', () => {
    const target = basisTarget(song, songRoadmap, cur)!;
    expect(target).toMatchObject({ slot: 'secondary', from: 'track-biz-econ', to: 'dept-convergence-security', source: 'planned-change' });
    expect(defaultBasis(target)).toBe('current');
    const base = buildCheckPanel({ student: song, roadmap: songRoadmap, cur });
    expect(base.basis!.selected).toBe('current');
    expect(base.basis!.notice).toBeNull();
    expect(base.units.map((u) => u.unitName)).toEqual(['금융·데이터분석트랙', '기업ㆍ경제분석트랙']);
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'planned' });
    expect(v.basis!.selected).toBe('planned');
    expect(v.basis!.notice).toBe('바꿀 트랙 기준(융합보안학과)으로 보는 중');
    expect(v.basis!.options.map((o) => o.label)).toEqual(['지금 트랙 기준', '바꿀 트랙 기준(융합보안학과)']);
    expect(v.basis!.note).toContain('융합보안학과');
    expect(v.units.map((u) => u.unitName)).toEqual(['금융·데이터분석트랙', '융합보안학과']);
    // 바꿀 학과는 제2트랙 자리의 색(호박)
    expect(v.units.map((u) => u.hue)).toEqual(['blue', 'amber']);
    const now = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'current' });
    expect(now.units.map((u) => u.unitName)).toEqual(['금융·데이터분석트랙', '기업ㆍ경제분석트랙']);
    expect(now.basis!.note).toBe('지금 제2트랙(기업ㆍ경제분석트랙) 그대로 계산했어요');
  });

  it('과목 카드 아래 줄: 파이썬프로그래밍은 지금 트랙 기준 일반선택, 바꿀 트랙 기준 융합보안학과 전공필수', () => {
    const at = `8:${indexOf(songRoadmap, 8, 'Y040033')}`;
    const planned = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'planned' });
    const current = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'current' });
    const p = itemPlaces(song, planned.roadmap, cur, planned.moved, planned.hues)[at];
    const c = itemPlaces(song, current.roadmap, cur, current.moved, current.hues)[at];
    expect([c.place, c.chip, c.key, c.moved, c.hue]).toEqual(['일반선택', '일반선택', 'free', null, null]);
    expect([p.place, p.chip, p.key, p.moved, p.hue]).toEqual(['융합보안학과 전공필수', '전공필수', 'major-required', '트랙 바꾸면 융합보안학과', 'amber']);
  });

  it('트랙을 바꾸면 일반선택으로 넘어가는 과목: 지난 기록 경제원론I과 계획한 기업ㆍ경제분석트랙 과목', () => {
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'planned' });
    expect(v.toFree).toContain('경제원론I');
    expect(v.toFree!.startsWith('트랙을 바꾸면 ')).toBe(true);
    // 2026-2 수강 중인 R013009 조세경제학(제2트랙 자리)은 융합보안학과 과목표에 없어 일반선택으로
    const i = indexOf(songRoadmap, 6, 'R013009');
    expect(v.moved).toContainEqual({ term: 6, index: i, code: 'R013009', from: 'secondary', to: 'free' });
    expect(itemPlaces(song, v.roadmap, cur, v.moved)[`6:${i}`]).toMatchObject({ place: '일반선택', moved: '트랙 바꾸면 일반선택' });
    // 지금 트랙 기준에서는 넘어가는 안내가 없다
    expect(buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'current' }).toFree).toBeNull();
  });

  it('기준을 바꿔도 원래 로드맵은 그대로이고, 이미 그 단위인 로드맵은 바꾸지 않는다', () => {
    const before = JSON.stringify(songRoadmap);
    const r = rebaseRoadmap(song, songRoadmap, cur, 'secondary', 'dept-convergence-security');
    expect(JSON.stringify(songRoadmap)).toBe(before);
    expect(r.roadmap.slots.secondary).toBe('dept-convergence-security');
    expect(rebaseRoadmap(song, r.roadmap, cur, 'secondary', 'dept-convergence-security').moved).toEqual([]);
    // 지난 학기는 옮기지 않는다
    expect(r.moved.every((m) => m.term > song.completedTerms)).toBe(true);
  });

  it('바꾸려는 계획이 없으면: 다른 단위 과목을 3과목 이상 계획했을 때만 바꿔 볼 대상으로 보이고 기본은 지금 트랙 기준', () => {
    expect(basisTarget(kim, kimRoadmap, cur)).toBeNull();
    expect(basisTarget(park, roadmapFor(park, draftPlan(park, cur).terms), cur)).toBeNull();
    const add = (r: Roadmap, codes: string[]) => ({ ...r, terms: r.terms.map((t) => (t.term === 7 ? { ...t, items: [...t.items, ...codes.map((code) => ({ kind: 'course' as const, code, area: 'free' as const, status: 'planned' as const }))] } : t)) });
    expect(basisTarget(kim, add(kimRoadmap, ['Y040001', 'Y040006']), cur)).toBeNull();
    const t = basisTarget(kim, add(kimRoadmap, ['Y040001', 'Y040006', 'Y040018']), cur)!;
    expect(t).toMatchObject({ slot: 'secondary', from: 'track-econ-fin', to: 'dept-convergence-security', source: 'roadmap-courses', courses: 3 });
    expect(defaultBasis(t)).toBe('current');
  });
});

describe('남은 전공필수 목록과 넣기', () => {
  it('고를 수 있는 전공필수: "아래 n과목 중 k과목(학점)"', () => {
    const v = buildCheckPanel({ student: kim, roadmap: kimRoadmap, cur });
    const first = v.required[0];
    expect(first.title).toBe(`남은 전공필수 ${first.items.length}과목`);
    expect(first.hint).toBe('아래 4과목 중 2과목(6학점)');
    expect(first.done).toBe(true);
    // 계획대로면 이미 채우는 이수구분이라 넣기 버튼이 없다
    expect(first.items.every((i) => i.addTo === null)).toBe(true);
  });

  it('넣은 과목은 몇 학년 몇 학기, 수강 중이면 "수강 중 · 학기", 열리는 학기(1학기만/2학기만/둘 다)', () => {
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'planned' });
    const sec = v.required.find((r) => r.unitName === '융합보안학과')!;
    const python = sec.items.find((i) => i.code === 'Y040033')!;
    expect([python.placed, python.placedTerm, python.offered]).toEqual(['4학년 2학기', 8, '2학기만']);
    const prim = v.required.find((r) => r.unitName === '금융·데이터분석트랙')!;
    expect(prim.items.find((i) => i.code === 'R01F004')).toMatchObject({ placed: '수강 중 · 3학년 2학기', enrolled: true });
    expect(sec.items.find((i) => i.code === 'Y040018')!.offered).toBe('1학기만');
  });

  it('안 넣은 과목의 "넣기"는 가장 이른 가능한 학기이고, 실제 로드맵의 자리가 다른 단위면 일반선택으로 넣는다(바꿀 트랙 기준에서 그 단위로 센다)', () => {
    const v = buildCheckPanel({ student: song, roadmap: songRoadmap, cur, basis: 'planned' });
    const sec = v.required.find((r) => r.unitName === '융합보안학과')!;
    expect(sec.done).toBe(false);
    const open = sec.items.filter((i) => i.placed === null && i.addTo);
    expect(open.length).toBeGreaterThan(0);
    for (const c of open) {
      const place = earliestTermFor(song, v.roadmap, c.code, cur);
      expect(place.ok && place.term).toBe(c.addTo!.term);
      expect(c.addTo!.area).toBe('free');
      expect(c.addTo!.label).toMatch(/^\d학년 [12]학기$/);
    }
    // 넣은 뒤에는 그 학기에 넣음으로 바뀐다
    const c = open[0];
    const after = buildCheckPanel({ student: song, roadmap: withCourse(songRoadmap, c.addTo!.term, c.code, c.addTo!.area), cur, basis: 'planned' });
    const again = after.required.find((r) => r.unitName === '융합보안학과')!.items.find((i) => i.code === c.code)!;
    expect([again.placedTerm, again.addTo]).toEqual([c.addTo!.term, null]);
  });
});
