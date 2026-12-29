// 검증 시나리오(docs/scenarios.md). 가상 학생의 전공 과목은 학교 홈페이지 교육과정소개 표의 실제 과목이다.
// 손으로 계산한 정답을 먼저 적고, 엔진이 그 값을 내는지 확인한다. 정답을 엔진 결과에 맞춰 고치지 않는다.
// 학번별 판, 대체 과목, 선수과목처럼 실제 과목표에 아직 없는 규칙은 예시 교육과정으로 확인한다(tests/rules.test.ts, tests/roadmap.test.ts).
import { describe, expect, it } from 'vitest';
import kimJson from '../src/data/scenarios/kim-sangsang.json';
import leeJson from '../src/data/scenarios/lee-saeroi.json';
import parkJson from '../src/data/scenarios/park-boan.json';
import { loadCurriculum, selectBundle } from '../src/lib/curriculum/load';
import { StudentSchema } from '../src/lib/curriculum/schema';
import { applyChange, assess, BundleError, compare } from '../src/lib/engine';
import { sameData } from './baseline';

const kim = StudentSchema.parse(kimJson);
const park = StudentSchema.parse(parkJson);
const lee = StudentSchema.parse(leeJson);
const cat = (s: { byCategory: Record<string, { earned: number; required: number }> }) =>
  Object.fromEntries(Object.entries(s.byCategory).map(([k, v]) => [k, `${v.earned}/${v.required}`]));

describe('김상상: 2024학번, 융합전공 I, 기업ㆍ경제분석 + 경제금융투자', () => {
  const { report, graduation } = assess(kim);

  it('총 이수 학점과 남은 학점', () => {
    expect(report.total).toEqual({ earned: 85, required: 130 });
    expect(report.remaining).toEqual({ credits: 45, majorCredits: 39 });
  });

  it('트랙마다 전공기초·전공필수·전공선택을 따로 센다', () => {
    const [t1, t2] = report.slots;
    // 제1트랙: 기초 경제원론I. 필수 미시경제학·재정학·산업조직이론. 선택 통계로 읽어보는 빅데이터·경제수학·비즈니스 데이터 사이언스·디지털 경제와 기업전략
    expect(t1.unitName).toBe('기업ㆍ경제분석트랙');
    expect(cat(t1)).toEqual({ 전공기초: '3/3', 전공필수: '9/15', 전공선택: '12/21' });
    expect([t1.earned, t1.required, t1.remaining]).toEqual([24, 39, 15]);
    // 제2트랙: 기초 경제 금융투자 이해. 필수 거시경제학·금융통계학·국제금융론. 선택 화폐금융론
    expect(t2.unitName).toBe('경제금융투자트랙');
    expect(cat(t2)).toEqual({ 전공기초: '3/3', 전공필수: '9/15', 전공선택: '3/21' });
    expect([t2.earned, t2.required, t2.remaining]).toEqual([15, 39, 24]);
  });

  it('남은 전공필수 과목: 트랙마다 7과목 가운데 5과목(15학점)을 들으면 되므로, 듣지 않은 4과목이 모두 후보다', () => {
    // 조세경제학, 노동경제학, 경제정책 종합설계, 법경제학
    expect(report.slots[0].missingRequired).toEqual(['R013009', 'R013014', 'R013015', 'R013006']);
    // 노동경제학, 보험시장론, 파생상품론, 행동경제학 캡스톤디자인
    expect(report.slots[1].missingRequired).toEqual(['R013014', 'R01F004', 'R01F005', 'R01F006']);
  });

  it('교양, 자유선택, 평점, 비교과', () => {
    expect(report.liberal).toEqual({ earned: 31, required: 31 });
    expect(report.free).toEqual({ earned: 15, required: 21 });
    expect(report.gpa).toEqual({ value: 3.82, min: 2.0, ok: true });
    expect(report.extracurricular).toMatchObject({ earned: 520, target: 800, remaining: 280, minTermsNeeded: 2 });
  });

  it('졸업 시기는 4학년 2학기', () => {
    expect(graduation).toMatchObject({ termsNeeded: 3, label: '4학년 2학기', delayedTerms: 0 });
    expect(report.issues).toEqual([]);
  });
});

describe('조합 비교: 김상상의 제2트랙을 빅데이터트랙으로 바꾸면', () => {
  const c = compare(kim, { slots: { secondary: 'track-bigdata' } });
  const bd = c.b.report.slots[1];

  it('빅데이터트랙은 경제 트랙과 겹치는 과목이 없어, 제2트랙으로 들은 5과목(15학점)이 모두 일반선택으로 바뀐다', () => {
    expect(cat(bd)).toEqual({ 전공기초: '0/3', 전공필수: '0/15', 전공선택: '0/21' });
    const converted = c.b.report.issues.filter((i) => i.kind === 'converted-to-free').map((i) => i.code);
    // 경제 금융투자 이해, 거시경제학, 금융통계학, 화폐금융론, 국제금융론
    expect(converted).toEqual(['CTS0016', 'R01F001', 'R01F002', 'R010090', 'R01F003']);
    // 일반선택 15 + 15 = 30(기준 21을 넘는 9학점은 남는다)
    expect(c.b.report.free.earned).toBe(30);
  });

  it('새 트랙의 전공기초 1과목과 전공필수 7과목이 모두 남아 있다(필수는 그 가운데 15학점)', () => {
    expect(bd.missingRequired).toHaveLength(8);
  });

  it('남은 학점은 54학점(+9)이고 졸업 시기는 그대로', () => {
    // 제1트랙 15 + 빅데이터 39 = 54. 54 ÷ 18 = 3학기
    expect(c.b.report.remaining).toEqual({ credits: 54, majorCredits: 54 });
    expect(c.extraCredits).toBe(9);
    expect(c.extraTerms).toBe(0);
    expect(c.b.graduation.label).toBe('4학년 2학기');
  });

  it('학번에 따라 붙는 트랙 선택 조건을 확인 항목으로 알린다', () => {
    expect(c.b.report.manualChecks.some((m) => m.includes('트랙기초'))).toBe(true);
  });
});

describe('더하기: 부전공과 마이크로디그리', () => {
  it('김상상이 빅데이터트랙을 부전공으로 더하면 60학점이 남아 한 학기 늦어진다', () => {
    // 자유선택 21학점이 없어지고 부전공 21학점이 생긴다: 전공 39 + 21 = 60
    const c = compare(kim, { additions: [{ type: 'minor', unit: 'track-bigdata' }] });
    expect(c.b.report.free.required).toBe(0);
    expect(c.b.report.remaining).toEqual({ credits: 60, majorCredits: 60 });
    expect(c.b.graduation).toMatchObject({ termsNeeded: 4, delayedTerms: 1 });
  });

  it('AI 활용 마이크로디그리: 교양으로 들은 AI와 SW 기초·생활속의 인공지능 6학점을 세고, 한 과목(3학점)이 남는다(남은 학점은 그대로)', () => {
    const { report } = assess(applyChange(kim, { additions: [{ type: 'md', unit: 'md-ai' }] }));
    expect(report.additions[0]).toMatchObject({ type: 'md', earned: 6, required: 9, remaining: 3, remainingCourses: 1 });
    expect(report.remaining.credits).toBe(45);
  });
});

describe('박보안: 2025학번 융합보안학과(창의융합대학), 학과 소속 학생의 전공 설계', () => {
  it('심화전공은 창의융합대학 기준(3/21/54)으로 판정한다', () => {
    // 기초 정보보안개론. 필수 파이썬프로그래밍·암호학의 기초·보안프로그래밍·위성정보 이해와 처리. 선택 5과목
    const { report, graduation } = assess(park);
    expect(cat(report.slots[0])).toEqual({ 전공기초: '3/3', 전공필수: '12/21', 전공선택: '15/54' });
    expect(report.total.earned).toBe(68);
    expect(report.remaining).toEqual({ credits: 62, majorCredits: 48 });
    // 전공필수 21학점은 7과목을 모두 들어야 한다: 암호프로그래밍 기초, 컴퓨터네트워크, 융합보안 캡스톤 디자인
    expect(report.slots[0].missingRequired).toEqual(['Y040018', 'Y040023', 'Y040029']);
    expect(graduation.label).toBe('4학년 2학기');
  });

  it('융합전공 II(학과 57 + 부전공 21)로 바꾸면 학과 27 + 부전공 21', () => {
    const { report } = assess(applyChange(park, { program: 'convergence-2', slots: { minor: 'track-econ-fin' } }));
    expect(report.slots.map((s) => s.remaining)).toEqual([27, 21]);
    expect(report.remaining).toEqual({ credits: 62, majorCredits: 48 });
  });

  it('융합전공 I(학과 39 + 제2전공 39)로 바꾸면 학과 9 + 제2전공 39', () => {
    const { report } = assess(applyChange(park, { program: 'convergence-1', slots: { secondary: 'track-econ-fin' } }));
    expect(report.slots.map((s) => s.remaining)).toEqual([9, 39]);
    expect(report.remaining.credits).toBe(62);
  });

  it('개인정보보호 실무 마이크로디그리: 과목코드를 확인한 두 과목 가운데 컴퓨터 프로그래밍 기초만 들어 3학점', () => {
    const { report } = assess(applyChange(park, { additions: [{ type: 'md', unit: 'md-privacy' }] }));
    expect(report.additions[0]).toMatchObject({ earned: 3, required: 9, remaining: 6, remainingCourses: 2 });
  });
});

describe('이새로이: 2026학번 크리에이티브인문학부 신입생, 역사문화큐레이션 + 영미문화콘텐츠(희망 조합)', () => {
  it('1학년 1학기 17학점(교양필수 3과목 8학점, 선택필수교양 3, 전공기초 3, 일반선택 3), 전공은 역사문화 큐레이션의 이해 3학점', () => {
    const { report } = assess(lee);
    expect(report.total.earned).toBe(17);
    expect(report.slots.map((s) => [s.unitName, s.earned])).toEqual([['역사문화큐레이션트랙', 3], ['영미문화콘텐츠트랙', 0]]);
    // 130 - 17 = 113. 전공 36 + 39 = 75, 교양 31 - 11 = 20, 일반선택 21 - 3 = 18 → 75 + 20 + 18 = 113
    expect(report.liberal).toEqual({ earned: 11, required: 31 });
    expect(report.remaining).toEqual({ credits: 113, majorCredits: 75 });
  });
});

describe('적용 학번', () => {
  const cur = loadCurriculum();

  it('학교 홈페이지 과목표는 2023학번부터 적용한다고 가정했다: 2023~2026학번 가상 학생이 모두 같은 전공 판을 쓴다', () => {
    const years = [2023, 2024, 2025, 2026].map((y) => selectBundle(cur, { ...kim, admissionYear: y }).slots[0].version.years);
    expect(years).toEqual([{ from: 2023 }, { from: 2023 }, { from: 2023 }, { from: 2023 }]);
  });

  it.runIf(sameData)('적용할 판이 없는 학번은 가장 가까운 판으로 계산하되 조용히 넘어가지 않고 경고(versionNotes)를 남긴다', () => {
    // 21~22학번처럼 과목표가 없는 학번도 계산은 하고 "학부(과)에 확인" 안내를 붙인다(J, 2026-11-27. 전에는 BundleError로 멈췄다)
    const b = selectBundle(cur, { ...kim, admissionYear: 2022 });
    expect(b.slots.map((s) => s.version.years)).toEqual([{ from: 2023 }, { from: 2023 }]);
    expect(b.versionNotes.map((n) => [n.unitId, n.admissionYear, n.usedYear])).toEqual([
      ['track-biz-econ', 2022, 2023],
      ['track-econ-fin', 2022, 2023],
    ]);
    expect(selectBundle(cur, kim).versionNotes).toEqual([]);
  });

  it('학교 공통 요건이 없는 학번은 여전히 멈춘다', () => {
    expect(() => selectBundle(cur, { ...kim, admissionYear: 2010 })).toThrow(BundleError);
  });
});

describe('트랙마다 다른 전공필수·전공선택', () => {
  it('거시경제학(R01F001)은 경제금융투자트랙에서 전공필수, 기업ㆍ경제분석트랙에서 전공선택', () => {
    const [t1, t2] = selectBundle(loadCurriculum(), kim).slots;
    expect(t2.version.courses.find((c) => c.code === 'R01F001')?.category).toBe('전공필수');
    expect(t1.version.courses.find((c) => c.code === 'R01F001')?.category).toBe('전공선택');
  });

  it('노동경제학(R013014)은 두 트랙 모두에서 전공필수다', () => {
    const [t1, t2] = selectBundle(loadCurriculum(), kim).slots;
    expect([t1, t2].map((t) => t.version.courses.find((c) => c.code === 'R013014')?.category)).toEqual(['전공필수', '전공필수']);
  });
});

describe('재수강 성적 상한(학업이수가이드 p.13: 재수강 성적은 마지막 성적만 인정, 최대 A0)', () => {
  // 손으로 센 값. 경제원론I(CTS0013, 3학점)을 C+ → A+로 재수강, 미시경제학(R013012, 3학점) B0.
  // 재수강 A+는 A0(4.0)로 본다: (4.0×3 + 3.0×3) / 6 = 3.50. 상한이 없으면 (4.5×3 + 3.0×3) / 6 = 3.75
  const base = { ...kim, records: [] as typeof kim.records };
  it('재수강해서 받은 A+는 평점 계산에서 A0로 센다', () => {
    const s = StudentSchema.parse({
      ...base,
      records: [
        { term: '2024-1', code: 'CTS0013', grade: 'C+', area: 'primary' },
        { term: '2024-2', code: 'R013012', grade: 'B0', area: 'primary' },
        { term: '2025-1', code: 'CTS0013', grade: 'A+', area: 'primary' },
      ],
    });
    const { report } = assess(s);
    expect(report.gpa.value).toBe(3.5);
    // 학점은 한 번만 센다: 3 + 3 = 6
    expect(report.total.earned).toBe(6);
  });
  it('처음 들어 받은 A+는 그대로 4.5다: (4.5×3 + 3.0×3) / 6 = 3.75', () => {
    const s = StudentSchema.parse({
      ...base,
      records: [
        { term: '2024-1', code: 'CTS0013', grade: 'A+', area: 'primary' },
        { term: '2024-2', code: 'R013012', grade: 'B0', area: 'primary' },
      ],
    });
    expect(assess(s).report.gpa.value).toBe(3.75);
  });
  it('F를 받고 재수강한 A0는 그대로 4.0이다(상한 A0): (4.0×3 + 3.0×3) / 6 = 3.50', () => {
    const s = StudentSchema.parse({
      ...base,
      records: [
        { term: '2024-1', code: 'CTS0013', grade: 'F', area: 'primary' },
        { term: '2024-2', code: 'R013012', grade: 'B0', area: 'primary' },
        { term: '2025-1', code: 'CTS0013', grade: 'A0', area: 'primary' },
      ],
    });
    expect(assess(s).report.gpa.value).toBe(3.5);
  });
});
