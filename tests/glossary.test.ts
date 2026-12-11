// 용어 사전(M-4): 뜻은 학교 원문에서 옮겼는지(원문 문장이 검색 색인 문단에 그대로, 같은 주소), 지시된 용어가 있는지, 찾기·링크.
import { describe, expect, it } from 'vitest';
import { buildGlossaryView, filterTerms, GLOSSARY, termAnchor, termById, termHref } from '../src/features/glossary/viewModel';
import rawQa from '../src/data/qa/qa-index.json';

const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const paragraphs = (rawQa as unknown as { paragraphs: { url: string; text: string }[] }).paragraphs;

describe('용어 사전 링크와 원문', () => {
  it('용어 id는 겹치지 않는다', () => {
    expect(new Set(GLOSSARY.map((t) => t.id)).size).toBe(GLOSSARY.length);
  });
  for (const t of GLOSSARY) {
    it(`${t.term}: 원문 문장이 같은 주소의 문단에 그대로 있다`, () => {
      expect(t.url).toMatch(/^https:\/\/(www\.)?(hansung\.ac\.kr|hsportal\.hansung\.ac\.kr)\//);
      const hit = paragraphs.find((p) => p.url === t.url && flat(p.text).includes(flat(t.quote)));
      expect(hit, t.quote).toBeTruthy();
      expect(t.short.length).toBeGreaterThan(5);
    });
  }
  it('지시된 용어가 모두 있다(같은 말 포함)', () => {
    const names = GLOSSARY.flatMap((t) => [t.term, ...t.aliases]);
    for (const n of ['전기', '전필', '전선', '교필', '선필교', '일교', '일선', '트랙', '제1트랙', '제2트랙', '제3트랙', '융합전공 I', '융합전공 II', '심화전공', '부전공', '복수전공', '다전공', '학점이월', '재수강', '계절학기', '상상더학기', '내가그린학기', 'K-MOOC', '외부사이버', '학점교류', '비교과 포인트', '포인트 이월', '소멸', '한성인재인증', '산학협력', '글로벌리더'])
      expect(names, n).toContain(n);
  });
  it('원문에 뜻 문장이 그대로 없는 용어는 학교 확인 필요로 표시한다', () => {
    expect(termById('major-basic')?.unverified).toBe(true);
    expect(termById('free-elective')?.unverified).toBe(true);
    expect(termById('credit-carry')?.unverified).toBeUndefined();
  });
});

describe('용어 찾기와 주소', () => {
  it('같은 말로 찾고 이름이 맞는 것이 먼저', () => {
    expect(filterTerms('선필교')[0].id).toBe('selective-liberal');
    expect(filterTerms('전필').map((t) => t.id)).toContain('major-required');
    expect(filterTerms('')).toHaveLength(GLOSSARY.length);
    expect(filterTerms('없는말없는말')).toEqual([]);
  });
  it('주소 조각은 t-로 시작해 체험 바로가기(#kim)와 겹치지 않는다', () => {
    expect(termAnchor('retake')).toBe('t-retake');
    expect(termHref('retake')).toBe('/glossary#t-retake');
  });
  it('화면 값: 묶음과 근거 줄', () => {
    const v = buildGlossaryView('');
    expect(v.groups.map((g) => g.id)).toEqual(['category', 'program', 'registration', 'sources', 'extracurricular']);
    expect(v.groups.reduce((a, g) => a + g.terms.length, 0)).toBe(GLOSSARY.length);
    expect(v.basis).toContain(`용어 ${GLOSSARY.length}개`);
  });
});
