import { describe, expect, it } from 'vitest';
import en from '../src/content/lang/en.json';
import vi from '../src/content/lang/vi.json';
import { ko } from '../src/content/ko';
import { simple } from '../src/content/simple';
import { keyOf, translate } from '../src/lib/i18n';

// D-091: 낱말표 번역. 숫자는 계산 결과 그대로여야 한다
const spots = (s: string) => [...new Set([...s.matchAll(/\{(\d+)m?\}/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);

describe('낱말표', () => {
  it('영어와 베트남어의 열쇠가 같다', () => {
    expect(Object.keys(vi)).toEqual(Object.keys(en));
  });

  it.each([['en', en], ['vi', vi]] as const)('%s: 열쇠는 숫자를 #로 바꾼 꼴이고, 값은 숫자를 하나도 빠뜨리지 않는다', (_, dict) => {
    for (const [key, value] of Object.entries(dict)) {
      expect(keyOf(key), key).toBe(key);
      expect(value.trim(), key).not.toBe('');
      expect(spots(value), key).toEqual(Array.from({ length: key.split('#').length - 1 }, (_x, i) => i + 1));
      // 숫자를 값에 직접 적지 않는다(요일 T2~T7은 베트남어 표기)
      if (!/^[월화수목금토]$/.test(key)) expect(value.replace(/\{\d+m?\}/g, ''), key).not.toMatch(/\d/);
    }
  });
});

describe('translate', () => {
  it('남은 학점과 졸업 시기의 숫자를 그대로 옮긴다', () => {
    expect(translate(simple.requirements.left(51), en)).toBe('51 credits left to graduate');
    expect(translate(simple.requirements.left(51), vi)).toBe('Còn 51 tín chỉ để tốt nghiệp');
    expect(translate('2028년 8월 졸업', en)).toBe('Graduate Aug 2028');
    expect(translate('2028년 8월 졸업', vi)).toBe('Tốt nghiệp tháng 8/2028');
    expect(translate(simple.road.puzzle(8, 7), en)).toBe('7 of 8 pieces done');
  });

  it('유학생 안내(D-090)가 두 언어로 나온다', () => {
    const t = ko.requirementsScreen.international;
    for (const dict of [en, vi]) for (const s of [t.title, t.topik(4), t.topikNote(2012), t.deferral, t.topikLink, t.deferralLink, t.checked('2026-11-27')]) expect(translate(s, dict)).not.toMatch(/[가-힣]/);
  });

  it('표에 없는 글은 그대로, 이은 글은 아는 조각만 바꾼다. 앞뒤 빈칸을 지킨다', () => {
    expect(translate('국제금융론', en)).toBe('국제금융론');
    expect(translate('국제금융론 · 3학점', en)).toBe('국제금융론 · 3 credits');
    expect(translate(' 이번 학기 ', en)).toBe(' This semester ');
    expect(translate('GPA 4.0', en)).toBe('GPA 4.0');
    expect(translate('toString', en)).toBe('toString');
  });
});
