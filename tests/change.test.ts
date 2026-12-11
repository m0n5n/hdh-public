// 트랙 변경·전부(과)·전공 더하기 확인. 기준은 change-rules.json(학교 안내 페이지)이다.
import { describe, expect, it } from 'vitest';
import { checkChange, changeTargets } from '../src/lib/change';
import { cur, kim, lee, park, withStudent } from './fixtures';

const statusOf = (c: ReturnType<typeof checkChange>, kind: string) => c.conditions.filter((x) => x.kind === kind).map((x) => x.status);

describe('김상상: 제2트랙을 빅데이터트랙으로 바꾸기', () => {
  const c = checkChange(kim, { type: 'slot', role: 'secondary', unit: 'track-bigdata' }, cur);

  it('트랙 변경 절차이고, 재학 학기(3~7학기)와 횟수 제한 없음 조건을 채운다', () => {
    expect(c.route).toBe('track-change');
    expect(statusOf(c, 'enrolled-term')).toEqual(['met']);
    expect(c.conditions).toContainEqual(expect.objectContaining({ kind: 'count-limit', limit: null }));
  });

  it('빅데이터트랙과 겹치는 과목이 없어 인정되는 학점은 없고, 제2트랙으로 들은 15학점이 일반선택으로 넘어간다', () => {
    expect(c.credits).toMatchObject({ recognizedCredits: 0, convertedCredits: 15 });
    // 경제 금융투자 이해, 거시경제학, 금융통계학, 화폐금융론, 국제금융론
    expect(c.credits!.converted).toEqual(['CTS0016', 'R01F001', 'R01F002', 'R010090', 'R01F003']);
    // 전공기초 1과목 + 전공필수 7과목 가운데 18학점(3 + 15)
    expect(c.credits!.newRequired).toHaveLength(8);
    expect(c.credits!.newRequiredCredits).toBe(18);
  });

  it('개설 학기까지 넣어도 4학년 2학기에 졸업할 수 있다(남은 54학점, 한 학기 18학점씩 세 학기)', () => {
    expect(c.extraCredits).toBe(9);
    expect(c.graduation).toMatchObject({ before: 8, after: 8, extraTerms: 0, label: '4학년 2학기' });
  });

  it('컴퓨터공학부 트랙의 선택 조건은 본인 확인 항목으로 남기고, 판정은 "확인 필요"', () => {
    expect(statusOf(c, 'self-check')).toEqual(['self-check']);
    expect(c.verdict).toBe('needs-check');
  });
});

describe('다른 경우', () => {
  it('제1트랙을 다른 학부의 트랙으로 바꾸면 전부(과) 절차를 안내하고, 같은 모집단위인지 확인하게 한다', () => {
    const c = checkChange(kim, { type: 'slot', role: 'primary', unit: 'track-bigdata' }, cur);
    expect(c.route).toBe('transfer');
    expect(statusOf(c, 'same-admission-unit')).toEqual(['self-check']);
    expect(c.conditions).toContainEqual(expect.objectContaining({ kind: 'application-window', months: [5, 11] }));
    expect(c.credits!.convertedCredits).toBe(24);
    // 빅데이터 39 + 제2트랙 24 = 63학점(+18). 63 ÷ 18 → 4학기라 한 학기 늦어진다
    expect(c.extraCredits).toBe(18);
    expect(c.graduation).toMatchObject({ after: 9, extraTerms: 1, label: '5학년 1학기' });
  });

  it('같은 학부 안에서 제1트랙을 바꾸면 트랙 변경이다', () => {
    const s = withStudent(kim, { slots: { primary: 'track-biz-econ', secondary: 'track-bigdata' } });
    const c = checkChange(s, { type: 'slot', role: 'primary', unit: 'track-econ-fin' }, cur);
    expect(c.route).toBe('track-change');
    expect(statusOf(c, 'same-admission-unit')).toEqual(['met']);
  });

  it('부전공은 필수 12학점만 채우면 되므로, 계획을 다 마치면 남은 필수 과목이 없다', async () => {
    const { draftPlan, checkRoadmap } = await import('../src/lib/roadmap');
    const { roadmapFor } = await import('./fixtures');
    const combo = { additions: [{ type: 'minor' as const, unit: 'track-bigdata' }] };
    const draft = draftPlan(kim, cur, { combination: combo });
    const check = checkRoadmap(kim, roadmapFor(kim, draft.terms, { additions: combo.additions }), cur);
    expect(check.complete).toBe(true);
    expect(check.shortfall!.units).toEqual([]);
  });

  it('부전공을 더하면 졸업이 한 학기 늦어진다', () => {
    const c = checkChange(kim, { type: 'add', addition: 'minor', unit: 'track-bigdata' }, cur);
    expect(c.route).toBe('extra-unit');
    expect(c.graduation).toMatchObject({ after: 9, extraTerms: 1, label: '5학년 1학기' });
    expect(c.conditions.some((x) => x.kind === 'warning')).toBe(true);
  });

  it('마이크로디그리는 전공 학점 안에서 인정되어 조건 없이 가능하다', () => {
    const c = checkChange(kim, { type: 'add', addition: 'md', unit: 'md-ai' }, cur);
    expect(c.route).toBe('md');
    expect(c.verdict).toBe('possible');
    expect(c.extraCredits).toBe(0);
  });

  it('창의융합대학 학과를 제2전공으로 고르면 선발 인원 제한을 알린다', () => {
    const c = checkChange(kim, { type: 'slot', role: 'secondary', unit: 'dept-convergence-security' }, cur);
    expect(statusOf(c, 'quota')).toEqual(['self-check']);
  });

  it('1학년(2번째 학기)은 아직 트랙 변경을 신청할 수 없다', () => {
    const c = checkChange(lee, { type: 'slot', role: 'secondary', unit: 'track-econ-fin' }, cur);
    expect(statusOf(c, 'enrolled-term')).toEqual(['unmet']);
    expect(c.verdict).toBe('not-now');
    // 신청은 아직 안 되어도 바꾼 뒤의 계획은 미리 볼 수 있다.
    expect(c.graduation?.label).toBe('4학년 2학기');
  });

  it('학과 소속 학생(박보안)이 마이크로디그리를 더해도 졸업 시기는 그대로다', () => {
    const c = checkChange(park, { type: 'add', addition: 'md', unit: 'md-privacy' }, cur);
    expect(c.graduation).toMatchObject({ extraTerms: 0 });
  });

  it('바꿀 수 있는 대상 목록에는 지금 고른 단위가 없다', () => {
    const ids = changeTargets(kim, cur, 'slot').map((u) => u.id);
    expect(ids).not.toContain('track-biz-econ');
    expect(ids).toContain('track-bigdata');
    expect(changeTargets(kim, cur, 'md').every((u) => u.kind === 'md')).toBe(true);
  });
});

describe('트랙 바꾸면? 신청 조건 한 줄(AC-3 글 규칙)', () => {
  it('조건 문장 대신 상태별 개수만, 0개는 빼고 info는 세지 않는다', async () => {
    const { conditionCounts } = await import('../src/features/change/viewModel');
    expect(conditionCounts([{ status: 'met' }, { status: 'met' }, { status: 'unmet' }, { status: 'info' }])).toEqual([
      { status: 'met', count: 2 },
      { status: 'unmet', count: 1 },
    ]);
    expect(conditionCounts([])).toEqual([]);
  });
});
