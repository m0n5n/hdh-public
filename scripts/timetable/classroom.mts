// 학교 시간표 CSV의 classroom 칸 → 강의실과 요일 · 시각 목록. 시간표 짜 보기(AF-6) 자료를 만들 때 쓴다(scripts/timetable/build.mts).
// 규칙은 docs/timetable-update.md "교시 표기 읽는 법". 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
//
// 표기 예: "탐구관307 월5M~6M,수4~5", "온라인강좌 1.5시간 / 상상관503 수7~8", "사이버", "상상파크 AI실습실 화4~4M,금5~6M"
// 교시 칸: 학교 강의시간 안내(2026-1 수강신청 안내 p.10)의 단위 "1, 1M, 2, 2M, …, 14, 14M"을 차례로 0, 1, 2, 3, …으로 센다.
// - 월 · 수 · 목(75분): 한 수업 칸이 단위 3개다. 칸 j(0부터)는 단위 3j ~ 3j+2이고, 단위 하나는 칸 시작에서 25분씩.
//   예: 월2M~3M = 단위 3~5 = 둘째 칸 10:30~11:45, 수4~5 = 단위 6~8 = 셋째 칸 12:00~13:15.
// - 화 · 금(50분): 한 교시가 단위 2개다(k, kM). 화10~12M = 10~12교시 18:00~20:40.
// - 월 · 수 · 목인데 75분 칸 경계가 아니고 50분 교시 경계(k ~ jM)이면 50분 교시로 읽는다(예: 수7~8M = 15:00~16:50).
// - 둘 다 아니면 75분 칸의 25분 단위로 읽는다(예: 목10M~13 = 18:25~21:10).
// - 토: 학교 표에 없다. 화 · 금(50분) 교시와 같다고 본다(확인 필요). 0교시는 1교시 한 시간 앞 50분(08:00~08:50, 확인 필요).
// 학교 칸 경계에 그대로 맞는 표기만 onGrid: true다.

export interface PeriodSlot {
  start: string;
  end: string;
}
export interface PeriodTable {
  /** 월 · 수 · 목 75분 칸 */
  long: { days: number[]; slots: PeriodSlot[] };
  /** 화 · 금 50분 교시 */
  short: { days: number[]; slots: PeriodSlot[] };
}
export interface ClassMeeting {
  /** 0 = 월 … 5 = 토 */
  day: number;
  /** 하루의 분(09:00 = 540) */
  start: number;
  end: number;
  room: string;
  /** 원래 표기(예: "월5M~6M") */
  raw: string;
  /** 학교 강의시간 칸 경계와 맞는지 */
  onGrid: boolean;
}
export interface ClassroomInfo {
  meetings: ClassMeeting[];
  rooms: string[];
  /** "온라인강좌 1.5시간"의 시간(없으면 null) */
  onlineHours: number | null;
  /** "사이버"(시간 없음) */
  cyber: boolean;
  /** 읽지 못한 조각(없어야 한다) */
  failed: string[];
}

const DAYS = ['월', '화', '수', '목', '금', '토'];
const SATURDAY = 5;
const UNIT = 25;
const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const TOKEN = /^([월화수목금토])(\d{1,2})(M?)(?:~(\d{1,2})(M?))?$/;
const ONLINE = /^온라인강좌\s*(\d+(?:\.\d+)?)\s*시간$/;

/** "5" → 8, "5M" → 9 */
const unitOf = (n: string, m: string) => (Number(n) - 1) * 2 + (m ? 1 : 0);

/** 단위 i의 시작 · 끝(분). long이면 75분 칸(단위 3개), 아니면 50분 교시(단위 2개). 표 밖이면 null */
function unitTime(table: PeriodTable, long: boolean, i: number): { start: number; end: number } | null {
  const per = long ? 3 : 2;
  const slots = long ? table.long.slots : table.short.slots;
  // 0교시(단위 -2, -1): 학교 표에 없다. 1교시 한 시간 앞 50분으로 본다(확인 필요)
  if (i < 0) {
    if (long || i < -2) return null;
    const start = toMin(slots[0].start) - 60 + (i + 2) * UNIT;
    return { start, end: i === -1 ? start + 50 - UNIT : start + UNIT };
  }
  const slot = slots[Math.floor(i / per)];
  if (!slot) return null;
  const r = i % per;
  const start = toMin(slot.start) + r * UNIT;
  return { start, end: r === per - 1 ? toMin(slot.end) : start + UNIT };
}

/** "월5M~6M" 한 조각 → 수업 하나. 읽지 못하면 null */
export function parseToken(table: PeriodTable, token: string, room: string): ClassMeeting | null {
  const m = TOKEN.exec(token);
  if (!m) return null;
  const day = DAYS.indexOf(m[1]);
  const s = unitOf(m[2], m[3]);
  const e = m[4] ? unitOf(m[4], m[5]) : s;
  if (e < s) return null;
  const longDay = table.long.days.includes(day);
  const onLong = longDay && s >= 0 && s % 3 === 0 && e % 3 === 2;
  const onShort = s % 2 === 0 && e % 2 === 1;
  // 월 · 수 · 목은 75분 칸으로 읽는다. 75분 칸 경계에 맞지 않고 50분 교시 경계에 맞으면 50분 교시로 읽는다(예: 수7~8M = 15:00~16:50).
  // 토요일은 학교 표에 없어 화 · 금 50분 교시로 본다(확인 필요)
  const long = longDay && (onLong || !onShort);
  const a = unitTime(table, long, s);
  const b = unitTime(table, long, e);
  if (!a || !b) return null;
  const onGrid = s >= 0 && (long ? onLong : onShort && !longDay && day !== SATURDAY);
  return { day, start: a.start, end: b.end, room, raw: token, onGrid };
}

/** 학교가 세는 대면 수업 시간(주당): 25분 단위 둘이 1시간이다("화10~12M" = 3시간, "월5M~6M" 75분 = 1.5시간). "온라인강좌 1.5시간"과 같은 셈이라 둘을 나란히 적을 수 있다 */
export function classHours(meetings: readonly Pick<ClassMeeting, 'raw'>[]): number {
  return meetings.reduce((sum, { raw }) => {
    const m = TOKEN.exec(raw);
    if (!m) return sum;
    const s = unitOf(m[2], m[3]);
    return sum + ((m[4] ? unitOf(m[4], m[5]) : s) - s + 1) / 2;
  }, 0);
}

/** classroom 칸 하나 → 강의실 · 요일 · 시각 */
export function parseClassroom(table: PeriodTable, raw: string): ClassroomInfo {
  const out: ClassroomInfo = { meetings: [], rooms: [], onlineHours: null, cyber: false, failed: [] };
  for (const piece of raw.split('/')) {
    const part = piece.replace(/\s+/g, ' ').trim();
    if (!part) continue;
    const online = ONLINE.exec(part);
    if (online) {
      out.onlineHours = Number(online[1]);
      continue;
    }
    if (part === '사이버') {
      out.cyber = true;
      continue;
    }
    // 맨 끝 낱말이 요일 · 교시 목록, 앞은 강의실(띄어쓰기가 있을 수 있음: "상상파크 AI실습실")
    const at = part.lastIndexOf(' ');
    const room = at < 0 ? '' : part.slice(0, at).trim();
    const times = at < 0 ? part : part.slice(at + 1);
    const meetings = times.split(',').map((t) => parseToken(table, t.trim(), room));
    if (!room || meetings.some((x) => x === null)) {
      out.failed.push(part);
      continue;
    }
    out.rooms.push(room);
    out.meetings.push(...(meetings as ClassMeeting[]));
  }
  return out;
}
