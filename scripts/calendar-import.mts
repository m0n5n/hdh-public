// 학교 학부학사일정(CSV)을 날짜 데이터(src/data/calendar/haksa-<시작>-<끝>.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/calendar-import.mts                  # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/calendar-import.mts --write          # 파일에 씀
//   node --experimental-strip-types scripts/calendar-import.mts <학사일정.csv> --write
// 기본 CSV는 data-sources/school/학사안내/학사일정_2026_2027.csv다(학교 [학부학사일정] https://www.hansung.ac.kr/hansung/6096/subview.do).
// CSV 머리글: 학년도표시, 시작일, 끝일, 일정, 출처. 같은 줄이 두 번 나오면 한 번만 넣는다.
// 화면이 찾는 신청 기간에는 kind를 붙인다(KINDS). 새 학년도 일정이 나오면 CSV를 바꿔 다시 돌린다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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

/** 일정 이름 → 종류. 화면(트랙 바꾸면?, 지금 할 일)이 가장 가까운 신청 기간을 찾는 데 쓴다 */
export const KINDS: { kind: string; test: RegExp }[] = [
  { kind: 'track-change', test: /^트랙변경 신청$/ },
  { kind: 'track-select', test: /^트랙선택 신청$/ },
  { kind: 'transfer', test: /^일반 전과신청$/ },
  { kind: 'extra-unit', test: /^다전공 신청/ },
  { kind: 'extra-unit-cancel', test: /^다전공 취소신청$/ },
  { kind: 'leave-return', test: /^휴·복학 신청$/ },
  { kind: 'registration', test: /^[1-4]학년 수강신청$/ },
  // 아래는 학사일정 알림(src/lib/calendar/alerts.ts)이 학생에게 해당하는 일정을 고르는 데 쓴다
  { kind: 'freshman-registration', test: /^신입생, 편입생 수강신청$/ },
  { kind: 'drop', test: /^수강신청 포기$/ },
  { kind: 'early-graduation', test: /^조기졸업 신청/ },
  { kind: 'graduation-deferral', test: /학사학위취득 유예신청$/ },
  { kind: 'category-change', test: /이수구분 변경 신청/ },
  { kind: 'seasonal', test: /계절학기.*(개강|종강)$/ },
  // 시험 기간(자격증 시험과 겹치는지 볼 때 쓴다, lib/calendar/certs.ts)
  { kind: 'midterm', test: /^중간고사$/ },
  { kind: 'final', test: /^기말고사/ },
];

export interface CalendarEvent {
  start: string;
  end: string;
  name: string;
  kind?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function buildCalendar(text: string): { events: CalendarEvent[]; years: { from: number; to: number }; source: string; duplicates: number } {
  const [head, ...body] = parseCsv(text);
  const col = (name: string) => {
    const i = head.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`머리글 "${name}"이 없다(학년도표시, 시작일, 끝일, 일정, 출처).`);
    return i;
  };
  const c = { year: col('학년도표시'), start: col('시작일'), end: col('끝일'), name: col('일정'), source: col('출처') };
  const seen = new Set<string>();
  const events: CalendarEvent[] = [];
  let duplicates = 0;
  body.forEach((r, i) => {
    const start = r[c.start].trim();
    const end = r[c.end].trim();
    const name = r[c.name].trim();
    if (!DATE.test(start) || !DATE.test(end) || end < start) throw new Error(`${i + 2}번째 줄: 시작일·끝일은 YYYY-MM-DD이고 끝일이 시작일보다 앞서면 안 된다.`);
    const key = `${start}|${end}|${name}`;
    if (seen.has(key)) {
      duplicates++;
      return;
    }
    seen.add(key);
    const kind = KINDS.find((k) => k.test.test(name))?.kind;
    events.push({ start, end, name, ...(kind ? { kind } : {}) });
  });
  events.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const years = body.map((r) => Number(r[c.year]));
  return { events, years: { from: Math.min(...years), to: Math.max(...years) }, source: body[0]?.[c.source]?.trim() ?? '', duplicates };
}

export function calendarText(cal: ReturnType<typeof buildCalendar>, csvPath: string): string {
  const head = {
    _note: `학교 학부학사일정 ${cal.years.from}~${cal.years.to}학년도(${csvPath})를 scripts/calendar-import.mts로 옮겼다. 손으로 고치지 않는다. kind는 화면이 신청 기간을 찾는 데 쓰는 종류다.`,
    _source: [cal.source],
    years: cal.years,
  };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "events": [\n${cal.events.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`;
}

export const DEFAULT_CSV = 'data-sources/school/학사안내/학사일정_2026_2027.csv';

function main(argv: string[]) {
  const file = argv.find((a) => !a.startsWith('--')) ?? DEFAULT_CSV;
  const root = process.cwd();
  const cal = buildCalendar(readFileSync(join(root, file), 'utf8'));
  const out = `src/data/calendar/haksa-${cal.years.from}-${cal.years.to}.json`;
  console.log(`일정 ${cal.events.length}건(같은 줄 ${cal.duplicates}건은 뺐다), 신청 기간 ${cal.events.filter((e) => e.kind).length}건 → ${out}`);
  for (const k of KINDS) console.log(`  ${k.kind}: ${cal.events.filter((e) => e.kind === k.kind).map((e) => `${e.start}~${e.end}`).join(', ') || '없음'}`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  mkdirSync(join(root, 'src/data/calendar'), { recursive: true });
  writeFileSync(join(root, out), calendarText(cal, file));
  console.log(`썼다: ${out}. 새 파일이면 src/lib/calendar/index.ts의 목록에 더한다.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
