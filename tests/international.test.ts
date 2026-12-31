import { describe, expect, it } from 'vitest';
import qa from '../src/data/qa/qa-index.json';
import rules from '../src/data/rules/international.json';
import { internationalRows } from '../src/features/status/international';

// D-090: 유학생 졸업 안내는 학교 원문에 있는 것만 말한다
describe('외국인 유학생 졸업 안내', () => {
  const textAt = (url: string) => qa.paragraphs.filter((p) => p.url === url).map((p) => p.text).join('\n');

  it('TOPIK 급수와 학번이 학교 원문과 같다', () => {
    expect(textAt(rules.topik.url)).toContain(`${rules.topik.fromYear}학년도 이후 신편입 순수외국인유학생은 한국어능력시험(TOPIK) ${rules.topik.minLevel}급 이상 취득해야 함`);
  });

  it('졸업유예를 신청할 수 없다는 말이 학교 원문에 있다', () => {
    expect(rules.deferral.allowed).toBe(false);
    expect(textAt(rules.deferral.url)).toContain('외국인 유학생은 유예신청을 할 수 없음');
  });

  it('두 줄이고, 졸업 계산에 넣지 않았다는 말이 있다', () => {
    const rows = internationalRows();
    expect(rows.map((r) => r.id)).toEqual(['topik', 'deferral']);
    expect(rows[0].title).toContain('TOPIK) 4급 이상');
    expect(rows[0].note).toContain('2012학년도');
    expect(rows[0].note).toContain('계산에는 넣지 않았어요');
  });
});
