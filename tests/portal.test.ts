// 학생 포털 이수 현황 화면에서 본 규칙들: 교양 세부 요건, 트랙 사이 과목 옮기기, 부전공 신청 때의 일반선택 학점, 휴학 뒤 학기 계산.
// 가상 학생 한다온(2023학번 컴퓨터공학부)은 포털 화면의 구조만 본떠 만든 시나리오다(src/data/scenarios/han-daon.json). 과목은 학교 과목표의 실제 과목이다.
// 트랙 사이 과목 옮기기가 꼭 필요한 경우는 경제 트랙 학생(tests/fixtures.ts의 econ, 한다온을 바꾸기 전의 전공 기록)으로 확인한다.
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import changeRulesJson from '../src/data/curriculum/change-rules.json';
import commonJson from '../src/data/curriculum/common.json';
import programsJson from '../src/data/curriculum/programs.json';
import substitutionsJson from '../src/data/curriculum/substitutions.json';
import { unitFiles } from '../src/data/curriculum/units';
import { buildChangeViewModel, buildReassignViewModel } from '../src/features/change/viewModel';
import { buildRoadmapViewModel } from '../src/features/roadmap/viewModel';
import { buildStatusViewModel } from '../src/features/status/viewModel';
import { checkChange } from '../src/lib/change';
import { parseCurriculum } from '../src/lib/curriculum/load';
import { applyChange, assess, suggestReassignment } from '../src/lib/engine';
import { ADVISORY_PROBLEMS, calendarOf, checkRoadmap, draftPlan, semesterOf } from '../src/lib/roadmap';
import { cur, econ, han, kim, roadmapFor, withStudent } from './fixtures';

const raw = { catalog: catalogJson, common: commonJson, programs: programsJson, substitutions: substitutionsJson, changeRules: changeRulesJson, units: unitFiles };

// 한다온(2023학번 컴퓨터공학부)은 19~23학번 교양 판(28학점, 교양필수 네 묶음, 선택필수교양 3개 영역)을 쓴다.
describe('교양 세부 요건(19~23학번): 한다온', () => {
  const { report } = assess(han, cur);

  it('교양 22 / 28학점, 교양필수 네 묶음은 옛 과목으로 채웠고 선택필수교양은 2 / 3개 영역', () => {
    expect(report.liberal).toEqual({ earned: 22, required: 28 });
    expect(report.liberalDetail?.required.every((g) => g.done)).toBe(true);
    expect(report.liberalDetail?.distribution).toMatchObject({ minAreas: 3, doneAreas: 2, needAreas: 1 });
    expect(report.liberalDetail?.distribution?.areas.filter((a) => a.done).map((a) => a.name)).toEqual(['자연과학 및 정보기술', '융합교양']);
  });

  it('모자란 영역은 그 영역에서 가장 학점이 적은 지금 열리는 과목(예술과 체육 사회봉사 Ⅰ 1학점)으로 어림한다', () => {
    expect(report.liberalDetail?.gapCredits).toBe(1);
  });

  it('교양 총학점을 채워도 영역이 모자라면 그만큼은 더 들어야 한다', () => {
    // 영역이 없는 교양(사고와 표현, AI와 SW 기초)을 6학점 더 들으면 교양 28 / 28
    const extra = withStudent(han, {
      extraRecords: [
        { term: '2026-1', code: 'GEN0925', grade: 'A0', area: 'liberal' },
        { term: '2026-1', code: 'GEN0926', grade: 'A0', area: 'liberal' },
      ],
    });
    const r = assess(extra, cur).report;
    expect(r.liberal.earned).toBe(28);
    expect(r.liberalDetail?.distribution?.needAreas).toBe(1);
    // 130 - 82 = 48보다, 전공 48 + 교양 영역 1 = 49가 크다.
    expect(r.remaining.credits).toBe(49);
  });

  it('교양필수 묶음을 듣지 않았으면 그 묶음과 학점을 알린다', () => {
    const noListening = withStudent(han, { records: han.records.filter((r) => r.code !== 'REQ0421') });
    const d = assess(noListening, cur).report.liberalDetail!;
    expect(d.required.filter((g) => !g.done).map((g) => g.label)).toEqual(['영어커뮤니케이션 청취·회화']);
    // 묶음 2 + 영역 1
    expect(d.gapCredits).toBe(3);
  });

  it('24학번 이후(김상상)도 학교 기준으로 판정한다', () => {
    expect(assess(kim, cur).report.liberalDetail).toMatchObject({ label: '24학번 이후', done: true });
    expect(buildStatusViewModel(assess(kim, cur)).liberal?.done).toBe(true);
  });

  it('내 현황 화면 값: 학번 판, 영역 요약과 남은 것을 한 문장으로 보여 준다', () => {
    const vm = buildStatusViewModel(assess(han, cur));
    expect(vm.liberal?.basis).toBe('19~23학번 기준이에요. 학번마다 교양 요건이 달라요');
    expect(vm.liberal?.summary).toBe('선택필수교양 2 / 3개 영역');
    expect(vm.liberal?.todo).toBe('선택필수교양 1개 영역 더 · 인문학, 사회과학, 예술과 체육 중 한 영역');
    expect(vm.liberal?.credits).toBe('교양 22 / 28학점');
  });

  it('초안은 비어 있는 영역을 "그 영역 한 과목" 칸으로 넣고, 계획을 마치면 세부 요건을 채운다', () => {
    const draft = draftPlan(han, cur);
    const slots = draft.terms.flatMap((t) => t.items).filter((i) => i.kind === 'credits' && i.liberalArea);
    expect(slots).toEqual([{ kind: 'credits', area: 'liberal', credits: 1, liberalArea: '예술과 체육' }]);
    const check = checkRoadmap(han, roadmapFor(han, draft.terms), cur);
    expect(check.projected?.report.liberalDetail?.done).toBe(true);
    expect(check.shortfall).toMatchObject({ liberalGroups: [], liberalAreas: 0, liberalAreaCredits: 0 });
  });

  it('영역을 정하지 않은 교양 칸만 넣으면 계획을 마쳐도 영역이 모자란다고 알린다', () => {
    const check = checkRoadmap(han, roadmapFor(han, [{ term: 6, items: [{ kind: 'credits', area: 'liberal', credits: 6 }] }]), cur);
    expect(check.shortfall?.liberalAreas).toBe(1);
    expect(check.complete).toBe(false);
  });

  it('데이터 검사: 영역 목록에 없는 영역을 쓴 과목과 사전에 없는 교양필수 과목을 막는다', () => {
    const badArea = { ...catalogJson, courses: [...catalogJson.courses, { code: 'GE199', name: '가상', credits: 2, offered: [1], liberalArts: true, liberalArea: '없는분야' }] };
    expect(() => parseCurriculum({ ...raw, catalog: badArea })).toThrow(/분야 목록에 없다/);
    const common = JSON.parse(JSON.stringify(commonJson));
    common.versions[2].liberalRules.required[0].oneOf = ['GE999'];
    expect(() => parseCurriculum({ ...raw, common })).toThrow(/교과목 사전에 없다/);
  });
});

describe('두 트랙이 함께 인정하는 과목: 한다온(빅데이터 + 웹공학)', () => {
  const r = suggestReassignment(cur, han);

  it('제1트랙 학점으로 들은 과목 가운데 네 과목을 웹공학트랙도 인정한다(이수구분은 트랙마다 다르다)', () => {
    expect(r.movable.map((m) => [m.code, m.current.category, m.other.category])).toEqual([
      ['V020007', '전공선택', '전공선택'], // 객체지향언어2
      ['V020002', '전공선택', '전공선택'], // 자료구조
      ['V022003', '전공필수', '전공선택'], // 데이터마이닝
      ['V024003', '전공선택', '전공필수'], // 웹프로그래밍
    ]);
  });

  it('웹공학트랙 전공필수는 7과목 가운데 5과목만 들으면 되어 남은 과목으로 채울 수 있으므로 옮길 것이 없다(남은 전공 48학점 그대로)', () => {
    expect(r).toMatchObject({ moves: [], improved: false, before: { unfillable: 0, majorRemaining: 48 } });
    expect(buildReassignViewModel(r, cur).headline).toBe('지금 배치가 가장 좋아요. 옮길 과목이 없어요');
  });

  it('"다른 곳에 들어간 필수 과목" 안내: 웹프로그래밍은 웹공학트랙 전공필수인데 빅데이터트랙 학점으로 들어가 있다', () => {
    const elsewhere = (s: typeof han) => assess(s, cur).report.issues.flatMap((i) => (i.kind === 'counted-elsewhere' ? [i.code] : []));
    expect(elsewhere(han)).toEqual(['V024003']);
    const moved = withStudent(han, { records: han.records.map((x) => (x.code === 'V024003' ? { ...x, area: 'secondary' as const } : x)) });
    expect(elsewhere(moved)).toEqual([]);
    expect(assess(moved, cur).report.slots[1].byCategory.전공필수).toEqual({ earned: 9, required: 15 });
    expect(assess(moved, cur).report.remaining.majorCredits).toBe(48);
  });

  it('초안은 문제 없이 4학년 2학기에 끝난다', () => {
    const draft = draftPlan(han, cur);
    const check = checkRoadmap(han, roadmapFor(han, draft.terms), cur);
    // 막는 문제는 없다. 수업계획서에 적힌 선수과목(권장)을 듣지 않은 과목 두 개에 안내만 붙는다(남은 학점에 그 과목을 더 넣지 않는다)
    expect(check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind))).toEqual([]);
    expect(check.problems.map((p) => [p.kind, 'code' in p ? p.code : null, 'requires' in p ? p.requires : null])).toEqual([
      ['recommended-prerequisite', 'V024009', 'V020012'],
      ['recommended-prerequisite', 'V020018', 'V020013'],
    ]);
    expect(check).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });
});

describe('트랙 사이 과목 옮기기(상호 전공과목 이수구분 변경): 경제 트랙 학생', () => {
  // 경제 트랙 학생(econ, 옛 한다온의 전공 기록)은 경제금융투자트랙(제2트랙) 전공필수 7과목 가운데 거시경제학·금융통계학·노동경제학을 제1트랙 학점으로 들었다.
  // 제2트랙 전공필수는 15학점 가운데 6학점(국제금융론·보험시장론)만 채웠고, 아직 듣지 않은 필수는 파생상품론·행동경제학 캡스톤디자인(6학점)뿐이다.
  // 모자란 9학점 가운데 3학점은 남은 과목을 다 들어도 채울 수 없다.
  const r = suggestReassignment(cur, econ);

  it('제1트랙 학점으로 들은 과목 가운데 여섯 과목을 제2트랙도 인정한다(이수구분은 트랙마다 다르다)', () => {
    expect(r.movable.map((m) => [m.code, m.current.category, m.other.category])).toEqual([
      ['R013012', '전공필수', '전공선택'], // 미시경제학
      ['M020022', '전공선택', '전공선택'], // 통계로 읽어보는 빅데이터
      ['R013013', '전공필수', '전공선택'], // 재정학
      ['R01F001', '전공선택', '전공필수'], // 거시경제학
      ['R01F002', '전공선택', '전공필수'], // 금융통계학
      ['R013014', '전공필수', '전공필수'], // 노동경제학
    ]);
    expect(r.movable.every((m) => m.current.role === 'primary' && m.other.role === 'secondary' && m.credits === 3)).toBe(true);
  });

  it('그대로 두면 제2트랙 전공필수 3학점을 채울 과목이 없으므로, 한 과목(거시경제학)을 제2트랙으로 옮기라고 권한다', () => {
    expect(r.before.unfillable).toBe(3);
    expect(r.after.unfillable).toBe(0);
    // 거시경제학·금융통계학·노동경제학 가운데 어느 것을 옮겨도 결과가 같아, 먼저 들은 거시경제학 하나만 권한다
    expect(r.moves.map((m) => `${m.code}:${m.from}->${m.to}`)).toEqual(['R01F001:primary->secondary']);
    expect(r.improved).toBe(true);
    // 전공 학점의 합은 그대로다(48학점 남음)
    expect([r.before.majorRemaining, r.after.majorRemaining]).toEqual([48, 48]);
  });

  it('"다른 곳에 들어간 필수 과목" 안내: 옮기기 전에는 세 과목, 거시경제학을 옮기면 두 과목이 남고 더 옮기라고 권하지 않는다', () => {
    const elsewhere = (s: typeof econ) => assess(s, cur).report.issues.flatMap((i) => (i.kind === 'counted-elsewhere' ? [i.code] : []));
    const moved = withStudent(econ, { records: econ.records.map((x) => (x.code === 'R01F001' ? { ...x, area: 'secondary' as const } : x)) });
    expect(elsewhere(econ)).toEqual(['R01F001', 'R01F002', 'R013014']);
    expect(elsewhere(moved)).toEqual(['R01F002', 'R013014']);
    expect(assess(moved, cur).report.slots[1].byCategory.전공필수).toEqual({ earned: 9, required: 15 });
    expect(suggestReassignment(cur, moved).improved).toBe(false);
  });

  it('화면 값: 포털의 "현재트랙(변경시)"처럼 지금 자리와 옮겼을 때의 이수구분을 보여 주고, 권하는 이유를 말한다', () => {
    const vm = buildReassignViewModel(r, cur);
    expect(vm.headline).toBe('거시경제학을 제2트랙 전공필수로 옮겨요');
    expect(vm.detail).toBe('옮기지 않으면 전공기초·전공필수 3학점을 못 채워요');
    expect(vm.rows).toEqual([
      { course: '미시경제학', now: '제1트랙 전공필수', ifMoved: '제2트랙 전공선택', recommended: false },
      { course: '통계로 읽어보는 빅데이터', now: '제1트랙 전공선택', ifMoved: '제2트랙 전공선택', recommended: false },
      { course: '재정학', now: '제1트랙 전공필수', ifMoved: '제2트랙 전공선택', recommended: false },
      { course: '거시경제학', now: '제1트랙 전공선택', ifMoved: '제2트랙 전공필수', recommended: true },
      { course: '금융통계학', now: '제1트랙 전공선택', ifMoved: '제2트랙 전공필수', recommended: false },
      { course: '노동경제학', now: '제1트랙 전공필수', ifMoved: '제2트랙 전공필수', recommended: false },
    ]);
  });

  it('성적이 F인 과목은 옮길 수 없다', () => {
    const failed = withStudent(econ, { records: econ.records.map((x) => (x.code === 'R01F001' ? { ...x, grade: 'F' as const } : x)) });
    expect(suggestReassignment(cur, failed).movable.map((m) => m.code)).not.toContain('R01F001');
  });

  it('김상상: 두 트랙이 함께 인정하는 과목이 아홉 개지만 지금 배치가 가장 좋아 옮길 것이 없다', () => {
    // 제1트랙으로 들은 미시경제학·통계로 읽어보는 빅데이터·재정학·경제수학·비즈니스 데이터 사이언스·산업조직이론, 제2트랙으로 들은 거시경제학·금융통계학·화폐금융론
    const k = suggestReassignment(cur, kim);
    expect(k.movable).toHaveLength(9);
    expect(k).toMatchObject({ moves: [], improved: false, before: { unfillable: 0, majorRemaining: 39 } });
    expect(buildReassignViewModel(k, cur).headline).toBe('지금 배치가 가장 좋아요. 옮길 과목이 없어요');
  });

  it('로드맵 점검: 필수 학점을 칸으로만 두면, 남은 과목이 없을 때 과목 옮기기를 확인하라고 알린다', () => {
    const draft = draftPlan(econ, cur);
    const roadmap = roadmapFor(econ, draft.terms);
    const check = checkRoadmap(econ, roadmap, cur);
    expect(check.problems).toContainEqual({ kind: 'required-placeholder', term: 8, area: 'secondary', category: '전공필수', credits: 3, noCourseLeft: true });
    expect(check.complete).toBe(false);
    expect(buildRoadmapViewModel(check, roadmap, cur).terms.find((t) => t.term === 8)?.problems).toContain(
      '경제금융투자트랙 전공필수 3학점은 남은 과목이 없어요. 이수구분 변경을 확인해요',
    );
  });

  it('거시경제학을 옮긴 뒤의 초안은 문제 없이 4학년 2학기에 끝난다', () => {
    const moved = withStudent(econ, { records: econ.records.map((x) => (x.code === 'R01F001' ? { ...x, area: 'secondary' as const } : x)) });
    const draft = draftPlan(moved, cur);
    const check = checkRoadmap(moved, roadmapFor(moved, draft.terms), cur);
    // 막는 문제는 없다. 2025~2026 시간표에 없는 비즈니스 데이터 사이언스(M020037)와 2026년에 열리지 않은 디지털 경제와 기업전략(R010004)은
    // 미루면 1학기에 과목이 몰려 졸업이 늦어지므로 그대로 넣고 주의만 붙인다
    expect(check.problems.filter((p) => !ADVISORY_PROBLEMS.has(p.kind))).toEqual([]);
    expect(check.problems.map((p) => [p.kind, 'code' in p ? p.code : null])).toEqual([
      ['not-recently-offered', 'M020037'],
      ['not-recently-offered', 'R010004'],
    ]);
    expect(check).toMatchObject({ complete: true, graduationLabel: '4학년 2학기' });
  });
});

describe('부전공을 신청할 때 일반선택으로 들은 과목', () => {
  const c = checkChange(han, { type: 'add', addition: 'minor', unit: 'dept-convergence-security' }, cur);

  it('일반선택으로 들은 융합보안학과 4과목(12학점)은 이수구분 변경이 받아들여져야 부전공 학점이 된다', () => {
    // 정보보안개론(전공기초), 암호학의 기초·암호프로그래밍 기초(전공필수), 알고리즘 분석(전공선택)
    expect(c.conditions).toContainEqual({ kind: 'reclassify', status: 'self-check', codes: ['Y040001', 'Y040006', 'Y040018', 'Y040007'], credits: 12 });
    // 부전공은 기초 3 · 필수 12 · 선택 6. 받아들여지면 필수 6학점과 선택 3학점이 남는다
    expect(c.credits).toMatchObject({ pendingCredits: 12, recognizedCredits: 0, newRequiredCredits: 6 });
    expect(c.verdict).toBe('needs-check');
  });

  it('받아들여지면 9학점 더, 받아들여지지 않으면 21학점 더 들어야 한다', () => {
    expect(c.extraCredits).toBe(9);
    const denied = assess(applyChange(han, { additions: [{ type: 'minor', unit: 'dept-convergence-security' }] }), cur);
    expect(denied.report.remaining.credits - assess(han, cur).report.remaining.credits).toBe(21);
  });

  it('졸업 시기: 지금 4학년 2학기, 받아들여지면 5학년 1학기, 받아들여지지 않으면 5학년 2학기', () => {
    expect(c.graduation).toMatchObject({ before: 8, after: 9, afterIfDenied: 10 });
    const vm = buildChangeViewModel(c, cur);
    expect(vm.numbers?.ifDenied).toBe('이수구분 변경이 받아들여지지 않으면 5학년 2학기에 졸업해요');
    // 융합보안학과 전공필수 7과목 가운데 듣지 않은 5과목에서 6학점
    expect(vm.credits?.lines).toContain('전공기초·전공필수 6학점을 5과목 가운데에서 골라 들어요');
  });
});

describe('휴학한 학생의 학기 계산', () => {
  it('한 해를 쉬고 복학한 학생(한다온): 지난 학기는 기록에서, 이번 학기는 2026년 2학기로 센다', () => {
    expect(calendarOf(han, 2)).toEqual({ year: 2023, semester: 2 });
    expect(calendarOf(han, 3)).toEqual({ year: 2025, semester: 1 });
    expect(calendarOf(han, 6)).toEqual({ year: 2026, semester: 2 });
    expect(calendarOf(han, 7)).toEqual({ year: 2027, semester: 1 });
  });

  it('한 학기만 쉬면 학기 순번과 1·2학기가 엇갈려도 기록 기준으로 맞게 센다', () => {
    const shift: Record<string, string> = { '2025-1': '2025-2', '2025-2': '2026-1', '2026-1': '2026-2' };
    const oneLeave = withStudent(kim, { records: kim.records.map((r) => ({ ...r, term: shift[r.term] ?? r.term })) });
    expect(semesterOf(kim, 6)).toBe(2);
    expect(semesterOf(oneLeave, 6)).toBe(1);
  });

  it('휴학 중인 학생은 복학할 학기(upcomingTerm)로 세고, 초안도 그 학기에 열리는 과목만 넣는다', () => {
    const returning = withStudent(han, { upcomingTerm: '2027-1' });
    expect(semesterOf(returning, 6)).toBe(1);
    const term6 = draftPlan(returning, cur).terms.find((t) => t.term === 6)!;
    for (const item of term6.items) if (item.kind === 'course') expect(cur.catalog.get(item.code)!.offered, item.code).toContain(1);
  });
});

describe('초안이 한 학기에만 열리는 과목을 한쪽에 몰지 않는다', () => {
  it('한다온의 남은 전공선택을 1학기·2학기에 나눠 골라 4학년 2학기에 끝낸다', () => {
    expect(draftPlan(han, cur)).toMatchObject({ graduationTerm: 8, unplaced: [] });
  });
});
