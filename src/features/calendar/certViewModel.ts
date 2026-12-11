// 자격증 시험 × 학사일정 충돌 화면 값. 충돌 판단은 lib/calendar/certs.ts가 하고, 여기서는 고른 자격증 모으기와 문장, 캘린더 파일 일정만 만든다.
import { ko } from '../../content/ko';
import { certScheduleCheck, icsUid, type Calendar, type CertConflict, type CertSessionCheck, type IcsEvent } from '../../lib/calendar';
import type { CertCatalog } from '../../lib/certifications';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { Roadmap } from '../../lib/roadmap';
import { calendarProfile } from './viewModel';

const c = ko.certSchedule;

export interface PickedCert {
  id: string;
  /** 로드맵 교외활동에 같은 이름이 있어서 들어온 자격증 */
  fromRoadmap: boolean;
}

/**
 * 시험 일정 점검에 넣은 자격증: 자격증 카드에서 고른 것 + 로드맵 교외활동·학사제도 칸 이름이 자격증 이름과 같은 것.
 * 확인하지 못한 자격증(needs-check)은 화면에 보이지 않으므로 넣지 않는다.
 */
export function pickedCerts(storePicks: readonly string[], roadmap: Pick<Roadmap, 'terms'> | null, certs: CertCatalog): PickedCert[] {
  const ok = (id: string) => certs.byId.get(id)?.status === 'verified';
  const out = new Map<string, PickedCert>();
  for (const id of storePicks) if (ok(id)) out.set(id, { id, fromRoadmap: false });
  const names = new Set((roadmap?.terms ?? []).flatMap((t) => t.items.flatMap((i) => ((i.kind === 'external' || i.kind === 'program') && i.status !== 'dropped' ? [i.name.trim()] : []))));
  for (const cert of certs.certifications) if (ok(cert.id) && names.has(cert.name) && !out.has(cert.id)) out.set(cert.id, { id: cert.id, fromRoadmap: true });
  return [...out.values()];
}

export interface CertLine {
  tone: 'warn' | 'info' | 'success' | 'gray';
  text: string;
}
export interface CertSessionView {
  id: string;
  certId: string;
  title: string;
  exam: string;
  apply: string;
  status: CertSessionCheck['status'];
  lines: CertLine[];
  alternative: string | null;
  warn: boolean;
}
export interface CertScheduleView {
  title: string;
  items: { certId: string; name: string; fromRoadmap: boolean; sessions: CertSessionView[]; empty: string | null }[];
  warnCount: number;
  empty: string | null;
  calendarNote: string;
  calendarSource: string | null;
  scheduleNote: string;
  /** 캘린더 파일에 넣을 수 있는 일정(공고된 회차의 접수·시험) */
  ics: CertIcsItem[];
}
export interface CertIcsItem {
  id: string;
  title: string;
  start: string;
  end: string;
  url: string;
}

export interface CertScheduleInput {
  student: Student;
  cur: Curriculum;
  cal: Calendar;
  certs: CertCatalog;
  picks: readonly PickedCert[];
  /** 기준 날짜 YYYY-MM-DD(화면이 넘긴다) */
  today: string;
}

function lineOf(x: CertConflict, nameOf: (id: string) => string): CertLine {
  switch (x.kind) {
    case 'exam-period': {
      const what = c.examPeriod[x.period];
      return { tone: 'warn', text: x.gapDays === 0 ? c.overlap(what) : c.near(what, x.gapDays) };
    }
    case 'apply-registration':
      return { tone: 'info', text: c.registration(x.grade) };
    case 'same-week':
      return { tone: 'info', text: c.sameWeek(nameOf(x.withCert), x.withDate) };
    case 'drop':
      return { tone: 'info', text: c.drop };
    case 'seasonal':
      return { tone: 'info', text: c.seasonal(x.event.name) };
  }
}

export function buildCertScheduleView({ student, cur, cal, certs, picks, today }: CertScheduleInput): CertScheduleView {
  const profile = calendarProfile(student, cur);
  const nameOf = (id: string) => certs.byId.get(id)?.name ?? id;
  const checks = certScheduleCheck(
    cal,
    profile,
    picks.map((p) => ({ certId: p.id, sessions: certs.sessions.get(p.id) ?? [] })),
    today,
  );
  const view = (s: CertSessionCheck): CertSessionView => {
    const lines: CertLine[] = [];
    if (s.status === 'estimate') lines.push({ tone: 'gray', text: c.estimate(s.basisYear!) });
    if (s.status === 'calendar-unannounced') lines.push({ tone: 'gray', text: c.unannounced });
    lines.push(...s.conflicts.map((x) => lineOf(x, nameOf)));
    if (s.status === 'judged' && !s.applyJudged) lines.push({ tone: 'gray', text: c.applyUnannounced });
    if (s.status === 'judged' && s.conflicts.length === 0) lines.push({ tone: 'success', text: c.ok });
    return {
      id: s.id,
      certId: s.certId,
      title: c.round(s.year, s.round),
      exam: c.exam(s.examDate, s.examTo),
      apply: c.apply(s.applyFrom, s.applyTo),
      status: s.status,
      lines,
      alternative: s.alternative ? c.alternative(s.alternative.round) : null,
      warn: s.conflicts.some((x) => x.severity === 'warn'),
    };
  };
  const items = picks.map((p) => {
    const sessions = checks.filter((x) => x.certId === p.id).map(view);
    return { certId: p.id, name: nameOf(p.id), fromRoadmap: p.fromRoadmap, sessions, empty: sessions.length === 0 ? c.noSession : null };
  });
  const ics = checks
    .filter((x) => x.status !== 'estimate')
    .flatMap((x) => {
      const name = nameOf(x.certId);
      const url = certs.byId.get(x.certId)?.applyUrl ?? '';
      const round = c.round(x.year, x.round);
      return [
        ...(x.applyTo >= today ? [{ id: `cert|${x.id}|apply`, title: c.icsApply(name, round), start: x.applyFrom, end: x.applyTo, url }] : []),
        { id: `cert|${x.id}|exam`, title: c.icsExam(name, round), start: x.examDate, end: x.examTo, url },
      ];
    });
  return {
    title: c.title,
    items,
    warnCount: items.reduce((a, i) => a + i.sessions.filter((s) => s.warn).length, 0),
    empty: picks.length === 0 ? c.empty : null,
    calendarNote: c.calendarNote,
    calendarSource: cal.source,
    scheduleNote: c.scheduleNote(certs.scheduleCheckedAt),
    ics,
  };
}

/** 캘린더 파일(.ics) 일정으로 바꾼다(H-2의 buildIcs가 그대로 쓴다) */
export function certIcsEvents(items: readonly CertIcsItem[], selected: ReadonlySet<string>): IcsEvent[] {
  return items.filter((i) => selected.has(i.id)).map((i) => ({ uid: icsUid(i.id), start: i.start, end: i.end, summary: i.title, description: c.icsNote, url: i.url || undefined }));
}
