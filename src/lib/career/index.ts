// 진로 목표 패키지(M-3, /career): 목표 직무를 고르면 학교 자료에서 고른 것만 한 묶음으로 모은다.
// 직무 → 키워드 대응표(src/data/career/jobs.json)는 HDH 추천(학교 공식 아님)이다. 직무별 필요 역량은 만들지 않는다.
// 과목은 지금 조합의 과목표(이름 키워드·수업 스타일 태그), 자격증은 트랙·학과 소개 페이지에 적힌 자격증(certifications units)과 이름 키워드,
// 비교과는 연간 목록(이름·키워드)과 운영 기록(이름), 대학원은 K-3 가까운 학과, 진로 안내 문장은 소개 페이지의 careers 그대로.
// "패키지 담기"는 기존 배치 함수(earliestTermFor·withCourse, addProgramToRoadmap)와 자격증 시험 × 학사일정 점검(certScheduleCheck)을 쓴다.
// 같은 입력에는 같은 결과(오늘 날짜는 인자). 문장은 만들지 않는다.
import { z } from 'zod';
import jobsJson from '../../data/career/jobs.json';
import { certScheduleCheck, termAtDate, type Calendar, type CalendarProfile, type CertConflict } from '../calendar';
import type { CertCatalog, Certification } from '../certifications';
import { BundleError, selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, Student } from '../curriculum/schema';
import { STYLE_TAGS, type CourseStyles, type StyleTag } from '../curriculum/style';
import { passedCodes } from '../engine';
import type { ExCatalog } from '../extracurricular';
import type { OperatedCatalog } from '../extracurricular/operated';
import { nearDepartments, type GradData, type GradDepartment } from '../grad';
import { bookGoalName, bookKeywords, wordHits } from './bookGoal';
import { topicWeight } from './topics';
import { isForUnits, isPreparation } from './programFit';
import type { PageCareers } from './pageCareers';
import type { TrackCareers } from './trackCareers';
import { goalItemOf } from './goal';
import { certPrepTerm } from './careerSteps';
import { fillFreeSlot, addProgramToRoadmap, earliestTermFor, withCombination, withCourse, type PlanItem, type Roadmap } from '../roadmap';

export const JobSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  keywords: z.array(z.string().min(1)).min(1),
  styleTags: z.array(z.enum(STYLE_TAGS)).default([]),
  careerWords: z.array(z.string().min(1)).default([]),
});
export type Job = z.infer<typeof JobSchema>;
export const JobsFileSchema = z.object({ checkedAt: z.string(), jobs: z.array(JobSchema).min(1) });

let cached: Job[] | null = null;
/** 직무 → 키워드 대응표(HDH 추천, 학교 공식 아님) */
export const loadJobs = (): Job[] => (cached ??= JobsFileSchema.parse(jobsJson).jobs);

/** 목표 id → 직무. 대응표의 직무이거나 책자 진로(book:이름, D-054). 찾는 낱말이 없는 책자 진로도 이름은 남긴다(이어지는 자료 없음) */
export function jobById(id: string | null | undefined, jobs: readonly Job[] = loadJobs()): Job | null {
  const name = bookGoalName(id);
  if (name === null) return jobs.find((j) => j.id === id) ?? null;
  const words = bookKeywords(name);
  return { id: id!, name, keywords: words, styleTags: [], careerWords: words };
}

/** 과목·자격증·비교과를 패키지에 넣는 수(내가 정한 값: 한 화면에서 고를 만큼) */
export const PACKAGE_LIMITS = { courses: 8, certs: 4, programs: 4, operated: 4 } as const;

export type MatchReason = { kind: 'name'; keyword: string } | { kind: 'tag'; tag: StyleTag } | { kind: 'listed'; unitName: string };

export interface PackageCourse {
  code: string;
  name: string;
  credits: number;
  /** 이 과목이 있는 자리(제1트랙·제2트랙·부전공·더한 단위). 로드맵에 넣을 때의 이수 영역 */
  area: Area;
  unitName: string;
  reasons: MatchReason[];
  passed: boolean;
  planned: boolean;
}
export interface PackageCert {
  id: string;
  name: string;
  listedBy: string[];
  /** 내 조합의 소개 페이지에는 맞는 자격증이 없어, 다른 전공의 소개 페이지에서 찾은 것. listedBy는 그 전공들 */
  elsewhere?: true;
  reasons: MatchReason[];
  route: 'exam' | 'coursework';
}
export interface PackageProgram {
  id: string;
  name: string;
  points: number;
  reasons: MatchReason[];
  done: boolean;
}
export interface PackageOperated {
  id: string;
  name: string;
  term: string;
  points: number | null;
}
export interface CareerLines {
  unitName: string;
  lines: string[];
  source: string;
}
/** 이 진로를 소개한 전공. page는 트랙가이드북 쪽수, 학교 소개 페이지에 적힌 진로면 null */
export interface IntroducedIn {
  unitName: string;
  page: number | null;
}
export interface CareerPackage {
  job: Job;
  combinationError: string | null;
  careers: CareerLines[];
  courses: PackageCourse[];
  certs: PackageCert[];
  /** 맞는 자격증이 하나도 없을 때만: 내 조합의 소개 페이지에 적힌 자격증 이름. 알려 주기만 하고 준비한 것으로 세거나 로드맵에 놓지 않는다 */
  listedCerts: string[];
  programs: PackageProgram[];
  operated: PackageOperated[];
  grad: GradDepartment[];
  /** 이름이 맞는 과목이 없어, 책자가 이 진로를 소개한 내 전공의 전공필수로 대신 보였을 때 그 전공들(D-055). 아니면 빈 목록 */
  fromTracks: IntroducedIn[];
  /** 책자에 적힌 내 전공의 진출 분야 · 기관(글 그대로) */
  workplaces: { unitName: string; page: number; names: string[] }[];
}

export interface PackageData {
  cur: Curriculum;
  certs: CertCatalog;
  ex: ExCatalog;
  operated: OperatedCatalog;
  styles: CourseStyles;
  grad: GradData;
  /** 트랙가이드북의 진로(책자 진로 목표에서 이름이 맞는 과목이 없을 때 쓴다) */
  careers?: TrackCareers;
  /** 책자에 직업 이름이 없는 전공의 진로(학교 소개 페이지) */
  pageCareers?: PageCareers;
}


/** 내 전공 가운데 이 진로를 소개한 전공과 책자 쪽수: 졸업 후 진로에 적힌 전공, 없으면 연계 추천의 진로 분야에 적힌 짝, 없으면 학교 소개 페이지에 적힌 전공(쪽수 없음) */
function introducing(career: string, ids: readonly string[], careers: TrackCareers | undefined, pages: PageCareers | undefined): { id: string; page: number | null }[] {
  const onPage = ids.filter((id) => pages?.get(id)?.jobs.includes(career)).map((id) => ({ id, page: null }));
  if (!careers) return onPage;
  const listed = ids.flatMap((id) => (careers.byUnit.get(id)?.jobs.includes(career) ? [{ id, page: careers.byUnit.get(id)!.page }] : []));
  if (listed.length > 0) return listed;
  const pair = ids.flatMap((id) => careers.recommends.get(id) ?? []).find((r) => r.field === career && ids.includes(r.to));
  return pair ? [pair.from, pair.to].map((id) => ({ id, page: pair.page })) : onPage;
}

/** 학생(로드맵 조합)의 단위 id와 자리. 앞이 먼저 */
function unitsOf(s: Student): { id: string; area: Area }[] {
  const out: { id: string; area: Area }[] = [];
  for (const role of ['primary', 'secondary', 'minor'] as const) if (s.slots[role]) out.push({ id: s.slots[role]!, area: role });
  for (const a of s.additions) out.push({ id: a.unit, area: a.type === 'minor' ? 'minor' : 'free' });
  return out;
}

/** 트랙·학과 소개 페이지 자료(certifications units): 단위 id가 같거나, id가 비어 있으면 이름이 같은 것(소개 페이지 표기 그대로) */
function unitPages(certs: CertCatalog, cur: Curriculum, ids: string[]) {
  return ids.flatMap((id) => {
    const name = cur.units.get(id)?.name;
    return certs.units.filter((u) => u.unit === id || (!u.unit && !!name && u.name === name));
  });
}

/**
 * 내 전공이 아닌 소개 페이지에 적힌 자격증 가운데 이름이 맞는 것(hits). 적은 전공이 많은 순, 같으면 자료 순서.
 * 기술사는 졸업 뒤 실무 경력이 있어야 볼 수 있어, 내 전공이 적지 않았으면 권하지 않는다
 */
function elsewhereCerts(certs: CertCatalog, mine: readonly { name: string }[], hits: (cert: Certification) => string[]): PackageCert[] {
  const pages = certs.units.filter((u) => !mine.some((m) => m.name === u.name));
  return certs.certifications
    .flatMap((cert): PackageCert[] => {
      if (cert.status === 'needs-check' || cert.discontinued || cert.name.endsWith('기술사')) return [];
      const found = hits(cert);
      const listedBy = found.length > 0 ? pages.filter((u) => u.certifications.includes(cert.id)).map((u) => u.name) : [];
      return listedBy.length === 0 ? [] : [{ id: cert.id, name: cert.name, listedBy, elsewhere: true, reasons: found.map((k) => ({ kind: 'name' as const, keyword: k })), route: cert.route }];
    })
    .sort((a, b) => b.listedBy.length - a.listedBy.length);
}

/** 목표 직무 패키지. roadmap을 주면 그 조합(학생이 비교해 보는 조합)과 계획한 과목으로 본다 */
export function careerPackage(job: Job, student: Student, roadmap: Roadmap | null, data: PackageData): CareerPackage {
  const { cur } = data;
  const keywordHits = (text: string, keywords: readonly string[]) => wordHits(job.id, text, keywords);
  const book = bookGoalName(job.id);
  const s = roadmap ? withCombination(student, roadmap) : student;
  const empty: CareerPackage = { job, combinationError: null, careers: [], courses: [], certs: [], listedCerts: [], programs: [], operated: [], grad: [], fromTracks: [], workplaces: [] };
  let bundle;
  try {
    bundle = selectBundle(cur, s);
  } catch (e) {
    if (e instanceof BundleError) return { ...empty, combinationError: e.message };
    throw e;
  }
  const passed = passedCodes(cur, s);
  const planned = new Set((roadmap?.terms ?? []).filter((t) => t.term > s.completedTerms).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []))));
  const units = unitsOf(s);
  const ids = units.map((u) => u.id);

  // 과목: 지금 조합 과목표에서 이름에 키워드가 있는 과목. 수업 스타일만 맞는 과목은 목표와 상관없는 과목이 섞여 넣지 않는다(D-054)
  const seen = new Set<string>();
  const courses: PackageCourse[] = [];
  const versions = [...bundle.slots.map((x) => ({ role: x.role as Area, unitName: x.unit.name, version: x.version })), ...bundle.additions.map((a) => ({ role: (a.type === 'minor' ? 'minor' : 'free') as Area, unitName: a.unit.name, version: a.version }))];
  for (const v of versions) {
    for (const c of v.version.courses) {
      if (seen.has(c.code)) continue;
      const info = cur.catalog.get(c.code);
      if (!info) continue;
      const names = keywordHits(info.name, job.keywords);
      const tags = (data.styles.byCode.get(c.code)?.tags ?? []).filter((t) => job.styleTags.includes(t));
      if (names.length === 0) continue;
      seen.add(c.code);
      courses.push({
        code: c.code,
        name: info.name,
        credits: info.credits,
        area: v.role,
        unitName: v.unitName,
        reasons: [...names.map((k) => ({ kind: 'name' as const, keyword: k })), ...tags.map((t) => ({ kind: 'tag' as const, tag: t }))],
        passed: passed.has(c.code),
        planned: planned.has(c.code),
      });
    }
  }
  // 이름이 맞은 키워드의 무게가 큰 과목(좁은 낱말이 먼저, D-058), 아직 듣지 않은 과목을 앞에(같으면 과목표 순서)
  const score = (c: PackageCourse) => c.reasons.reduce((n, r) => n + (r.kind === 'name' ? topicWeight(r.keyword) * 2 : 1), 0) + (c.passed ? -30 : 0);
  courses.sort((a, b) => score(b) - score(a));

  // 책자 진로인데 이름이 맞는 과목이 없으면: 책자가 이 진로를 소개한 내 전공의 전공필수(이수했거나 로드맵에 있는 것부터). 근거는 책자의 쪽수(D-055)
  const introducedIn = book !== null && courses.length === 0 ? introducing(book, ids, data.careers, data.pageCareers) : [];
  for (const v of versions) {
    if (!introducedIn.some((x) => cur.units.get(x.id)?.name === v.unitName)) continue;
    for (const c of v.version.courses) {
      const info = cur.catalog.get(c.code);
      if (c.category !== '전공필수' || !info || courses.some((x) => x.code === c.code)) continue;
      courses.push({ code: c.code, name: info.name, credits: info.credits, area: v.role, unitName: v.unitName, reasons: [], passed: passed.has(c.code), planned: planned.has(c.code) });
    }
  }
  if (introducedIn.length > 0) {
    courses.sort((a, b) => Number(b.passed || b.planned) - Number(a.passed || a.planned));
    // 전공필수는 전공마다 15학점(5과목)이 졸업 기준이다
    const count = new Map<string, number>();
    const kept = courses.filter((c) => count.set(c.unitName, (count.get(c.unitName) ?? 0) + 1).get(c.unitName)! <= 5);
    courses.splice(0, courses.length, ...kept);
  }

  // 자격증: 내 조합의 소개 페이지에 적힌 자격증 가운데 이름에 키워드가 있는 것(확인 필요 자격증은 뺀다)
  const pages = unitPages(data.certs, cur, ids);
  // 진로 이름이 곧 자격증 이름이면(관세사 · 변리사 · 감정평가사) 낱말이 없어도 그 자격증이다
  const bare = (name: string) => name.replace(/\(.*?\)|\s+/g, '');
  const sameName = (cert: Certification) => book !== null && [cert.name, ...cert.aliases].some((n) => bare(n) === bare(book));
  const certHits = (cert: Certification) => (sameName(cert) ? [book!] : keywordHits(cert.name, job.keywords));
  const certMap = new Map<string, PackageCert>();
  for (const u of pages) {
    for (const id of u.certifications) {
      const cert = data.certs.byId.get(id);
      if (!cert || cert.status === 'needs-check' || cert.discontinued) continue;
      const hits = certHits(cert);
      if (hits.length === 0) continue;
      const found = certMap.get(id);
      if (found) {
        if (!found.listedBy.includes(u.name)) found.listedBy.push(u.name);
      } else certMap.set(id, { id, name: cert.name, listedBy: [u.name], reasons: [...hits.map((k) => ({ kind: 'name' as const, keyword: k })), { kind: 'listed', unitName: u.name }], route: cert.route });
    }
  }

  // 로드맵에 직접 넣은 자격증도 목표와 이름이 이어지면 준비로 센다(D-058). 소개 페이지에 없어도 보드에는 과녁이 붙어, 세지 않으면 두 화면이 다른 말을 한다
  const written = (roadmap?.terms ?? []).flatMap((t) => t.items.flatMap((i) => (i.kind === 'external' && i.status !== 'dropped' ? [i.name.toLowerCase().replace(/\s+/g, '')] : [])));
  const own = [...data.certs.byId.values()].flatMap((cert): PackageCert[] => {
    if (certMap.has(cert.id) || !written.some((w) => w.includes(cert.name.toLowerCase().replace(/\s+/g, '')))) return [];
    const hits = keywordHits(cert.name, job.keywords);
    return hits.length === 0 ? [] : [{ id: cert.id, name: cert.name, listedBy: [], reasons: hits.map((k) => ({ kind: 'name' as const, keyword: k })), route: cert.route }];
  });

  // 내 조합의 소개 페이지에 맞는 자격증이 하나도 없으면(융합보안학과처럼 자격증을 적지 않은 페이지) 다른 전공의 소개 페이지에서 찾는다.
  // 뜻이 넓은 낱말(정보 · 경영 …)만 맞은 것은 다른 전공 이야기가 섞여 넣지 않는다. 여러 전공이 적은 자격증이 먼저
  const other = certMap.size + own.length > 0 ? [] : elsewhereCerts(data.certs, pages, (cert) => certHits(cert).filter((k) => k === book || topicWeight(k) > 1));

  // 진로 안내: 소개 페이지 careers 가운데 직무 낱말이 들어간 문장(그대로)
  const careers: CareerLines[] = pages
    .map((u) => ({ unitName: u.name, lines: u.careers.filter((line) => keywordHits(line, job.careerWords).length > 0), source: u._source }))
    .filter((c) => c.lines.length > 0);

  // 비교과: 연간 목록의 이름·키워드(유학생 대상 제외), 운영 기록의 이름
  const programs: PackageProgram[] = data.ex.programs
    .filter((p) => !p.international)
    // 친목 · 설문 행사와 다른 전공 · 단과대학의 행사는 목표 준비로 세지 않는다(D-055)
    .filter((p) => isPreparation(p.name) && isForUnits(p, ids))
    .map((p) => ({ p, hits: [...new Set([...keywordHits(p.name, job.keywords), ...p.keywords.flatMap((k) => keywordHits(k, job.keywords))])] }))
    .filter((x) => x.hits.length > 0)
    .sort((a, b) => b.hits.length - a.hits.length || Number(b.p.units.some((u) => ids.includes(u))) - Number(a.p.units.some((u) => ids.includes(u))))
    .slice(0, PACKAGE_LIMITS.programs)
    .map(({ p, hits }) => ({ id: p.id, name: p.name, points: p.points, reasons: hits.map((k) => ({ kind: 'name' as const, keyword: k })), done: s.completedPrograms.includes(p.id) }));
  const operated: PackageOperated[] = data.operated.items
    .filter((o) => !o.international && isPreparation(o.name) && keywordHits(o.name, job.keywords).length > 0)
    .sort((a, b) => b.year - a.year || b.semester - a.semester || a.no.localeCompare(b.no))
    .slice(0, PACKAGE_LIMITS.operated)
    .map((o) => ({ id: o.id, name: o.name, term: `${o.year}-${o.semester}`, points: o.points }));

  return {
    job,
    combinationError: null,
    careers,
    courses: introducedIn.length > 0 ? courses : courses.slice(0, PACKAGE_LIMITS.courses),
    certs: [...own, ...certMap.values(), ...other].slice(0, PACKAGE_LIMITS.certs),
    listedCerts: own.length + certMap.size + other.length > 0 ? [] : [...new Set(pages.flatMap((u) => u.certifications))].flatMap((id) => { const cert = data.certs.byId.get(id); return cert && cert.status !== 'needs-check' && !cert.discontinued ? [cert.name] : []; }),
    programs,
    operated,
    grad: nearDepartments(ids, data.grad),
    workplaces: ids.flatMap((id) => {
      const b = data.careers?.byUnit.get(id);
      return b && b.workplaces.length > 0 && (book === null || b.jobs.includes(book)) ? [{ unitName: cur.units.get(id)?.name ?? id, page: b.page, names: b.workplaces }] : [];
    }),
    fromTracks: courses.length > 0 ? introducedIn.map(({ id, page }) => ({ unitName: cur.units.get(id)?.name ?? id, page })) : [],
  };
}

/** 담기 미리보기의 한 줄 */
export type Placement =
  | { kind: 'course'; code: string; name: string; term: number | null }
  | { kind: 'cert'; id: string; name: string; round: string | null; examDate: string | null; term: number | null; conflicts: CertConflict[]; alternative: { round: string; examDate: string } | null }
  | { kind: 'program'; id: string; name: string; points: number; term: number | null }
  /** 공고된 회차가 없는 자격증의 준비 한 줄 */
  | { kind: 'prep'; name: string; term: number }
  /** 지금 목표와 이어지지 않아 빼는 예전 목표의 자격증 준비 */
  | { kind: 'drop'; name: string; term: number };

export interface PackagePlan {
  roadmap: Roadmap;
  placements: Placement[];
  /** 실제로 넣은 수 */
  added: number;
}

export interface PlaceContext {
  cal: Calendar;
  profile: CalendarProfile;
  /** 기준 날짜(YYYY-MM-DD) */
  today: string;
  /** 회차가 공고되지 않은 자격증을 "○○ 준비"로 놓을 때의 이름. 없으면 놓지 않는다 */
  certPrep?: (name: string) => string;
}

/**
 * "패키지 담기": 아직 듣지 않았고 로드맵에 없는 과목은 들을 수 있는 가장 이른 학기에(earliestTermFor, 학기 한도·개설 학기·선수과목),
 * 시험 자격증은 공고된 회차 가운데 아직 접수할 수 있는(접수 마감이 오늘 이후) 첫 회차(시험 기간과 겹치면 같은 해의 겹치지 않는 회차)를 그 시험일이 든 학기에 교외 활동으로,
 * 비교과는 열리는 학기 가운데 포인트가 사라지지 않는 가장 이른 학기에(addProgramToRoadmap, 학기 한도 200·이월 규정) 넣는다. 원본은 바꾸지 않는다.
 */
export function placePackage(pkg: CareerPackage, student: Student, roadmap: Roadmap, data: PackageData & { certs: CertCatalog }, ctx: PlaceContext): PackagePlan {
  let r = roadmap;
  const placements: Placement[] = [];
  let added = 0;
  const s = withCombination(student, roadmap);
  // 예전 목표의 자격증 준비: 우리가 넣은 이름 그대로이고 지금 목표의 자격증이 아닌 것만 뺀다(D-056)
  if (ctx.certPrep) {
    const label = ctx.certPrep;
    const now = new Set(pkg.certs.map((c) => label(c.name)));
    const known = new Set(data.certs.certifications.map((c) => label(c.name)));
    const stale = (i: PlanItem) => i.kind === 'external' && i.status === 'planned' && known.has(i.name) && !now.has(i.name);
    for (const t of r.terms) for (const i of t.items) if (t.term > s.completedTerms && stale(i) && i.kind === 'external') placements.push({ kind: 'drop', name: i.name, term: t.term });
    added += placements.length;
    if (placements.length > 0) r = { ...r, terms: r.terms.map((t) => (t.term > s.completedTerms ? { ...t, items: t.items.filter((i) => !stale(i)) } : t)) };
  }
  for (const c of pkg.courses) {
    if (c.passed || c.planned) continue;
    // 비어 있는 일반선택 칸이 있으면 그 칸을 먼저 쓴다(학점이 늘지 않는다)
    const blank = fillFreeSlot(student, r, c.code, data.cur);
    if (blank) {
      r = blank.roadmap;
      added++;
      placements.push({ kind: 'course', code: c.code, name: c.name, term: blank.term });
      continue;
    }
    const p = earliestTermFor(student, r, c.code, data.cur);
    if (p.ok) {
      r = withCourse(r, p.term, c.code, c.area);
      added++;
    }
    placements.push({ kind: 'course', code: c.code, name: c.name, term: p.ok ? p.term : null });
  }
  const last = Math.max(8, ...r.terms.map((t) => t.term));
  for (const c of pkg.certs) {
    if (c.route !== 'exam') continue;
    if (r.terms.some((t) => t.items.some((i) => goalItemOf(i, { courses: [], certs: [c], programs: [] }) !== null))) continue;
    const sessions = data.certs.sessions.get(c.id) ?? [];
    const checks = certScheduleCheck(ctx.cal, ctx.profile, [{ certId: c.id, sessions }], ctx.today).filter((x) => x.status !== 'estimate' && x.applyTo >= ctx.today);
    let pick = checks[0];
    const warn = (x: (typeof checks)[number]) => x.conflicts.some((k) => k.severity === 'warn');
    if (pick && warn(pick) && pick.alternative) {
      const alt = checks.find((x) => x.round === pick!.alternative!.round && x.examDate === pick!.alternative!.examDate);
      if (alt) pick = alt;
    }
    const term = pick ? termAtDate(ctx.profile, pick.examDate) : null;
    const ok = !!pick && term !== null && term > s.completedTerms && term <= last;
    if (ok && pick) {
      const item: PlanItem = { kind: 'external', name: `${c.name} ${pick.round}`, status: 'planned' };
      r = r.terms.some((t) => t.term === term) ? { ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t)) } : { ...r, terms: [...r.terms, { term: term!, items: [item] }].sort((a, b) => a.term - b.term) };
      added++;
    }
    if (!ok && ctx.certPrep) {
      const at = Math.max(certPrepTerm(c.name), s.completedTerms + 1);
      if (at <= last) {
        const item: PlanItem = { kind: 'external', name: ctx.certPrep(c.name), status: 'planned' };
        r = { ...r, terms: (r.terms.some((t) => t.term === at) ? r.terms.map((t) => (t.term === at ? { ...t, items: [...t.items, item] } : t)) : [...r.terms, { term: at, items: [item] }]).sort((a, b) => a.term - b.term) };
        added++;
        placements.push({ kind: 'prep', name: item.name, term: at });
        continue;
      }
    }
    placements.push({
      kind: 'cert',
      id: c.id,
      name: c.name,
      round: pick?.round ?? null,
      examDate: pick?.examDate ?? null,
      term: ok ? term : null,
      conflicts: ok && pick ? pick.conflicts : [],
      alternative: ok && pick && warn(pick) ? pick.alternative : null,
    });
  }
  for (const p of pkg.programs) {
    if (p.done) continue;
    const res = addProgramToRoadmap(r, student, data.cur, p.id, data.ex);
    if (res.ok) {
      r = res.roadmap;
      added++;
      placements.push({ kind: 'program', id: p.id, name: p.name, points: p.points, term: res.term });
    } else if (res.reason !== 'already') placements.push({ kind: 'program', id: p.id, name: p.name, points: p.points, term: null });
  }
  return { roadmap: r, placements, added };
}

export * from './goal';
export * from './bookGoal';
export * from './afterGoal';
