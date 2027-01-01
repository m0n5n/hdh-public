import { describe, expect, it } from 'vitest';
import en from '../src/content/lang/en.json';
import vi from '../src/content/lang/vi.json';
import { build } from '../src/content/build';
import { ko } from '../src/content/ko';
import { professors } from '../src/content/professors';
import { records } from '../src/content/records';
import { simple } from '../src/content/simple';
import { vacation } from '../src/content/vacation';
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

it.each([['en', en], ['vi', vi]] as const)('%s: 이름 자리(@)를 값에서 하나도 빠뜨리지 않는다', (_, dict) => {
  for (const [key, value] of Object.entries(dict)) {
    const names = [...new Set([...value.matchAll(/\{([a-e])\}/g)].map((m) => m[1]))].sort();
    expect(names, key).toEqual(Array.from({ length: key.split('@').length - 1 }, (_x, i) => 'abcde'[i]));
  }
});

describe('로드맵 화면(D-092)', () => {
  const need = ko.roadmapBoard.need;
  const next = ko.roadmapBoard.next;
  // 성적표를 직접 넣은 3학년 2학기 학생의 화면에서 한국어로 남아 있던 글
  const seen = [
    need.done,
    need.overLiberal(need.short(3), 8),
    records.liberal.left(2, 3, ['사회', '자연', '예체'], 1),
    records.liberal.left(2, 4, ['사회', '예체'], 2),
    ko.roadmapBoard.extraYear,
    `아직 졸업요건이 비어요 · ${ko.checkPanel.reason.liberalAreas(1)}`,
    ko.roadmapReview.graduation.act,
    next.more(2),
    vacation.lead(4),
    vacation.help,
    records.claim.note(4),
    records.claim.calendar,
    records.claim.undo,
    records.liberal.count(2, 3),
    records.liberal.needAreas(1),
    records.liberal.state.empty,
    records.liberal.more,
    build.tray.title('5학년 1학기'),
    build.tray.slotLine(1),
    build.term.empty,
    build.term.pick,
    records.closed.state,
    ko.roadmapBoard.yearDone,
    ko.roadmapBoard.overCredits(21, 18),
    ko.roadmapBoard.leave(4),
    professors.shift.label,
    professors.shift.day,
    professors.shift.night,
  ];
  it.each([['en', en], ['vi', vi]] as const)('%s: 안내 글에 한국어가 남지 않는다', (_, dict) => {
    for (const s of seen) expect(translate(s, dict), s).not.toMatch(/[가-힣]/);
  });

  it('이름이 낀 문장은 이름만 한국어로 두고, 조사는 받침과 상관없이 맞춘다', () => {
    expect(translate('융합보안학과로 바꾸면', en)).toBe('If you change to 융합보안학과');
    expect(translate('금융·데이터분석트랙으로 바꾸면', en)).toBe('If you change to 금융·데이터분석트랙');
    expect(translate('국제금융론 필수 목표, 금융·데이터분석트랙 전공필수, 3학점', en)).toBe('국제금융론, required, goal, 금융·데이터분석트랙 major required, 3 credits');
    expect(translate('재정학, 수 13:30', vi)).toBe('재정학, T4 13:30');
    // 이름 안의 숫자는 자리를 밀지 않는다
    expect(translate('경제원론1, 4학년 1학기에 넣기', en)).toBe('Add 경제원론1 to year 4, sem 1');
    // 과목 이름에 든 낱말은 바꾸지 않는다
    expect(translate('이름에 "데이터"', en)).toBe('"데이터" in the name');
    // 비슷하게 끝나는 다른 문장은 그대로 둔다
    for (const s of ['트랙 선택 도우미', '통계학의 기초', '한 학기 더']) expect(translate(s, en)).toBe(s);
  });

  it('영어는 하나일 때 단수로 쓴다', () => {
    expect(translate('1학점', en)).toBe('1 credit');
    expect(translate('21학점', en)).toBe('21 credits');
    expect(translate('활동 1개 펼치기', en)).toBe('Expand 1 activity');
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
