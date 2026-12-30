// 학교 시간표 원자료(CSV) → 시간표 짜 보기(AF-6) 자료(src/data/timetable/<학기>.json). 새 학기 시간표를 넣는 순서는 docs/timetable-update.md.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/timetable/build.mts            # 바뀔 내용(학기별 과목 수 · 시간 정보 비율 · 읽지 못한 표기)만 보여 줌
//   node --experimental-strip-types scripts/timetable/build.mts --write    # CSV에 든 학기마다 파일에 씀
//   node --experimental-strip-types scripts/timetable/build.mts --csv <새 CSV> --collected 2027-02-10 --write
// 기본 CSV는 data-sources/school/시간표/hdh_timetable_2026-1_2026-2.csv(학교 시간표 조회, 교수 이름 없음), 받은 날은 2026-12-04.
// classroom 칸("탐구관307 월5M~6M,수4~5")은 scripts/timetable/classroom.mts가 요일 · 시각으로 바꾼다. 강의실 · 교수 이름은 자료에 넣지 않는다.
// 같은 과목코드가 여러 개설 단위에 있으면 하나로 합치고, 분반(bunban)은 겹치지 않게 모은다. 읽지 못한 표기가 있으면 쓰지 않고 멈춘다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { classHours, parseClassroom, type PeriodTable } from './classroom.mts';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const args = process.argv.slice(2);
const opt = (name: string, fallback: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
};
const write = args.includes('--write');
const csvPath = opt('--csv', 'data-sources/school/시간표/hdh_timetable_2026-1_2026-2.csv');
const collected = opt('--collected', '2026-12-04');
const table = JSON.parse(readFileSync('src/data/rules/class-periods.json', 'utf8')) as PeriodTable;
const rows = parseCsv(readFileSync(csvPath, 'utf8'));
const head = rows[0];
const col = (name: string) => {
  const i = head.indexOf(name);
  if (i < 0) throw new Error(`CSV에 ${name} 칸이 없어요`);
  return i;
};
const [cTerm, cCode, cName, cCat, cCredits, cDayNight, cSection, cYear, cRoom, cMode] = ['term', 'kwamokcode', 'kwamokname', 'isugubun', 'hakjum', 'juya', 'bunban', 'haknean', 'classroom', 'kwamok_gubun'].map(col);

interface Meeting {
  day: number;
  start: number;
  end: number;
}
interface Out {
  code: string;
  name: string;
  category: string;
  credits: number;
  year: number | null;
  dayNight: string;
  mode: string;
  sectionCount: number;
  sections: { id: string; meetings: Meeting[] }[];
}
const byTerm = new Map<string, Map<string, Out & { seen: Set<string>; dn: Set<string> }>>();
const failed: string[] = [];
let offGrid = 0;
/** 과목코드 → 이수 학년. 행 · 학기마다 다르면 가장 낮은 학년, "전학년"뿐이면 넣지 않는다(자동 배치의 권장 조건, src/lib/curriculum/course-year.ts) */
const years = new Map<string, number>();
/** 과목코드 → 분반마다의 "대면 시간/온라인 시간"(주당, 학교 시간표 표기 그대로) */
const hours = new Map<string, string[]>();
for (const r of rows.slice(1)) {
  const term = r[cTerm].trim();
  const code = r[cCode].trim();
  if (!term || !code) continue;
  const courses = byTerm.get(term) ?? new Map();
  byTerm.set(term, courses);
  const haknean = Number(r[cYear]);
  if (haknean >= 1 && haknean <= 4) years.set(code, Math.min(years.get(code) ?? 4, haknean));
  const info = parseClassroom(table, r[cRoom] ?? '');
  failed.push(...info.failed.map((f) => `${term} ${code} ${r[cSection]}: ${f}`));
  offGrid += info.meetings.filter((m) => !m.onGrid).length;
  const c = courses.get(code) ?? {
    code,
    name: r[cName].trim(),
    category: r[cCat].trim(),
    credits: Number(r[cCredits]) || 0,
    year: Number(r[cYear]) || null,
    dayNight: '',
    mode: r[cMode].trim(),
    sectionCount: 0,
    sections: [],
    seen: new Set<string>(),
    dn: new Set<string>(),
  };
  courses.set(code, c);
  if (r[cDayNight].trim()) c.dn.add(r[cDayNight].trim());
  const id = r[cSection].trim() || String(c.seen.size + 1);
  if (c.seen.has(id)) continue; // 다른 개설 단위에 같은 분반이 또 있음
  c.seen.add(id);
  c.sectionCount += 1;
  const face = classHours(info.meetings);
  // 온라인 100%인데 시간이 없으면("사이버") 시간을 지어내지 않고 온라인이라는 것만 남긴다
  const online = info.onlineHours ?? (r[cMode].trim() === '온라인100%' && face === 0 ? '?' : 0);
  if (face > 0 || online !== 0) hours.set(code, [...(hours.get(code) ?? []), `${face}/${online}`]);
  if (info.meetings.length > 0) c.sections.push({ id, meetings: info.meetings.map(({ day, start, end }) => ({ day, start, end })) });
}

if (failed.length > 0) {
  console.error(`읽지 못한 classroom 표기 ${failed.length}개(scripts/timetable/classroom.mts에 규칙을 더해요):\n${failed.slice(0, 20).join('\n')}`);
  process.exit(1);
}
console.log(`학교 칸 경계에 그대로 맞지 않는 수업 ${offGrid}개(규칙대로 시각을 정함, docs/timetable-update.md)`);
for (const [term, courses] of [...byTerm].sort()) {
  const list: Out[] = [...courses.values()]
    .map((c) => {
      const { seen, dn, ...rest } = c;
      void seen;
      return { ...rest, dayNight: ['주', '야'].filter((x) => dn.has(x)).join('/') || [...dn].join('/') };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
  const timed = list.filter((c) => c.sections.length > 0).length;
  const out = {
    _source: `https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp (시간표 및 수업계획서조회, ${csvPath}). 교수 이름 · 강의실 없음`,
    _note: 'scripts/timetable/build.mts로 만든다. 손으로 고치지 않는다. 다음 해 같은 학기 시간표가 나오기 전까지 "지난해 같은 학기 기준 예상"으로 쓴다(docs/timetable-update.md)',
    term,
    collected,
    timedCourses: timed,
    courses: list,
  };
  console.log(`${term}: 과목 ${list.length}개, 시간 정보 있는 과목 ${timed}개(${list.length ? Math.round((timed / list.length) * 100) : 0}%)`);
  if (write) {
    mkdirSync('src/data/timetable', { recursive: true });
    const path = join('src/data/timetable', `${term}.json`);
    writeFileSync(path, JSON.stringify(out, null, 0).replace(/\},\{"code"/g, '},\n{"code"') + '\n');
    console.log(`${path}에 썼어요`);
  }
}
{
  const path = join('src/data/timetable', 'years.json');
  const byYear = [1, 2, 3, 4].map((y) => `${y}학년 ${[...years.values()].filter((v) => v === y).length}`).join(', ');
  console.log(`이수 학년이 있는 과목 ${years.size}개(${byYear})`);
  if (write) {
    const out = {
      _source: `https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp (시간표 및 수업계획서조회의 이수 학년, ${csvPath})`,
      _note: 'scripts/timetable/build.mts로 만든다. 손으로 고치지 않는다. 수강 제한이 아니라 권장으로만 쓴다. 분반 · 학기마다 다르면 가장 낮은 학년, 전학년뿐인 과목은 없다',
      terms: [...byTerm.keys()].sort(),
      collected,
      years: Object.fromEntries([...years].sort(([a], [b]) => a.localeCompare(b))),
    };
    writeFileSync(path, JSON.stringify(out) + '\n');
    console.log(`${path}에 썼어요`);
  }
}
{
  // 분반마다 다르면 가장 많은 분반의 값(같으면 대면이 긴 쪽)을 쓰고 vary에 남긴다. 같은 시간인 과목끼리 묶어 파일을 작게 한다
  const kinds = new Map<string, string[]>();
  const vary: string[] = [];
  for (const [code, list] of [...hours].sort(([a], [b]) => a.localeCompare(b))) {
    const count = new Map<string, number>();
    for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
    const [best] = [...count].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
    kinds.set(best, [...(kinds.get(best) ?? []), code]);
    if (count.size > 1) vary.push(code);
  }
  const path = join('src/data/timetable', 'hours.json');
  console.log(`대면 · 온라인 시간이 있는 과목 ${[...kinds.values()].flat().length}개, 분반마다 다른 과목 ${vary.length}개`);
  if (write) {
    const out = {
      _source: `https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp (시간표 및 수업계획서조회의 강의실 칸 "온라인강좌 n시간"과 교시, ${csvPath})`,
      _note: 'scripts/timetable/build.mts로 만든다. 손으로 고치지 않는다. 열쇠는 "주당 대면 시간/온라인 시간"(교시 1시간 = 50분), ?는 온라인 100%인데 시간이 적혀 있지 않은 과목. vary는 분반마다 달라 가장 많은 분반의 값을 쓴 과목',
      terms: [...byTerm.keys()].sort(),
      collected,
      kinds: Object.fromEntries([...kinds].sort(([a], [b]) => a.localeCompare(b))),
      vary,
    };
    writeFileSync(path, JSON.stringify(out) + '\n');
    console.log(`${path}에 썼어요`);
  }
}
