// 학사일정표(CSV · 복사한 표) → 날짜 데이터. 변환 명령(scripts/calendar-import.mts)과 운영 대시보드의 자료 관리가 같은 규칙을 쓴다.
// 다른 소스 파일은 표 읽기(center/csv.ts)만 가져온다(Node가 바로 실행하는 변환 명령에서도 쓴다).
import { parseCsv } from '../center/csv.ts';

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

export interface TableEvent {
  start: string;
  end: string;
  name: string;
  kind?: string;
}

export interface CalendarTable {
  events: TableEvent[];
  years: { from: number; to: number };
  source: string;
  /** 똑같은 줄이라 뺀 수 */
  duplicates: number;
  /** 고칠 곳. 비어 있지 않으면 쓰지 않는다 */
  errors: string[];
}

/** 2027.3.2 · 2027/03/02 · 2027-3-2 → 2027-03-02. 없는 날짜면 null */
export function dateOf(text: string): string | null {
  const m = /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?(\s*\(.*\))?$/.exec(text.trim());
  if (!m) return null;
  const ymd = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const d = new Date(`${ymd}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== ymd ? null : ymd;
}

export const CALENDAR_HEADERS = ['시작일', '끝일', '일정'];

/** 표 → 일정. 머리글 시작일 · 끝일 · 일정이 있으면 되고, 학년도표시와 출처는 없어도 된다(없으면 시작일의 해) */
export function readCalendar(table: string[][]): CalendarTable {
  const [head = [], ...body] = table;
  const at = (name: string) => head.findIndex((h) => h.trim() === name);
  const missing = CALENDAR_HEADERS.filter((h) => at(h) < 0);
  const empty = { events: [], years: { from: 0, to: 0 }, source: '', duplicates: 0 };
  if (missing.length > 0) return { ...empty, errors: [`머리글이 빠졌어요: ${missing.join(', ')}`] };
  const cell = (r: string[], name: string) => (at(name) < 0 ? '' : (r[at(name)] ?? '').trim());
  const seen = new Set<string>();
  const events: TableEvent[] = [];
  const years: number[] = [];
  const errors: string[] = [];
  let duplicates = 0;
  body.forEach((r, i) => {
    const where = `${i + 2}번째 줄`;
    const name = cell(r, '일정');
    const start = dateOf(cell(r, '시작일'));
    const end = cell(r, '끝일') === '' ? start : dateOf(cell(r, '끝일'));
    if (!name) errors.push(`${where}: 일정 칸이 비었어요.`);
    if (!start) errors.push(`${where}: 시작일은 2027-03-02처럼 적어요("${cell(r, '시작일')}").`);
    if (!end) {
      if (start) errors.push(`${where}: 끝일은 2027-03-02처럼 적어요("${cell(r, '끝일')}").`);
    } else if (start && end < start) errors.push(`${where}: 끝일이 시작일보다 앞서요.`);
    if (!name || !start || !end || end < start) return;
    years.push(Number(cell(r, '학년도표시')) || Number(start.slice(0, 4)));
    const key = `${start}|${end}|${name}`;
    if (seen.has(key)) {
      duplicates++;
      return;
    }
    seen.add(key);
    const kind = KINDS.find((k) => k.test.test(name))?.kind;
    events.push({ start, end, name, ...(kind ? { kind } : {}) });
  });
  if (body.length === 0) errors.push('일정이 한 줄도 없어요.');
  events.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return { events, years: years.length > 0 ? { from: Math.min(...years), to: Math.max(...years) } : empty.years, source: body[0] ? cell(body[0], '출처') : '', duplicates, errors };
}

/** 명령(scripts/calendar-import.mts)이 쓴다: 고칠 곳이 있으면 첫 줄을 알려 주며 멈춘다 */
export function buildCalendar(text: string): CalendarTable {
  const r = readCalendar(parseCsv(text));
  if (r.errors.length > 0) throw new Error(r.errors[0]);
  return r;
}

/** 학년도 묶음 → 저장소 파일 글(한 일정 한 줄) */
export function calendarFileText(head: { _note: string; _source: string[]; years: { from: number; to: number } }, events: readonly TableEvent[]): string {
  const { _note, _source, years } = head;
  return `${JSON.stringify({ _note, _source, years }, null, 2).replace(/\n}$/, '')},\n  "events": [\n${events.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`;
}

export function calendarText(cal: Pick<CalendarTable, 'events' | 'years' | 'source'>, csvPath: string): string {
  return calendarFileText(
    {
      _note: `학교 학부학사일정 ${cal.years.from}~${cal.years.to}학년도(${csvPath})를 scripts/calendar-import.mts로 옮겼다. 손으로 고치지 않는다. kind는 화면이 신청 기간을 찾는 데 쓰는 종류다.`,
      _source: [cal.source],
      years: cal.years,
    },
    cal.events,
  );
}
