// 시간표 → 캘린더 파일(.ics, 매주 반복). 학기 기간은 학사일정(개강 ~ 종강)에서만 찾는다. 없으면 null(만들지 않는다: 날짜를 지어내지 않는다).
// 만든 시각(stamp)은 인자로 받는다. 같은 입력이면 같은 파일.
import { escapeText, foldLine, icsUid, type Calendar } from '../calendar';
import type { PlanEntry } from './index';

/** 그 달력 학기의 개강 ~ 종강(계절학기 빼고). 학사일정에 둘 다 있어야 한다 */
export function semesterRange(cal: Pick<Calendar, 'events'>, year: number, semester: 1 | 2): { start: string; end: string } | null {
  const inTerm = (d: string) => {
    const m = Number(d.slice(5, 7));
    return Number(d.slice(0, 4)) === year && (semester === 1 ? m >= 2 && m <= 7 : m >= 8);
  };
  const regular = cal.events.filter((e) => e.kind !== 'seasonal' && inTerm(e.start));
  const start = regular.find((e) => /개강/.test(e.name))?.start;
  const end = regular.find((e) => /^종강$/.test(e.name.trim()))?.start;
  return start && end && start < end ? { start, end } : null;
}

const compact = (d: string) => d.replace(/-/g, '');
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`;
/** 개강일 뒤 처음 오는 그 요일(0 = 월)의 날짜 */
function firstOn(start: string, day: number): string {
  const d = new Date(`${start}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() + ((day - dow + 7) % 7));
  return d.toISOString().slice(0, 10);
}

/** 놓은 수업마다 매주 반복 일정 하나(한국 시각). 이름은 names(코드 → 과목 이름)에서. 학생 이름 · 학번은 넣지 않는다 */
export function timetableIcs(entries: readonly PlanEntry[], names: (code: string) => string, range: { start: string; end: string }, opts: { name: string; stamp: string }): string {
  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(opts.stamp) ? `${compact(opts.stamp)}T000000Z` : opts.stamp;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HDH//Hansung Direction Helper//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(opts.name)}`, 'X-WR-TIMEZONE:Asia/Seoul'];
  for (const e of entries)
    e.meetings.forEach((m, i) => {
      const day = compact(firstOn(range.start, m.day));
      lines.push(
        'BEGIN:VEVENT',
        `UID:${icsUid(`tt-${e.code}-${i}-${m.day}-${m.start}`)}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Asia/Seoul:${day}T${hhmm(m.start)}`,
        `DTEND;TZID=Asia/Seoul:${day}T${hhmm(m.end)}`,
        `RRULE:FREQ=WEEKLY;UNTIL=${compact(range.end)}T145959Z`,
        `SUMMARY:${escapeText(names(e.code))}`,
        'END:VEVENT',
      );
    });
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
