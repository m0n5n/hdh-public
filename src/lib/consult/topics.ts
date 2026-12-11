// "누구에게 물어보지?" 상담 길찾기: 주제 → 창구, 지금 신청할 수 있는 상담 프로그램, 가장 가까운 학사일정 신청 기간.
// 오늘 날짜(today, YYYY-MM-DD)는 인자로 받는다. 문장은 만들지 않는다.
import type { Calendar, CalendarEvent, CalendarKind } from '../calendar';
import type { ConsultData, ConsultDesk, ConsultProgram, TopicId } from './data';

/** 주제마다 학사일정에서 찾을 신청 기간. kind(scripts/calendar-import.mts의 KINDS)나 일정 이름으로 찾는다 */
export const TOPIC_CALENDAR: Partial<Record<TopicId, { kinds?: CalendarKind[]; names?: RegExp }>> = {
  track: { kinds: ['track-change', 'track-select'] },
  multi: { kinds: ['extra-unit', 'extra-unit-cancel'] },
  transfer: { kinds: ['transfer'] },
  registration: { kinds: ['registration'] },
  leave: { kinds: ['leave-return'] },
  graduation: { names: /조기졸업 신청|학사학위취득 유예신청/ },
  category: { names: /이수구분 변경 신청/ },
};

export type Period = CalendarEvent & { ongoing: boolean };

/**
 * 그 주제의 신청 기간 가운데 today 이후에 끝나는 것을, 같은 종류(kind, 없으면 일정 이름)마다 가장 가까운 하나씩 시작일 순으로.
 * 수강신청처럼 학년마다 하루씩 나뉜 일정은 첫 하루만 남는다.
 */
export function periodsFor(cal: Calendar, topic: TopicId, today: string, limit = 2): Period[] {
  const m = TOPIC_CALENDAR[topic];
  if (!m) return [];
  const hits = cal.events.filter((e) => e.end >= today && ((e.kind !== undefined && (m.kinds as string[] | undefined)?.includes(e.kind)) || (m.names?.test(e.name) ?? false)));
  const out: Period[] = [];
  for (const e of hits) {
    const key = e.kind ?? e.name;
    if (out.some((o) => (o.kind ?? o.name) === key)) continue;
    out.push({ ...e, ongoing: e.start <= today });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start)).slice(0, limit);
}

export interface ProgramFinding {
  /** 신청 기간이 오늘을 포함하는 프로그램(마감이 가까운 순) */
  open: ConsultProgram[];
  /** 신청이 아직 시작하지 않은 프로그램(시작이 가까운 순) */
  upcoming: ConsultProgram[];
  /** 열린 것도 다가오는 것도 없을 때 가장 최근 운영 기록. 그 주제 프로그램이 아예 없으면 null */
  latest: ConsultProgram | null;
  /** 이 주제를 다루는 프로그램이 데이터에 있는지 */
  hasAny: boolean;
}

export function programsFor(data: ConsultData, topic: TopicId, today: string): ProgramFinding {
  const all = data.programs.filter((p) => p.topic === topic);
  const open = all.filter((p) => p.apply.start <= today && today <= p.apply.end).sort((a, b) => a.apply.end.localeCompare(b.apply.end) || a.id.localeCompare(b.id));
  const upcoming = all.filter((p) => p.apply.start > today).sort((a, b) => a.apply.start.localeCompare(b.apply.start));
  const past = all.filter((p) => p.apply.end < today).sort((a, b) => b.apply.start.localeCompare(a.apply.start) || b.id.localeCompare(a.id));
  return { open, upcoming, latest: open.length === 0 && upcoming.length === 0 ? (past[0] ?? null) : null, hasAny: all.length > 0 };
}

export interface TopicGuide {
  topic: TopicId;
  desk: ConsultDesk;
  programs: ProgramFinding;
  periods: Period[];
}

/** 한 주제의 길찾기 결과 전부 */
export function guideFor(data: ConsultData, cal: Calendar, topic: TopicId, today: string): TopicGuide {
  return { topic, desk: data.desks.get(topic)!, programs: programsFor(data, topic, today), periods: periodsFor(cal, topic, today) };
}

/** 근거가 주소인지(화면에서 링크로 보일지) */
export const isUrl = (s: string): boolean => /^https?:\/\//.test(s);
