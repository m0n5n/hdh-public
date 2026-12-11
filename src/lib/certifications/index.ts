// 트랙 관련 자격증: 데이터 검사, 학생 조합에 맞는 자격증 고르기, 기준 날짜로 다음 접수 찾기.
// 같은 입력에는 같은 결과가 나온다. 오늘 날짜는 인자로 받는다(Date.now()를 쓰지 않는다).
import { z } from 'zod';
import certificationsJson from '../../data/certifications/certifications.json';
import { loadCurriculum, type Curriculum } from '../curriculum/load';
import { CertCatalogSchema, type Certification, type ExamSession, type UnitCerts } from './schema';

export * from './schema';

export interface CertCatalog {
  checkedAt: string;
  scheduleCheckedAt: string;
  certifications: Certification[];
  byId: Map<string, Certification>;
  /** 자격증마다 쓰는 회차(자기 회차 + 일정 묶음 회차), 접수 시작일 순 */
  sessions: Map<string, ExamSession[]>;
  units: UnitCerts[];
}

const byApply = (a: ExamSession, b: ExamSession) => a.applyFrom.localeCompare(b.applyFrom) || a.examDate.localeCompare(b.examDate);

function checkSession(where: string, s: ExamSession) {
  if (s.applyFrom > s.applyTo) throw new Error(`${where} ${s.round}: 접수 시작일이 마감일보다 늦다.`);
  if (s.applyTo > s.examDate) throw new Error(`${where} ${s.round}: 접수 마감일이 시험일보다 늦다.`);
  if (s.examTo && s.examTo < s.examDate) throw new Error(`${where} ${s.round}: 시험 마지막 날이 첫날보다 이르다.`);
  if (!s.examDate.startsWith(String(s.year)) && !s.applyFrom.startsWith(String(s.year))) throw new Error(`${where} ${s.round}: 연도(${s.year})와 날짜가 맞지 않다.`);
}

/** 형식이 틀리거나 없는 자격증·단위·일정 묶음을 가리키면 이유를 담아 멈춘다 */
export function parseCertCatalog(raw: unknown, cur: Curriculum): CertCatalog {
  const r = CertCatalogSchema.safeParse(raw);
  if (!r.success) throw new Error(`자격증 데이터 형식 오류: certifications/certifications.json\n${z.prettifyError(r.error)}`);
  const data = r.data;
  const groups = new Map(data.groups.map((g) => [g.id, g]));
  if (groups.size !== data.groups.length) throw new Error('certifications.json: 일정 묶음 id가 겹친다.');
  for (const g of data.groups) g.sessions.forEach((s) => checkSession(`일정 묶음 ${g.id}`, s));

  const byId = new Map<string, Certification>();
  const sessions = new Map<string, ExamSession[]>();
  for (const c of data.certifications) {
    if (byId.has(c.id)) throw new Error(`certifications.json: 자격증 id가 겹친다(${c.id}).`);
    if (c.scheduleGroup && !groups.has(c.scheduleGroup)) throw new Error(`certifications.json ${c.id}: 일정 묶음 "${c.scheduleGroup}"이(가) groups에 없다.`);
    if (c.scheduleRounds.length > 0 && !c.scheduleGroup) throw new Error(`certifications.json ${c.id}: 일정 묶음 없이 scheduleRounds를 적었다.`);
    if (c.route === 'coursework' && (c.sessions.length > 0 || c.scheduleGroup)) throw new Error(`certifications.json ${c.id}: 과목 이수로 받는 자격에 시험 일정을 적었다.`);
    c.sessions.forEach((s) => checkSession(`자격증 ${c.id}`, s));
    const group = c.scheduleGroup ? groups.get(c.scheduleGroup)!.sessions : [];
    const unknownRound = c.scheduleRounds.find((r) => !group.some((s) => s.round === r));
    if (unknownRound) throw new Error(`certifications.json ${c.id}: 회차 "${unknownRound}"이(가) 일정 묶음 ${c.scheduleGroup}에 없다.`);
    const fromGroup = c.scheduleRounds.length > 0 ? group.filter((s) => c.scheduleRounds.includes(s.round)) : group;
    const all = [...c.sessions, ...fromGroup].sort(byApply);
    const clash = sessionClash(all);
    if (clash) throw new Error(`certifications.json ${c.id}: ${clash.year}년 "${clash.round}" 회차가 두 번 있다.`);
    byId.set(c.id, c);
    sessions.set(c.id, all);
  }
  for (const g of data.groups) {
    const clash = sessionClash(g.sessions);
    if (clash) throw new Error(`certifications.json 일정 묶음 ${g.id}: ${clash.year}년 "${clash.round}" 회차가 두 번 있다.`);
  }
  const owner = new Map<string, string>();
  for (const c of data.certifications) {
    for (const name of [c.name, ...c.aliases]) {
      const other = owner.get(name);
      if (other && other !== c.id) throw new Error(`certifications.json: 이름 "${name}"이(가) ${other}와 ${c.id}에 함께 있다.`);
      owner.set(name, c.id);
    }
  }

  const names = new Set<string>();
  for (const u of data.units) {
    if (names.has(u.name)) throw new Error(`certifications.json: 단위 이름이 겹친다(${u.name}).`);
    names.add(u.name);
    if (u.unit && !cur.units.has(u.unit)) throw new Error(`certifications.json ${u.name}: 단위 "${u.unit}"이(가) 교육과정 데이터에 없다.`);
    const bad = u.certifications.find((id) => !byId.has(id));
    if (bad) throw new Error(`certifications.json ${u.name}: 자격증 "${bad}"이(가) certifications에 없다.`);
    if (new Set(u.certifications).size !== u.certifications.length) throw new Error(`certifications.json ${u.name}: 같은 자격증이 두 번 있다.`);
    if (u.listed.length === 0 && (u.certifications.length > 0 || u.unmatched.length > 0)) throw new Error(`certifications.json ${u.name}: 페이지 표기(listed) 없이 자격증을 적었다.`);
  }
  return { checkedAt: data.checkedAt, scheduleCheckedAt: data.scheduleCheckedAt, certifications: data.certifications, byId, sessions, units: data.units };
}

/** 같은 연도·회차 이름이 두 번 나오면 그 회차(같은 회차가 날짜만 다르게 두 번 들어간 충돌) */
function sessionClash(list: ExamSession[]): ExamSession | null {
  const seen = new Set<string>();
  for (const s of list) {
    const key = `${s.year}|${s.round}`;
    if (seen.has(key)) return s;
    seen.add(key);
  }
  return null;
}

let cached: CertCatalog | null = null;
/** 저장소에 들어 있는 자격증 데이터(저장소의 교육과정 데이터와 맞춰 검사한다) */
export function loadCertCatalog(): CertCatalog {
  cached ??= parseCertCatalog(certificationsJson, loadCurriculum());
  return cached;
}

export interface UnitCertification {
  certification: Certification;
  /** 이 자격증을 소개 페이지에 적은 단위 이름(학생 조합 안에서, 데이터 순서) */
  listedBy: string[];
}

/**
 * 학생 조합(단위 id 목록)의 소개 페이지에 적힌 자격증. 단위 순서대로, 처음 나온 순서로 하나씩.
 * 저장소에 교육과정이 없는 단위는 unit이 비어 있어 고를 수 없다.
 * 아직 확인하지 못한 자격증(status: needs-check)과 검정이 중단된 자격증(discontinued)은 고르지 않는다.
 */
export function certificationsForUnits(cat: CertCatalog, unitIds: string[]): UnitCertification[] {
  const out = new Map<string, UnitCertification>();
  for (const id of unitIds) {
    for (const u of cat.units.filter((x) => x.unit === id)) {
      for (const certId of u.certifications) {
        const cert = cat.byId.get(certId)!;
        if (cert.status === 'needs-check' || cert.discontinued) continue;
        const found = out.get(certId);
        if (found) {
          if (!found.listedBy.includes(u.name)) found.listedBy.push(u.name);
        } else out.set(certId, { certification: cat.byId.get(certId)!, listedBy: [u.name] });
      }
    }
  }
  return [...out.values()];
}

/**
 * 기준 날짜(today, YYYY-MM-DD)에서 본 다음 접수.
 * - apply-open: 지금 접수 중(접수 시작일 ≤ today ≤ 마감일)
 * - upcoming: 아직 접수 전인 가장 가까운 회차
 * - not-announced: 남은 회차가 없다(다음 일정 공고 전). lastYear는 데이터에 있는 마지막 연도
 */
export type NextExam =
  | { kind: 'apply-open'; session: ExamSession }
  | { kind: 'upcoming'; session: ExamSession }
  | { kind: 'not-announced'; lastYear: number | null }
  /** 시험 없이 과목 이수로 받는 자격 */
  | { kind: 'coursework' };

export function nextExam(cat: CertCatalog, certId: string, today: string): NextExam {
  const list = cat.sessions.get(certId);
  if (!list) throw new Error(`자격증 "${certId}"이(가) 없다.`);
  if (cat.byId.get(certId)!.route === 'coursework') return { kind: 'coursework' };
  const open = list.find((s) => s.applyFrom <= today && today <= s.applyTo);
  if (open) return { kind: 'apply-open', session: open };
  const later = list.find((s) => s.applyFrom > today);
  if (later) return { kind: 'upcoming', session: later };
  return { kind: 'not-announced', lastYear: list.length > 0 ? Math.max(...list.map((s) => s.year)) : null };
}
