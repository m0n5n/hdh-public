// 판정 규칙의 경계 상황. 예시 교육과정(tests/sample)으로 확인한다: 실제 과목표에는 선수과목·학번별 판·대체 과목이 아직 없다.
import { describe, expect, it } from 'vitest';
import { BundleError, parseCurriculum, selectBundle } from '../src/lib/curriculum/load';
import catalogJson from '../src/data/curriculum/catalog.json';
import changeRulesJson from '../src/data/curriculum/change-rules.json';
import commonJson from '../src/data/curriculum/common.json';
import programsJson from '../src/data/curriculum/programs.json';
import substitutionsJson from '../src/data/curriculum/substitutions.json';
import { unitFiles } from '../src/data/curriculum/units';
import { selectBundle as bundleOf } from '../src/lib/curriculum/load';
import type { Student } from '../src/lib/curriculum/schema';
import { applyChange, assess, estimateGraduation } from '../src/lib/engine';
import { cur, kim, park, withStudent } from './sample';

describe('재수강과 대체 과목', () => {
  it('폐지된 과목(EC260)을 대체 과목(EC265)으로 다시 들으면 한 과목으로 센다', () => {
    const s = withStudent(kim, { admissionYear: 2026, extraRecords: [{ term: '2026-2', code: 'EC265', grade: 'A0', area: 'primary' }] });
    const { report } = assess(s, cur);
    expect(report.issues.filter((i) => i.kind === 'retaken').map((i) => i.code)).toEqual(['EC265']);
    expect(report.total.earned).toBe(85);
  });

  it('F를 받은 과목을 다시 들어 통과하면 학점과 평점에 마지막 성적만 들어간다', () => {
    const failed = withStudent(kim, { extraRecords: [{ term: '2026-1', code: 'EC305', grade: 'F', area: 'primary' }] });
    const retaken = withStudent(failed, { extraRecords: [{ term: '2026-2', code: 'EC305', grade: 'B+', area: 'primary' }] });
    expect(assess(failed, cur).report.total.earned).toBe(85);
    expect(assess(failed, cur).report.slots[0].missingRequired).toContain('EC305');
    expect(assess(retaken, cur).report.total.earned).toBe(88);
    expect(assess(retaken, cur).report.slots[0].missingRequired).not.toContain('EC305');
  });
});

describe('다른 곳에 들어간 필수 과목', () => {
  it('제2트랙의 전공필수(EF305)를 제1트랙 학점으로 넣으면, 제2트랙 필수가 채워지지 않았다고 알린다', () => {
    const s = withStudent(kim, { extraRecords: [{ term: '2026-2', code: 'EF305', grade: 'A0', area: 'primary' }] });
    const { report } = assess(s, cur);
    expect(report.slots[0].byCategory.전공선택.earned).toBe(15);
    expect(report.slots[1].missingRequired).toEqual(['EF320']);
    expect(report.issues).toContainEqual({ kind: 'counted-elsewhere', code: 'EF305', unitName: '경제금융투자트랙', countedIn: '기업ㆍ경제분석트랙' });
  });
});

describe('졸업 시기 어림', () => {
  it('학점이 일찍 끝나도 졸업 학기는 8학기보다 앞당기지 않고, 일찍 끝낼 수 있다는 것만 알린다', () => {
    const { report } = assess(kim, cur);
    const g = estimateGraduation({ ...report, remaining: { credits: 10, majorCredits: 0 }, extracurricular: { ...report.extracurricular, minTermsNeeded: 0 } }, 5, 18);
    expect(g).toMatchObject({ graduationTerm: 8, delayedTerms: 0, couldFinishEarly: true, label: '4학년 2학기' });
  });
});

describe('규칙 묶음을 만들 수 없는 조합', () => {
  it('같은 트랙을 두 번 고르면 막는다', () => {
    expect(() => assess(applyChange(kim, { slots: { secondary: 'track-biz-econ' } }), cur)).toThrow(BundleError);
  });
  it('마이크로디그리는 전공 자리에 넣을 수 없다', () => {
    expect(() => assess(applyChange(kim, { slots: { secondary: 'md-ai' } }), cur)).toThrow(/마이크로디그리/);
  });
  it('트랙을 마이크로디그리로 더할 수 없다', () => {
    expect(() => assess(applyChange(kim, { additions: [{ type: 'md', unit: 'track-bigdata' }] }), cur)).toThrow(BundleError);
  });
  it('부전공 자리가 있는 융합전공 II에 부전공을 하나 더 하는 조합은 아직 계산하지 않는다', () => {
    const s = applyChange(park, { program: 'convergence-2', slots: { minor: 'track-econ-fin' }, additions: [{ type: 'minor', unit: 'track-bigdata' }] });
    expect(() => selectBundle(cur, s)).toThrow(/부전공을 두 개/);
  });
});

describe('데이터 읽기 안전장치', () => {
  const raw = { catalog: catalogJson, common: commonJson, programs: programsJson, substitutions: substitutionsJson, changeRules: changeRulesJson, units: unitFiles };
  it('평점 만점이 4.5가 아니면 읽기를 멈춘다', () => {
    const common = { ...commonJson, versions: commonJson.versions.map((v) => ({ ...v, gpaScale: 4.3 })) };
    expect(() => parseCurriculum({ ...raw, common })).toThrow(/4.3 만점/);
  });
  it('형식이 틀린 파일은 파일 이름과 함께 알려 준다', () => {
    expect(() => parseCurriculum({ ...raw, catalog: { courses: [{ code: 'bad', name: '', credits: 9, offered: [] }] } })).toThrow(/catalog\.json/);
  });
});

describe('규칙 갱신일', () => {
  const raw = { catalog: catalogJson, common: commonJson, programs: programsJson, substitutions: substitutionsJson, changeRules: changeRulesJson, units: unitFiles };
  it('화면 아래에 보일 규칙 갱신일을 common.json에서 읽는다', () => {
    expect(parseCurriculum(raw).updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(() => parseCurriculum({ ...raw, common: { versions: commonJson.versions } })).toThrow(/common\.json/);
  });
});

describe('해마다 바뀌는 요건: 학번별 규칙 묶음(예시 교육과정)', () => {
  it('같은 과목도 학번에 따라 이수구분이 다르다(기업경제분석: 2024학번 전공선택, 2026학번 전공필수)', () => {
    const v2024 = bundleOf(cur, kim).slots[0].version;
    const v2026 = bundleOf(cur, { ...kim, admissionYear: 2026 }).slots[0].version;
    expect(v2024.courses.find((c) => c.code === 'EC240')?.category).toBe('전공선택');
    expect(v2026.courses.find((c) => c.code === 'EC240')?.category).toBe('전공필수');
  });

  it('폐지 과목 대신 대체 과목을 들어도 같은 요건으로 인정한다', () => {
    const student: Student = { ...kim, records: kim.records.map((r) => (r.code === 'EC260' ? { ...r, code: 'EC265' } : r)) };
    const { report } = assess(student, cur);
    expect(report.slots[0].byCategory['전공선택'].earned).toBe(12);
    expect(report.issues.map((i) => i.kind)).toEqual(['substituted']);
  });

  it('마이크로디그리: 인정 과목을 들은 만큼 센다(9학점 중 6학점, 1과목 남음)', () => {
    const { report } = assess(applyChange(kim, { additions: [{ type: 'md', unit: 'md-ai' }] }), cur);
    expect(report.additions[0]).toMatchObject({ type: 'md', earned: 6, required: 9, remainingCourses: 1 });
    expect(report.remaining.credits).toBe(45);
  });
});
