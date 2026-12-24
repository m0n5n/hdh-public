// SW연계전공(Y060)의 AI·SW 과목. 이 과목을 들은 학생의 성적표에서 학점이 빠지지 않아야 한다.
// 성적표는 가상 학생 송바름의 글(tests/transcript/song-tab.txt)에서 일반선택 한 과목만 바꾼 것이다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildStudent, type Profile } from '../src/lib/entry/build-student';
import { checkTotals, parseTranscript, unknownCourses } from '../src/lib/entry/parse-transcript';
import { assess } from '../src/lib/engine';
import { cur } from './fixtures';

const TAB = readFileSync(new URL('./transcript/song-tab.txt', import.meta.url), 'utf8');
const FREE_ROW = '일선\t글로벌 비즈니스 마인드\tCTS0002\t3\tB0';
const PROFILE: Profile = {
  displayName: '가상 학생',
  admissionYear: 2021,
  affiliation: '사회과학부',
  college: null,
  program: 'convergence-1',
  slots: { primary: 'track-sclscn-5290', secondary: 'track-biz-econ' },
};

type Row = { code: string; name: string; isu: string; hakjum: string };
const timetable = JSON.parse(readFileSync(new URL('../data-sources/school/시간표/hdh_timetable_2025_2026.json', import.meta.url), 'utf8')) as { rows: Record<string, Row[]> };
const opened = Object.entries(timetable.rows)
  .filter(([key]) => key.endsWith('|Y060'))
  .flatMap(([key, rows]) => rows.map((r) => ({ ...r, term: `${key.slice(0, 4)}-${key.slice(4, 5)}` })));

describe('SW연계전공 과목', () => {
  it('시간표에 열린 12과목이 모두 사전에 있고 이름·학점·학기가 같다', () => {
    expect(new Set(opened.map((r) => r.code)).size).toBe(12);
    for (const r of opened) {
      const c = cur.catalog.get(r.code);
      expect(c, r.code).toMatchObject({ name: r.name, credits: Number(r.hakjum), liberalArts: false });
      expect(c!.offered, r.code).toContain(Number(r.term.slice(5)));
    }
  });

  it('2026학년도에 열리지 않은 과목만 옛 과목이다', () => {
    const now = new Set(opened.filter((r) => r.term.startsWith('2026')).map((r) => r.code));
    for (const code of new Set(opened.map((r) => r.code))) expect(cur.catalog.get(code)!.retired, code).toBe(!now.has(code));
  });

  it('성적표에 있으면 따로 누르지 않아도 일반선택 3학점으로 센다', () => {
    expect(TAB).toContain(FREE_ROW);
    const before = assess(buildStudent(parseTranscript(TAB), PROFILE), cur).report;
    for (const code of new Set(opened.map((r) => r.code))) {
      const parsed = parseTranscript(TAB.replace(FREE_ROW, `일선\t${cur.catalog.get(code)!.name}\t${code}\t3\tB0`));
      expect(unknownCourses(parsed, (c) => cur.catalog.has(c)), code).toEqual([]);
      expect(checkTotals(parsed).overall.status, code).toBe('match');
      const { report } = assess(buildStudent(parsed, PROFILE), cur);
      expect(report.issues.filter((i) => i.kind === 'unknown-course'), code).toEqual([]);
      expect([report.total.earned, report.remaining.credits], code).toEqual([80, before.remaining.credits]);
    }
  });
});
