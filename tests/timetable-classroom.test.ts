// 학교 시간표 CSV의 classroom 칸 읽기(scripts/timetable/classroom.mts): 모든 표기 형태와 원자료 전체(읽지 못한 표기 0).
// 시각은 학교 강의시간 안내(2026-1 수강신청 안내 p.10, src/data/rules/class-periods.json)로 사람이 셈한 값이다. 규칙은 docs/timetable-update.md.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import periods from '../src/data/rules/class-periods.json';
import { parseClassroom, parseToken } from '../scripts/timetable/classroom.mjs';

const table = periods;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** "탐구관307 월5M~6M" → ["월 13:30-14:45", …] */
const times = (raw: string) => parseClassroom(table, raw).meetings.map((m) => `${'월화수목금토'[m.day]} ${hm(m.start)}-${hm(m.end)}`);

describe('월 · 수 · 목 75분 칸(단위 3개 = 한 칸)', () => {
  it('칸 경계에 맞는 표기', () => {
    expect(times('상상관503 월1~2')).toEqual(['월 09:00-10:15']);
    expect(times('상상관707 월2M~3M')).toEqual(['월 10:30-11:45']);
    expect(times('탐구관404 수4~5')).toEqual(['수 12:00-13:15']);
    expect(times('상상관505 수5M~6M')).toEqual(['수 13:30-14:45']);
    expect(times('상상관503 수7~8')).toEqual(['수 15:00-16:15']);
    expect(times('공학관305 수8M~9M')).toEqual(['수 16:30-17:45']);
    expect(times('탐구관307 목10~11')).toEqual(['목 18:00-19:15']);
    expect(times('상상관502 목11M~12M')).toEqual(['목 19:25-20:40']);
    expect(times('상상관406 목13~14')).toEqual(['목 20:45-22:00']);
  });

  it('두 칸 이상 이어진 표기', () => {
    expect(times('상상관503 수1~3M')).toEqual(['수 09:00-11:45']);
    expect(times('탐구관501 목2M~5')).toEqual(['목 10:30-13:15']);
    expect(times('공학관411 수4~9M')).toEqual(['수 12:00-17:45']);
    expect(times('탐구관505 수11M~14')).toEqual(['수 19:25-22:00']);
    expect(times('상상관504 월10~12M')).toEqual(['월 18:00-20:40']);
  });

  it('75분 칸 경계가 아니고 50분 교시 경계면 50분 교시로 읽는다(onGrid false)', () => {
    expect(times('낙산관103 수7~8M')).toEqual(['수 15:00-16:50']);
    expect(times('상상관406 월5~7M')).toEqual(['월 13:00-15:50']);
    expect(times('상상관608 월10~10M')).toEqual(['월 18:00-18:50']);
    expect(parseToken(table, '수7~8M', '낙산관103')?.onGrid).toBe(false);
    expect(parseToken(table, '수7~8', '낙산관103')?.onGrid).toBe(true);
  });

  it('둘 다 아니면 75분 칸 안의 25분 단위로 읽는다', () => {
    expect(times('상상관406 목10M~13')).toEqual(['목 18:25-21:10']);
  });
});

describe('화 · 금 50분 교시(단위 2개 = 한 교시)', () => {
  it('교시 표기', () => {
    expect(times('상상관503 화10~12M')).toEqual(['화 18:00-20:40']);
    expect(times('상상관204 금5~7M')).toEqual(['금 13:00-15:50']);
    expect(times('상상관304 화8~9M')).toEqual(['화 16:00-17:50']);
    expect(times('공학관309 화12~13M')).toEqual(['화 19:50-21:35']);
    expect(times('상상파크 AI실습실 화4~4M')).toEqual(['화 12:00-12:50']);
    expect(parseToken(table, '금5~7M', '')?.onGrid).toBe(true);
  });

  it('교시 경계가 아닌 표기도 25분 단위로 읽는다(onGrid false)', () => {
    expect(times('창의관101 금5~6')).toEqual(['금 13:00-14:25']);
    expect(times('창의관101 금6M~7M')).toEqual(['금 14:25-15:50']);
    expect(parseToken(table, '금5~6', '')?.onGrid).toBe(false);
  });
});

describe('토요일 · 0교시(학교 표에 없음, 확인 필요)', () => {
  it('토요일은 화 · 금 50분 교시로, 0교시는 08:00~08:50으로 본다', () => {
    expect(times('상상관607 토7~8M')).toEqual(['토 15:00-16:50']);
    expect(times('공학관102 토4~6M')).toEqual(['토 12:00-14:50']);
    expect(times('공학관215 토0~2M')).toEqual(['토 08:00-10:50']);
    expect(parseToken(table, '토7~8M', '')?.onGrid).toBe(false);
  });
});

describe('강의실 · 온라인 · 사이버 · 여러 요일', () => {
  it('"강의실 요일교시,요일교시": 쉼표로 여러 요일, 강의실 이름에 띄어쓰기가 있어도 된다', () => {
    const r = parseClassroom(table, '탐구관307 월5M~6M,수4~5');
    expect(r.rooms).toEqual(['탐구관307']);
    expect(r.meetings.map((m) => [m.day, m.raw, m.room])).toEqual([
      [0, '월5M~6M', '탐구관307'],
      [2, '수4~5', '탐구관307'],
    ]);
    expect(times('상상파크 AI실습실 화4~4M,금5~6M')).toEqual(['화 12:00-12:50', '금 13:00-14:50']);
    expect(parseClassroom(table, '상상파크 AI실습실 목1~3M').rooms).toEqual(['상상파크 AI실습실']);
    expect(times('탐구관307  금9~11M')).toEqual(['금 17:00-19:45']);
  });

  it('"온라인강좌 1.5시간 / 강의실 요일교시": 온라인 시간은 따로, 칸에는 대면 시간만', () => {
    const r = parseClassroom(table, '온라인강좌 1.5시간 / 상상관503 수7~8');
    expect(r.onlineHours).toBe(1.5);
    expect(times('온라인강좌 1.5시간 / 상상관503 수7~8')).toEqual(['수 15:00-16:15']);
    expect(parseClassroom(table, '온라인강좌 3시간')).toEqual({ meetings: [], rooms: [], onlineHours: 3, cyber: false, failed: [] });
  });

  it('"사이버"와 빈 칸은 시간 정보 없음', () => {
    expect(parseClassroom(table, '사이버')).toEqual({ meetings: [], rooms: [], onlineHours: null, cyber: true, failed: [] });
    expect(parseClassroom(table, '')).toEqual({ meetings: [], rooms: [], onlineHours: null, cyber: false, failed: [] });
  });

  it('읽지 못하는 표기는 failed로 모은다(지어내지 않는다)', () => {
    expect(parseClassroom(table, '어딘가 일5~6').failed).toEqual(['어딘가 일5~6']);
    expect(parseClassroom(table, '월5~6').failed).toEqual(['월5~6']);
    expect(parseClassroom(table, '공학관101 수14M~15').failed).toHaveLength(1);
  });
});

describe('원자료 전체(data-sources/school/시간표/hdh_timetable_2026-1_2026-2.csv)', () => {
  const text = readFileSync(new URL('../data-sources/school/시간표/hdh_timetable_2026-1_2026-2.csv', import.meta.url), 'utf8').replace(/^﻿/, '');
  const [head, ...lines] = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const at = head.split(',').indexOf('classroom');
  // classroom 칸에는 쉼표가 있어 따옴표로 싸여 있을 수 있다
  const cells = (line: string) => {
    const out: string[] = [];
    let cell = '';
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') q = false;
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') {
        out.push(cell);
        cell = '';
      }
      else cell += ch;
    }
    out.push(cell);
    return out;
  };
  const rooms = lines.map((l) => cells(l)[at]);

  it('모든 줄을 읽는다(읽지 못한 표기 0), 시간이 있는 줄은 시작 < 끝이고 09:00 이전은 토요일 0교시뿐', () => {
    expect(rooms.length).toBe(5855);
    const parsed = rooms.map((r) => parseClassroom(table, r));
    expect(parsed.flatMap((p) => p.failed)).toEqual([]);
    for (const p of parsed)
      for (const m of p.meetings) {
        expect(m.start).toBeLessThan(m.end);
        expect(m.end).toBeLessThanOrEqual(22 * 60 + 30);
        if (m.start < 540) expect(m.day).toBe(5);
      }
    expect(parsed.filter((p) => p.meetings.length > 0).length).toBeGreaterThan(5600);
  });
});
