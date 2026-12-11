// 캘린더 파일(.ics, RFC 5545) 만들기. 구글·애플·아웃룩 캘린더가 읽는 "하루 종일" 일정으로 만든다.
// 시계를 읽지 않는다: 파일에 적는 만든 시각(DTSTAMP)도 인자로 받는다. 같은 입력이면 같은 파일이 나온다.

export interface IcsEvent {
  /** 일정마다 다른 값(같은 일정을 다시 넣으면 캘린더가 덮어쓴다) */
  uid: string;
  /** YYYY-MM-DD(하루 종일) */
  start: string;
  /** YYYY-MM-DD, 끝 날 포함 */
  end: string;
  summary: string;
  description?: string;
  url?: string;
  /** 미리 알림(VALARM). 마감(끝 날) 기준으로 단다 */
  alarms?: readonly IcsAlarm[];
}

/** 미리 알림 하나: 마감(끝 날) daysBefore일 전, 한국 시각 hour시. 0이면 마감 당일 */
export interface IcsAlarm {
  daysBefore: number;
  hour: number;
}

/** 내 계획의 마감(트랙변경·수강신청·다전공 신청·비교과 마감)에 다는 알림: 3일 전 오전 9시, 당일 오전 9시(V-3) */
export const DEADLINE_ALARMS: readonly IcsAlarm[] = [
  { daysBefore: 3, hour: 9 },
  { daysBefore: 0, hour: 9 },
];

/** 한국 표준시(UTC+9, 서머타임 없음). 알림 시각을 UTC로 적는다(RFC 5545 3.8.6.3: 절대 시각 TRIGGER는 UTC) */
const KST_OFFSET_HOURS = 9;

/** 알림 시각(UTC, 20270119T000000Z 꼴): 끝 날 - daysBefore일의 한국 시각 hour시 */
export function alarmTrigger(end: string, alarm: IcsAlarm): string {
  const d = new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, Number(end.slice(8, 10)) - alarm.daysBefore, alarm.hour - KST_OFFSET_HOURS));
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export interface IcsOptions {
  /** 캘린더 이름(X-WR-CALNAME) */
  name: string;
  /** 만든 시각. YYYY-MM-DD를 주면 그날 0시(UTC)로 적는다 */
  stamp: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 글자의 UTF-8 바이트 수 */
const bytesOf = (ch: string): number => {
  const c = ch.codePointAt(0)!;
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
};

/** 한 줄은 75바이트까지, 넘으면 줄을 바꾸고 공백 하나로 잇는다(RFC 5545 3.1). 글자를 반으로 자르지 않는다 */
export function foldLine(line: string): string {
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const b = bytesOf(ch);
    const limit = out.length === 0 ? 75 : 74;
    if (size + b > limit) {
      out.push(cur);
      cur = '';
      size = 0;
    }
    cur += ch;
    size += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** TEXT 값의 특수 글자(\ ; , 줄바꿈)를 바꾼다 */
export const escapeText = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const compact = (date: string) => date.replace(/-/g, '');

/** 다음 날(DTEND는 끝 날 다음 날이다) */
export function nextDay(date: string): string {
  const d = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function buildIcs(events: readonly IcsEvent[], opts: IcsOptions): string {
  const stamp = DATE.test(opts.stamp) ? `${compact(opts.stamp)}T000000Z` : opts.stamp;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HDH//Hansung Direction Helper//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(opts.name)}`, 'X-WR-TIMEZONE:Asia/Seoul'];
  for (const e of events) {
    if (!DATE.test(e.start) || !DATE.test(e.end) || e.end < e.start) throw new Error(`일정 날짜는 YYYY-MM-DD이고 끝 날이 시작 날보다 앞서면 안 된다: ${e.uid}`);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(e.uid)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.start)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(e.end))}`,
      `SUMMARY:${escapeText(e.summary)}`,
      ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
      ...(e.url ? [`URL:${e.url}`] : []),
      'TRANSP:TRANSPARENT',
      ...(e.alarms ?? []).flatMap((a) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.summary)}`, `TRIGGER;VALUE=DATE-TIME:${alarmTrigger(e.end, a)}`, 'END:VALARM']),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** UID에 쓸 수 있게 바꾼다(글자·숫자·하이픈만 남기고 고정 꼬리를 붙인다) */
export function icsUid(id: string): string {
  let h = 0;
  for (const ch of id) h = (Math.imul(h, 31) + ch.codePointAt(0)!) >>> 0;
  const head = id.replace(/[^0-9A-Za-z-]/g, '').slice(0, 24);
  return `${head}-${h.toString(36)}@hdh`;
}
