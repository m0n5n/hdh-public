// 비교과와 역량 화면 값: 역량별 활동, 맞춤 비교과 추천, 졸업 기준(800점)까지 학기별 계획.
// 추천 점수와 계획은 lib/extracurricular·lib/roadmap이 정하고, 여기서는 문장과 표시 상태만 만든다.
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { termLabel } from '../../lib/engine/graduation';
import { assess } from '../../lib/engine/assess';
import { loadExCatalog, openRecruiting, talentProgress, weakestCompetencies, type ExCatalog, type ExProgram, type RecommendReason } from '../../lib/extracurricular';
import { GENERIC_ACTIVITY, RECOMMEND_LIMIT, checkRoadmap, recommendForRoadmap, semesterOf, type ItemStatus, type Roadmap, type RoadmapCheck } from '../../lib/roadmap';
import { certificationsForUnits, loadCertCatalog, nextExam, type CertCatalog } from '../../lib/certifications';
import { certPoints, loadOutsidePoints, pointGroups, type CertPoints, type OutsidePoints } from '../../lib/certifications/points';
import { unitName } from '../names';

export interface CompetencyRow {
  id: string;
  name: string;
  points: number;
  /** 가장 적게 쌓은 역량 */
  weak: boolean;
}

export interface ActivitiesViewModel {
  earned: number;
  target: number;
  remaining: number;
  perTermCap: number;
  /** 역량별 점수가 없으면 빈 배열 */
  competencies: CompetencyRow[];
  /** 역량 막대의 기준 길이: 가장 많이 쌓은 역량의 포인트(없으면 1) */
  competencyMax: number;
  weakNote: string | null;
  /** 졸업 기준을 다 채웠으면 한 줄("800점을 다 채웠어요 · 815점"), 아니면 null(AL-5) */
  doneLine: string | null;
  /** 아직 모자라지만 로드맵에 넣은 비교과가 있으면 한 줄(D-081): "로드맵에 넣은 비교과로 다 채워져요" */
  plannedLine: string | null;
  /** 추천 구역 제목: 다 채운 학생에게 희망 직무와 맞는 활동만 보일 때는 "목표 직무에 도움 되는 활동" */
  recommendTitle: string;
  recommendations: {
    id: string;
    name: string;
    meta: string;
    reasons: string[];
    when: string;
    inRoadmap: boolean;
    /** 학교 자료에 없어 HDH가 정한 값(화면에 "확인 필요"). 없으면 빈 배열 */
    unverified: string[];
    department: string | null;
    /** 핵심역량을 다른 운영분에서 가져왔으면 그 안내(작은 글씨). 없으면 null */
    competenciesNote: string | null;
    /** 역량 칩(D-011): 역량 id(색)와 이름 */
    competencyTags: { id: string; name: string }[];
  }[];
  plan: {
    title: string;
    terms: {
      term: number;
      label: string;
      /** 이 학기에 계획한 포인트 */
      points: number;
      /** 이 학기에 인정되는 포인트(넘어온 포인트 포함, 한도 이하) */
      recognized: number;
      cap: number;
      cumulative: number;
      /** 학기 한도와 이월 한도를 넘겨 사라지는 포인트 */
      lost: number;
      /** 앞 학기에서 넘어온 포인트 · 다음 학기로 넘어가는 포인트(차트의 이월 화살표, D-014) */
      carriedIn: number;
      carriedOut: number;
      /** 이월 안내(넘어온 포인트, 다음 학기로 넘어가는 포인트, 사라지는 포인트) */
      notes: string[];
      items: { name: string; points: number; status: ItemStatus; programId?: string }[];
    }[];
    /** 앞으로 학기에 인정될 포인트(학기 한도와 이월 규정대로 센다) */
    planned: number;
    /** 지금까지 받은 포인트 + 계획한 포인트 */
    projected: number;
    shortfall: number;
    /** 프로그램을 정하지 않은 칸의 포인트 */
    generic: number;
    /** 학기 한도와 이월 한도를 넘겨 사라지는 포인트의 합(포인트 요약의 주의 칩) */
    lost: number;
    status: string;
    tone: 'ok' | 'warn';
    /** fill: 모자란 만큼 채우기가 먼저, replace: 다 채웠고 다시 짤 수만 있음, null: 할 것 없음 */
    action: 'fill' | 'replace' | null;
    /** 마지막 계획 학기에 졸업하면 활동이 인정되는 마감(졸업예정자). 규칙에 없으면 null */
    deadline: string | null;
  };
  /** 지난 학기에서 넘어와 다음 학기에 들어갈 포인트 안내. 없으면 null */
  pendingCarry: string | null;
  notes: string[];
}

export function competencyRows(student: Student, catalog: ExCatalog = loadExCatalog()): CompetencyRow[] {
  const points = student.competencyPoints;
  if (!points) return [];
  const weak = new Set(weakestCompetencies(catalog, points));
  return catalog.competencies.map((c) => ({ id: c.id, name: c.name, points: points[c.id] ?? 0, weak: weak.has(c.id) }));
}

function reasonText(cur: Curriculum, catalog: ExCatalog, r: RecommendReason): string {
  switch (r.kind) {
    case 'unit':
      return ko.extracurricular.reason.unit(unitName(cur, r.unit));
    case 'keyword':
      return ko.extracurricular.reason.keyword(r.keywords);
    case 'job':
      return ko.extracurricular.reason.job(r.keywords);
    case 'competency':
      return ko.extracurricular.reason.competency(r.competencies.map((id) => catalog.competencies.find((c) => c.id === id)?.name ?? id));
  }
}

const dotted = (date: string) => date.replaceAll('-', '.');
/** "01-10" → "1월 10일" */
const monthDayOf = (md: string) => {
  const [m, d] = md.split('-').map(Number);
  return `${m}월 ${d}일`;
};

/** 학교 자료에 없어 HDH가 정한 값의 안내 */
export function unverifiedNotes(p: ExProgram): string[] {
  const u = ko.extracurricular.unverified;
  return [...(p._unverified ?? []).map((k) => u[k]), ...(p.pointsNote ? [u.pointsRange(p.pointsNote)] : [])];
}

const pointsText = (p: Pick<ExProgram, 'points' | 'pointsNote'>) => p.pointsNote ?? String(p.points);

export interface CertificationsViewModel {
  items: {
    id: string;
    name: string;
    issuer: string;
    applyUrl: string;
    /** 다음 접수 한 줄과 색 */
    next: { tone: 'success' | 'info' | 'gray'; text: string };
    /** 어느 소개 페이지에 나왔는지 */
    listedBy: string;
    /** 링크 이름: 원서접수·시험일정 페이지면 "신청하기", 기관 첫 화면이면 "기관 홈페이지" */
    applyLabel: string;
    /** 링크 옆 안내(예: "전체일정표 탭에서 확인"). 없으면 null */
    scheduleHint: string | null;
    /** 교외 비교과 배점표로 셈한 포인트 */
    points: string;
    /** 등급을 몰라 포인트를 확인해야 함 */
    pointsCheck: boolean;
    /** 등록민간자격 안내 등 */
    pointsNote: string | null;
    /** 시행기관 원문(_source)과 맞춰 본 날 한 줄(예: "2026.11.26 시행기관 원문 기준") */
    checkedAt: string;
    /** 시행기관 공식 페이지(출처)와 링크 이름 */
    source: { url: string; label: string };
    /** 아직 확인하지 못한 내용이 남아 있으면 "확인 필요" 표시, 없으면 null */
    needsCheck: string | null;
    /** 옛 이름(이름이 바뀐 자격), 없으면 null */
    aliases: string | null;
  }[];
  /** 목록이 비었을 때 문장 */
  empty: string;
  basis: string;
  /** 포인트 신청 안내와 링크 */
  claim: { text: string; link: string; url: string };
  pointsBasis: string;
  /** 어학·한국사 성적 포인트 표 */
  language: { title: string; rule: string; rows: { name: string; levels: string; check: boolean }[] };
}

/** 배점표로 셈한 자격증 포인트 → 한 줄 */
export function certPointsText(p: CertPoints): string {
  const c = ko.certifications;
  switch (p.kind) {
    case 'fixed':
      return p.upToGrade ? c.pointsUpTo(p.points) : c.points(p.points);
    case 'by-grade':
      return c.pointsByGrade(p.grades);
    case 'per-subject':
      return c.pointsPerSubject(p.perSubject, p.fourPlus);
    case 'unknown':
      return c.pointsUnknown;
  }
}

/** 어학·한국사 성적 포인트 표(배점표 어학·검정) */
export function languageRows(table: OutsidePoints = loadOutsidePoints()) {
  return pointGroups('어학·검정', table).map((g) => ({ name: g.category || g.type, levels: ko.certifications.levels(g.levels), check: g.check }));
}

/** 학생 조합(제1·제2트랙, 부전공, 마이크로디그리)의 소개 페이지에 적힌 자격증과 다음 접수. today는 YYYY-MM-DD */
export function buildCertificationsViewModel(student: Student, today: string, catalog: CertCatalog = loadCertCatalog(), points: OutsidePoints = loadOutsidePoints()): CertificationsViewModel {
  const c = ko.certifications;
  const units = [student.slots.primary, student.slots.secondary, student.slots.minor, ...student.additions.map((a) => a.unit)].filter((u): u is string => !!u);
  const items = certificationsForUnits(catalog, units).map(({ certification: cert, listedBy }) => {
    const n = nextExam(catalog, cert.id, today);
    const next =
      n.kind === 'apply-open'
        ? { tone: 'success' as const, text: c.applyOpen(n.session.applyTo) }
        : n.kind === 'upcoming'
          ? { tone: 'info' as const, text: c.upcoming(n.session.applyFrom, n.session.examDate) }
          : n.kind === 'coursework'
            ? { tone: 'info' as const, text: c.coursework }
            : { tone: 'gray' as const, text: c.notAnnounced(n.lastYear) };
    const pts = certPoints(cert, points);
    return {
      id: cert.id,
      name: cert.name,
      issuer: cert.issuer,
      applyUrl: cert.applyUrl,
      next,
      listedBy: c.listedBy(listedBy),
      applyLabel: cert.applyUrlKind === 'home' ? c.homepage : c.apply,
      scheduleHint: cert.scheduleHint ? c.scheduleHint[cert.scheduleHint] : null,
      points: certPointsText(pts),
      pointsCheck: pts.kind === 'unknown' || (pts.kind === 'fixed' && pts.upToGrade),
      pointsNote: cert.kind === 'private' ? c.privateNote : null,
      checkedAt: c.checkedAt(dotted(cert.checkedAt ?? catalog.scheduleCheckedAt)),
      source: { url: cert._source, label: c.sourceLink },
      needsCheck: cert._unverified ? c.needsCheck : null,
      aliases: cert.aliases.length > 0 ? c.aliases(cert.aliases) : null,
    };
  });
  return {
    items,
    empty: c.empty,
    basis: c.basis(dotted(catalog.checkedAt), dotted(catalog.scheduleCheckedAt)),
    claim: { text: c.claim, link: c.claimLink, url: points.claimUrl },
    pointsBasis: c.pointsBasis(dotted(points.asOf)),
    language: { title: c.languageTitle, rule: c.languageRule, rows: languageRows(points) },
  };
}

export interface RecruitingViewModel {
  title: string;
  items: { no: string; name: string; meta: string; deadline: string; urgent: boolean; run: string; certified: boolean; competencies: string; competencyTags: { id: string; name: string }[]; url: string }[];
  empty: string | null;
  basis: string;
  listLink: string;
  listUrl: string;
}

/** 스마트자기관리시스템 모집 목록 가운데 오늘(YYYY-MM-DD) 신청할 수 있는 것. 마감이 가까운 순 */
export function buildRecruitingViewModel(today: string, catalog: ExCatalog = loadExCatalog()): RecruitingViewModel {
  const r = ko.extracurricular.recruiting;
  const asOf = dotted(catalog.recruiting.asOf);
  const items = openRecruiting(catalog, today).map(({ item, daysLeft }) => ({
    no: item.no,
    name: item.name,
    meta: r.meta(item.points, item.applyUnit, item.department),
    deadline: r.deadline(daysLeft),
    urgent: daysLeft <= 3,
    run: r.run(item.runPeriod.from, item.runPeriod.to),
    certified: item.certified,
    competencies: item.competencies.map((id) => catalog.competencies.find((c) => c.id === id)?.name ?? id).join('·'),
    competencyTags: item.competencies.map((id) => ({ id, name: catalog.competencies.find((c) => c.id === id)?.name ?? id })),
    url: item.url,
  }));
  return { title: r.title, items, empty: items.length === 0 ? r.empty(asOf) : null, basis: r.basis(asOf), listLink: r.listLink, listUrl: catalog.recruiting.listUrl };
}

export interface TalentViewModel {
  areas: {
    id: string;
    label: string;
    points: number;
    pointsNeeded: number;
    pointsText: string;
    programs: number;
    programsNeeded: number;
    programsText: string;
    done: boolean;
    status: string;
    /** 교과 조건 안내(교양 기준 교과목, 캡스톤디자인·종합설계, 평점) */
    courses: string;
    /** 이름이 맞은 지정 프로그램. 없으면 null */
    matched: string | null;
    /** 그 영역 지정 프로그램 목록 */
    designated: string;
  }[];
  rule: string;
  countNote: string;
  source: { text: string; url: string };
  scholarship: { title: string; text: string; status: string | null };
}

/** 한성인재인증 영역별 비교과 진행과 한성도전장학금 안내. extraNames: 기록한 운영 기록 이름(operatedViewModel operatedNames) */
export function buildTalentViewModel(student: Student, catalog: ExCatalog = loadExCatalog(), extraNames: string[] = []): TalentViewModel {
  const t = ko.extracurricular.talent;
  const sc = ko.extracurricular.scholarship;
  const nameOf = (id: string) => catalog.competencies.find((c) => c.id === id)?.name ?? id;
  const rules = new Map(catalog.talent.areas.map((a) => [a.id, a]));
  const areas = talentProgress(student, catalog, extraNames).map((a) => ({
    id: a.id,
    label: t.area(a.name, a.competencies.map(nameOf)),
    points: a.points,
    pointsNeeded: a.pointsNeeded,
    pointsText: t.points(a.points, a.pointsNeeded),
    programs: a.programs,
    programsNeeded: a.programsNeeded,
    programsText: t.programs(a.programs, a.programsNeeded),
    done: a.done,
    status: a.done ? t.done : t.left(Math.max(0, a.pointsNeeded - a.points), Math.max(0, a.programsNeeded - a.programs)),
    courses: t.courses(rules.get(a.id)?.liberalCourses.map((c) => c.name) ?? [], catalog.talent.majorCourses, catalog.talent.minGpa),
    matched: a.matched.length > 0 ? t.matched(a.matched) : null,
    designated: t.designated(rules.get(a.id)?.programs.map((p) => p.name) ?? []),
  }));
  const next = student.completedTerms + 1;
  return {
    areas,
    rule: t.rule(catalog.talent.pointsPerArea, catalog.talent.programsPerArea),
    countNote: t.countNote,
    source: { text: t.source, url: t.sourceUrl },
    // 한성도전장학금: 7학기 차 이내(비교과_포인트_규정_2026.md 6)
    scholarship: { title: sc.title, text: sc.text, status: next <= SCHOLARSHIP_MAX_TERM ? sc.eligible(next) : sc.notEligible(next) },
  };
}

/** 한성도전장학금 대상 학기 차(7학기 차 이내) */
export const SCHOLARSHIP_MAX_TERM = 7;

export interface OutsideViewModel {
  title: string;
  empty: string;
  contest: { title: string; columns: string[]; rows: { scope: string; points: number[] }[] };
  other: string[];
  claim: { text: string; link: string; url: string };
  basis: string;
}

const maxOf = (note?: string) => {
  const m = /학기 최대 (\d+)/.exec(note ?? '');
  return m ? Number(m[1]) : null;
};

/** 대외활동 칸: 목록은 아직 없고(형식만), 배점표의 공모전·대회 포인트와 그 밖의 활동 포인트를 보여 준다 */
export function buildOutsideViewModel(table: OutsidePoints = loadOutsidePoints()): OutsideViewModel {
  const o = ko.outside;
  const c = ko.certifications;
  const contests = pointGroups('전시·공모전·기타', table).filter((g) => g.type === '공모전·대회');
  const columns = contests[0]?.levels.map((l) => l.condition) ?? [];
  const other = pointGroups('전시·공모전·기타', table).find((g) => g.type === '기타 활동');
  const volunteer = pointGroups('봉사활동', table).find((g) => g.type === '교외봉사');
  return {
    title: o.title,
    empty: o.empty,
    contest: { title: o.contestTitle, columns, rows: contests.map((g) => ({ scope: g.category, points: columns.map((col) => g.levels.find((l) => l.condition === col)?.points ?? 0) })) },
    other: [
      ...(other ? [o.other(other.levels[0].points, maxOf(other.note))] : []),
      ...(volunteer ? [o.volunteer(volunteer.levels[0].points, maxOf(volunteer.note))] : []),
    ],
    claim: { text: c.claim, link: c.claimLink, url: table.claimUrl },
    basis: c.pointsBasis(dotted(table.asOf)),
  };
}

export function buildActivitiesViewModel(
  student: Student,
  roadmap: Roadmap,
  cur: Curriculum,
  catalog: ExCatalog = loadExCatalog(),
  check: RoadmapCheck = checkRoadmap(student, roadmap, cur),
): ActivitiesViewModel {
  const x = ko.extracurricular;
  const target = check.projected?.report.extracurricular.target ?? 800;
  const cap = check.projected?.report.extracurricular.perTermCap ?? 200;
  const carryCap = check.projected?.report.extracurricular.carryOverCap ?? 0;
  // 졸업 인정 누계는 엔진 값 하나(AE-1): 지난 학기에서 넘어온 이월은 이번 학기 포인트로 이미 들어 있다(비교과 포인트 6220·FAQ 6148)
  const now = assess(student, cur).report.extracurricular;
  const earned = now.earned;
  const carriedCounted = now.carriedCounted;
  const first = student.completedTerms + 1;

  const competencies = competencyRows(student, catalog);
  const weak = competencies.filter((c) => c.weak).map((c) => c.name);

  // 다 채운 학생에게는 점수를 채우는 추천 대신 희망 직무와 키워드가 맞는 활동만(없으면 원래 추천 그대로)
  const done = earned >= target;
  const forJob = done ? recommendForRoadmap(roadmap, student, cur, Number.POSITIVE_INFINITY, catalog).filter((r) => r.reasons.some((reason) => reason.kind === 'job')).slice(0, RECOMMEND_LIMIT) : [];
  const recommendations = (forJob.length > 0 ? forJob : recommendForRoadmap(roadmap, student, cur, undefined, catalog)).map((r) => ({
    id: r.program.id,
    name: r.program.name,
    meta: x.meta(r.program.type, pointsText(r.program), x.offered(r.program.offered)),
    reasons: r.reasons.map((reason) => reasonText(cur, catalog, reason)),
    when: x.firstTerm(termLabel(r.firstTerm)),
    inRoadmap: r.inRoadmap,
    unverified: unverifiedNotes(r.program),
    department: r.program.department ?? null,
    competenciesNote: r.program.competenciesNote ? x.competenciesNote(r.program.competenciesNote) : null,
    competencyTags: r.program.competencies.map((id) => ({ id, name: catalog.competencies.find((c) => c.id === id)?.name ?? id })),
  }));

  // 학기별 인정(check)은 이번 학기로 넘어온 이월을 이번 학기 인정분에 넣어 세므로, 누계는 이월 전 값에서 시작한다
  let cumulative = earned - carriedCounted;
  let generic = 0;
  const future = check.terms.filter((t) => t.term >= first);
  const terms = future.map((t) => {
    const items = (roadmap.terms.find((rt) => rt.term === t.term)?.items ?? []).flatMap((i) =>
      i.kind === 'activity' && i.status !== 'dropped' ? [{ name: i.name, points: i.points, status: i.status, ...(i.programId ? { programId: i.programId } : {}) }] : [],
    );
    generic += items.filter((i) => !i.programId && i.name === GENERIC_ACTIVITY && i.status === 'planned').reduce((a, i) => a + i.points, 0);
    cumulative += t.recognized;
    const lost = t.points + t.carriedIn - t.recognized - t.carriedOut;
    const notes = [
      ...(t.carriedIn > 0 ? [x.carriedIn(t.carriedIn)] : []),
      ...(t.carriedOut > 0 ? [x.carriedOut(t.carriedOut)] : []),
      ...(lost > 0 ? [x.lostPoints(lost)] : []),
    ];
    return { term: t.term, label: t.label, points: t.points, recognized: t.recognized, cap: t.pointCap, cumulative, lost, carriedIn: t.carriedIn, carriedOut: t.carriedOut, notes, items };
  });
  const planned = future.reduce((a, t) => a + t.recognized, 0) - carriedCounted;
  // 이번 학기에 한도를 넘겨 다음 학기로 넘어갈 포인트(있으면 숫자 옆에 "+n점은 다음 학기에 들어가요")
  const pendingCarry = future.find((t) => t.term === first)?.carriedOut ?? 0;
  const shortfall = check.shortfall?.points ?? Math.max(0, target - earned - planned);
  const lastLabel = terms.at(-1)?.label ?? termLabel(first);

  const status =
    done ? x.status.done(target) : shortfall > 0 ? x.status.short(shortfall) : generic > 0 ? x.status.generic(generic) : x.status.ok(earned + planned, lastLabel);
  const action = done ? null : shortfall > 0 || generic > 0 ? 'fill' : 'replace';
  const rules = check.projected?.report.extracurricular;
  const lastTerm = terms.at(-1)?.term;
  const deadlineMd = lastTerm !== undefined ? rules?.graduatingDeadline?.[semesterOf(student, lastTerm)] : undefined;

  return {
    earned,
    target,
    remaining: Math.max(0, target - earned),
    perTermCap: cap,
    competencies,
    competencyMax: Math.max(1, ...competencies.map((c) => c.points)),
    weakNote: weak.length > 0 ? x.weakNote(weak) : null,
    doneLine: done ? x.doneLine(target, earned) : null,
    plannedLine: done || planned <= 0 ? null : shortfall > 0 ? x.plannedPart(planned, shortfall) : x.plannedAll,
    recommendTitle: forJob.length > 0 ? x.recommendJobTitle : x.recommendTitle,
    recommendations,
    plan: {
      title: x.planTitle(target),
      terms,
      planned,
      projected: earned + planned,
      shortfall,
      generic,
      lost: terms.reduce((a, t) => a + t.lost, 0),
      status,
      tone: action === 'fill' ? 'warn' : 'ok',
      action,
      deadline: deadlineMd && lastTerm !== undefined ? x.graduatingDeadline(termLabel(lastTerm), monthDayOf(deadlineMd)) : null,
    },
    pendingCarry: pendingCarry > 0 ? x.pendingCarry(pendingCarry) : null,
    notes: [x.carryRule(cap, carryCap, rules?.finalTermCap ?? null, rules?.finalTermFrom ?? null), x.basis(dotted(catalog.updatedAt))],
  };
}
