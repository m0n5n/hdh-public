// 로드맵의 "내게 맞는 자격증" 화면 값(결정 89): 목표 직무에 맞는 것(진로 패키지) + 내 트랙 · 학과 소개에 적힌 것. 새 추천 점수는 만들지 않는다.
// 다음 접수는 lib/certifications nextExam, 시험 기간과 겹치는지는 lib/calendar certScheduleCheck, 포인트는 교외 비교과 배점표의 값이다.
import { certLane as t } from '../../content/certLane';
import { ko } from '../../content/ko';
import { dayDiff, termAtDate, type Calendar } from '../../lib/calendar';
import { certificationsForUnits, nextExam, type CertCatalog, type Certification } from '../../lib/certifications';
import { certPoints } from '../../lib/certifications/points';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { NORMAL_TERMS, termLabel } from '../../lib/engine';
import type { Roadmap } from '../../lib/roadmap';
import { buildCertScheduleView } from '../calendar/certViewModel';
import { calendarProfile } from '../calendar/viewModel';
import { certPointsText } from '../extracurricular/viewModel';

export interface CertRow {
  id: string;
  name: string;
  /** 왜 보이는지 */
  why: string | null;
  /** "접수까지 8일" · "2027년 일정 발표 전" */
  when: string;
  /** 접수 중이거나 한 달 안에 시작하면 강조 */
  soon: boolean;
  /** "제62회 · 시험 2월 28일" */
  exam: string | null;
  /** 시험 기간 · 수강신청과 겹치면 */
  clash: string | null;
  points: string;
  url: string;
  /** 넣을 학기(시험 보는 학기) */
  term: number;
  termText: string;
  /** 이미 로드맵에 있으면 그 자리 */
  at: { term: number; index: number; text: string } | null;
}
export interface CertLaneView {
  rows: CertRow[];
  basis: string;
}

interface Input {
  student: Student;
  roadmap: Roadmap;
  cur: Curriculum;
  certs: CertCatalog;
  cal: Calendar;
  today: string;
  /** 목표 직무의 진로 패키지에 있는 자격증 */
  goal: { job: string; ids: readonly string[] } | null;
}

const SOON = 30;
const day = (iso: string) => `${Number(iso.slice(0, 4))}년 ${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;

function rowOf(input: Input, cert: Certification, why: string | null): CertRow & { order: number } {
  const { student, roadmap, cur, certs, cal, today } = input;
  const profile = calendarProfile(student, cur);
  const now = student.completedTerms + 1;
  const n = nextExam(certs, cert.id, today);
  const session = n.kind === 'apply-open' || n.kind === 'upcoming' ? n.session : null;
  const days = session ? dayDiff(today, n.kind === 'apply-open' ? session.applyTo : session.applyFrom) : null;
  const term = session ? Math.min(Math.max(termAtDate(profile, session.examDate), now), Math.max(NORMAL_TERMS, now)) : now;
  const checked = session ? buildCertScheduleView({ student, cur, cal, certs, picks: [{ id: cert.id, fromRoadmap: false }], today }).items[0]?.sessions.find((s) => s.id.endsWith(`|${session.round}|${session.examDate}`)) : undefined;
  const at = roadmap.terms.flatMap((x) => x.items.flatMap((i, index) => (i.kind === 'external' && i.status !== 'dropped' && i.name === cert.name ? [{ term: x.term, index, text: t.inTerm(termLabel(x.term)) }] : [])))[0] ?? null;
  return {
    id: cert.id,
    name: cert.name,
    why,
    when: n.kind === 'apply-open' ? t.open(days!) : n.kind === 'upcoming' ? t.soon(days!) : n.kind === 'coursework' ? ko.certifications.coursework : ko.certifications.notAnnounced(n.lastYear),
    soon: n.kind === 'apply-open' || (days !== null && days <= SOON),
    exam: session ? t.exam(session.round, day(session.examDate)) : null,
    clash: checked?.lines.find((l) => l.tone === 'warn')?.text ?? null,
    points: certPointsText(certPoints(cert)),
    url: cert.applyUrl,
    term,
    termText: termLabel(term),
    at,
    order: n.kind === 'apply-open' ? 0 : (days ?? 9999),
  };
}

const shownCert = (c: Certification) => c.status === 'verified' && !c.discontinued;
const strip = (r: CertRow & { order: number }): CertRow => {
  const { order, ...row } = r;
  void order;
  return row;
};

/** 목표에 맞는 것과 내 전공 소개에 적힌 것을 접수가 가까운 순으로. 접수일을 모르는 것은 뒤로 */
export function buildCertLane(input: Input): CertLaneView {
  const { student, roadmap, certs, goal } = input;
  const why = new Map<string, string>();
  for (const id of goal?.ids ?? []) why.set(id, t.goal(goal!.job));
  const units = [roadmap.slots.primary, roadmap.slots.secondary, roadmap.slots.minor ?? student.slots.minor].filter((x): x is string => !!x);
  for (const u of certificationsForUnits(certs, units)) if (!why.has(u.certification.id)) why.set(u.certification.id, t.unit(u.listedBy));
  const rows = [...why].flatMap(([id, text]) => {
    const cert = certs.byId.get(id);
    return cert && shownCert(cert) ? [rowOf(input, cert, text)] : [];
  });
  return { rows: rows.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ko')).map(strip), basis: t.basis(day(certs.scheduleCheckedAt)) };
}

/** 모아 둔 자격증 전체에서 이름(옛 이름도)으로 찾기 */
export function searchCerts(input: Input, word: string, limit = 8): CertRow[] {
  const q = word.replace(/\s+/g, '').toLowerCase();
  if (!q) return [];
  return input.certs.certifications
    .filter((c) => shownCert(c) && [c.name, ...c.aliases].some((n) => n.replace(/\s+/g, '').toLowerCase().includes(q)))
    .map((c) => rowOf(input, c, null))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ko'))
    .slice(0, limit)
    .map(strip);
}
