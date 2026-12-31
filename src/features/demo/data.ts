// 프로토타입 데이터.
// 학점·이수구분·졸업 시기·로드맵 점검은 계산 모듈(src/lib)이 하고, 아직 학교 자료가 없는 것(역량별 활동, 커뮤니티 글, 관리자 통계)은 가상 값으로 둔다. 트랙 추천은 lib/recommend가 센다(AL-1).
import { loadDirectory } from '@/lib/curriculum/directory';
import { BundleError, matchInVersion, selectBundle } from '@/lib/curriculum/load';
import { clientSchoolData, DEMO_ENROLLMENTS } from '@/lib/school';
import type { Area, Category, Student } from '@/lib/curriculum/schema';
import { applyChange, assess, hasPassed, passedCodes as enginePassed, type Assessment, type Change } from '@/lib/engine';
import { calendarOf, checkRoadmap, confirmSlots, draftPlan, inProgressOf, isAttending, kmoocDeadlineOn, kmoocTodos, openSlots, regularTermsLeft, seasonalWishes, semesterOf, withCombination, withInProgress, type InProgressCourse, type PlanItem, type PlanTerm, type Roadmap, type SeasonalWish } from '@/lib/roadmap';
import { seasonalWishTime } from '@/lib/calendar/seasonal';
import { currentSemester, loadCalendar, nextPeriod, schoolDate, sessionTermOf } from '@/lib/calendar';
import { addRest, changeCredits, changeCreditsOf, referenceRoadmap, restItems } from '@/lib/change';
import { goalCourseCodes } from '@/lib/career/goalCourses';
import type { TopicId } from '@/lib/consult';
import { plannedChangeTodo } from '@/features/calendar/viewModel';
import { ko } from '@/content/ko';
import { nextApplicationText } from '@/features/change/viewModel';
import type { Destination, StudentId } from './state';

/** 교육과정(Git JSON). 학교 데이터 연결 자리(src/lib/school)를 거쳐 받는다 */
export const cur = clientSchoolData().curriculum.current();
/** 학교 홈페이지의 전체 트랙·학과 목록(단위 고르기 화면의 묶음·검색·아직 지원하지 않는 단위) */
export const directory = loadDirectory();
export const courseName = (code: string) => cur.catalog.get(code)?.name ?? code;
export const courseCredits = (code: string) => cur.catalog.get(code)?.credits ?? 3;
export const unitName = (id?: string) => (id ? (cur.units.get(id)?.name ?? id) : '');
export const offeredText = (code: string) => {
  const o = cur.catalog.get(code)?.offered ?? [1, 2];
  return o.length === 2 ? '매 학기 열려요' : `${o[0]}학기에만 열려요`;
};
export const passedCodes = (s: Student) => enginePassed(cur, s);
/** 브라우저의 오늘 날짜(YYYY-MM-DD). 계산 모듈에는 이 값을 인자로 넘긴다(lib 안에서는 날짜를 읽지 않는다) */
/** 오늘(한국 날짜, D-016 P-2). 기기 시간대가 달라도 학교 마감일과 같은 날짜로 센다(lib/calendar/today.ts) */
export const todayIso = () => schoolDate(Date.now());
export { eul, eun, gwa, ieyo, iga, ro } from '@/content/korean';

/** 다음 학기가 1학기인지 2학기인지(휴학으로 순번과 달력이 어긋나도 맞게 센다) */
export const nextSemester = (s: Student): 1 | 2 => semesterOf(s, s.completedTerms + 1);

/**
 * 다음 학기에 들을 수 있는(개설 학기와 선수과목이 맞는) 남은 전공기초·전공필수 과목.
 * 같은 과목이 두 전공의 필수이면(예: 노동경제학) 한 번만 넣고 자리 이름을 함께 적는다.
 */
export function requiredForNextTerm(s: Student, a: Assessment) {
  const bundle = selectBundle(cur, s);
  const passed = passedCodes(s);
  const sem = nextSemester(s);
  const out: { code: string; slotLabel: string; unitName: string; category: Category; followers: number }[] = [];
  a.report.slots.forEach((slot, i) => {
    const v = bundle.slots[i].version;
    for (const code of slot.missingRequired) {
      const offered = cur.catalog.get(code)?.offered ?? [1, 2];
      // 수업계획서 선수과목(source 있음)은 권장이라 막지 않는다
      const pre = v.prerequisites.find((p) => p.course === code && !p.source);
      const ready = !pre || pre.requires.every((r) => hasPassed(cur, passed, r));
      if (!offered.includes(sem) || !ready) continue;
      const category = v.courses.find((c) => c.code === code)!.category;
      const followers = v.prerequisites.filter((p) => p.requires.includes(code)).length;
      const label = slotLabel(slot.unitKind, slot.role);
      const same = out.find((x) => x.code === code);
      if (same) same.slotLabel = `${same.slotLabel}·${label}`;
      else out.push({ code, slotLabel: label, unitName: slot.unitName, category, followers });
    }
  });
  return out;
}

/** 전공마다 더 채워야 할 전공기초·전공필수 학점(0이면 뺀다). 남은 과목이 이보다 많으면 그 가운데에서 골라 듣는다 */
export function requiredGaps(a: Assessment): { slotLabel: string; credits: number }[] {
  return a.report.slots
    .map((slot) => ({
      slotLabel: slotLabel(slot.unitKind, slot.role),
      credits: Math.max(0, slot.byCategory.전공기초.required - slot.byCategory.전공기초.earned) + Math.max(0, slot.byCategory.전공필수.required - slot.byCategory.전공필수.earned),
    }))
    .filter((g) => g.credits > 0);
}

export interface NextRequired {
  /** 로드맵 어디에도 없어 골라야 할 과목 */
  open: ReturnType<typeof requiredForNextTerm>;
  /** 다음 학기 칸에 이미 넣어 둔 과목 */
  planned: ReturnType<typeof requiredForNextTerm>;
  /** 이번 학기까지 마쳤다고 볼 때 전공마다 남은 전공기초·전공필수 학점 */
  gaps: { slotLabel: string; credits: number }[];
}

/**
 * 다음 학기의 전공기초·전공필수(D-058). 이번 학기 수강 중 과목은 마쳤다고 보고, 그다음 학기에 열리는 것만 센다.
 * 로드맵이 남은 필수 학점을 이미 다 채웠으면 더 고를 것이 없다(open이 빈다).
 */
export function nextRequired(s: Student, a: Assessment, roadmap: Pick<Roadmap, 'terms'> | null): NextRequired {
  const now = roadmap ? inProgressOf(s, roadmap) : [];
  const base = now.length > 0 ? withInProgress(s, now, cur) : s;
  const judged = now.length > 0 ? assess(base, cur) : a;
  const all = requiredForNextTerm(base, judged);
  const gaps = requiredGaps(judged);
  const next = base.completedTerms + 1;
  const placed = new Map((roadmap?.terms ?? []).filter((t) => t.term >= next).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [[i.code, t.term] as const] : []))));
  const missing = new Set(judged.report.slots.flatMap((x) => x.missingRequired));
  const covered = [...missing].filter((c) => placed.has(c)).reduce((sum, c) => sum + courseCredits(c), 0);
  const need = gaps.reduce((sum, g) => sum + g.credits, 0);
  return { open: covered >= need ? [] : all.filter((r) => !placed.has(r.code)), planned: all.filter((r) => placed.get(r.code) === next), gaps };
}

export function slotLabel(kind: string, role: string) {
  if (kind === 'track') return role === 'primary' ? '제1트랙' : role === 'secondary' ? '제2트랙' : '부전공';
  return role === 'primary' ? '학과 전공' : role === 'secondary' ? '제2전공' : '부전공';
}

/** 같은 과목이 두 단위에서 이수구분이 다른 경우(트랙마다 다른 전공필수·전공선택) */
export function categoryDifferences(s: Student) {
  const bundle = selectBundle(cur, s);
  if (bundle.slots.length < 2) return [];
  const [a, b] = bundle.slots;
  return a.version.courses
    .map((c) => ({ code: c.code, inA: c.category, inB: b.version.courses.find((x) => x.code === c.code)?.category }))
    .filter((x): x is { code: string; inA: Category; inB: Category } => !!x.inB && x.inA !== x.inB)
    .map((x) => ({ ...x, aName: a.unit.name, bName: b.unit.name }));
}

// ---------- 로드맵 만들기 ----------
const newId = () => `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * 성적표의 학기("2025-1")를 학기 순번으로. 휴학한 학기는 순번에 들어가지 않으므로
 * 기록에 나온 학기를 오래된 순으로 세어 순번을 매긴다.
 */
export function ordinalOf(s: Student, term: string): number {
  const recorded = [...new Set(s.records.filter((r) => !r.season).map((r) => r.term))].sort();
  const i = recorded.indexOf(term);
  if (i >= 0 && recorded.length === s.completedTerms) return i + 1;
  const [y, sem] = term.split('-').map(Number);
  return (y - s.admissionYear) * 2 + sem - (s.entrySemester - 1);
}

/** 계절학기 과목이 놓일 학기: 그 학기까지 다닌 정규 학기 수 */
export const seasonHome = (s: Pick<Student, 'records'>, term: string): number => new Set(s.records.filter((r) => !r.season && r.term <= term).map((r) => r.term)).size;

/** 지난 학기는 이수 내역으로 채운다(마친 과목). */
function pastTerms(s: Student): PlanTerm[] {
  const by = new Map<number, PlanItem[]>();
  for (const r of s.records) {
    // 휴학 중에 들은 계절학기는 그 앞에 다닌 학기 아래에 둔다
    const t = r.season ? Math.max(1, seasonHome(s, r.term)) : ordinalOf(s, r.term);
    if (t < 1 || t > s.completedTerms) continue;
    by.set(t, [...(by.get(t) ?? []), { kind: 'course', code: r.code, area: r.area ?? 'free', status: 'done', ...(r.season ? { season: r.season } : {}) }]);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([term, items]) => ({ term, items }));
}

/**
 * 가상 학생마다 학기 목표와 학사제도·교외활동 계획을 사람이 쓴 것처럼 더한다.
 * 비교과는 초안이 맞춤 프로그램(src/data/extracurricular/programs.json)으로 이미 채워 두므로 여기서 넣지 않는다.
 */
const EXTRAS: Partial<Record<StudentId, Record<number, { goal?: string; items?: PlanItem[] }>>> = {
  kim: {
    6: { goal: '계량경제학으로 데이터 분석 기본기 다지기', items: [{ kind: 'external', name: '데이터분석 준전문가(ADsP) 준비', status: 'planned' }] },
    7: { goal: '금융 실무 과목과 인턴 준비', items: [{ kind: 'external', name: '금융권 하계 인턴 지원', status: 'planned' }] },
    8: { goal: '캡스톤으로 포트폴리오 완성', items: [{ kind: 'program', name: '졸업종합시험', status: 'planned' }] },
  },
  park: {
    5: { goal: '침해대응 기본기', items: [{ kind: 'external', name: '정보보안기사 필기', status: 'planned' }] },
    6: { items: [{ kind: 'program', name: '개인정보보호 실무 마이크로디그리', status: 'planned' }] },
    7: { goal: '현장 경험', items: [{ kind: 'external', name: '보안관제 인턴', status: 'planned' }] },
  },
  han: {
    6: { goal: '데이터베이스·알고리즘으로 탐지 모델 기초', items: [{ kind: 'external', name: '데이터분석 준전문가(ADsP) 응시', status: 'planned' }] },
    7: { goal: '부전공 신청 여부 결정, 보안 과목 정리', items: [{ kind: 'external', name: '정보보안기사 필기', status: 'planned' }, { kind: 'program', name: '부전공(융합보안학과) 신청 상담', status: 'planned' }] },
    8: { goal: '캡스톤을 이상거래 탐지 주제로', items: [{ kind: 'external', name: '금융보안 인턴 지원', status: 'planned' }, { kind: 'program', name: '졸업종합시험', status: 'planned' }] },
  },
  lee: {
    2: { goal: '트랙 탐색, 희망 조합 정하기', items: [{ kind: 'program', name: '전공탐색 길라잡이 상담', status: 'planned' }] },
    3: { goal: '역사·영미문화 기초 과목 성적 관리', items: [{ kind: 'external', name: '토익 응시', status: 'planned' }] },
    5: { items: [{ kind: 'program', name: '내가 그린 학기(현장 프로젝트)', status: 'planned' }] },
    6: { items: [{ kind: 'external', name: '박물관 전시 해설 봉사(교외)', status: 'planned' }] },
  },
  song: {
    6: { goal: '복학 학기: 수강 중 21학점(학점이월 3학점 포함), 트랙변경 신청 준비' },
    7: {
      goal: '제2트랙 변경이 받아들여지면 융합보안 전공필수부터',
      items: [
        { kind: 'external', name: '정보보안기사 필기', status: 'planned' },
        { kind: 'external', name: 'SAS Certification 준비', status: 'planned' },
        { kind: 'activity', name: '2026년도 1학기 인공지능을 활용한 기초통계', points: 10, programId: 'p26-59dd8723', status: 'planned' },
      ],
    },
    8: {
      goal: '이상거래탐지(FDS) 주제로 캡스톤, 졸업',
      items: [
        { kind: 'external', name: '금융보안·자금세탁방지(AML) 직무 인턴 지원', status: 'planned' },
        { kind: 'activity', name: '기업·금융 리서치 경진 대회', points: 30, programId: 'p26-cb6fff62', status: 'planned' },
        { kind: 'activity', name: '2026학년도 2학기 기업경제분석/금융데이터분석 경제금융투자트랙 연합 학술워크샵', points: 20, programId: 'p26-6a38b25d', status: 'planned' },
      ],
    },
  },
  choi: {
    6: { goal: 'UX 리서치와 프로토타입 포트폴리오', items: [{ kind: 'external', name: 'UX 디자인 공모전 참가', status: 'planned' }] },
    7: { goal: '실무 프로젝트 경험', items: [{ kind: 'external', name: '디자인 에이전시 하계 인턴 지원', status: 'planned' }] },
    8: { goal: '캡스톤으로 포트폴리오 완성', items: [{ kind: 'program', name: '졸업작품 심사', status: 'planned' }] },
  },
};

const AFTER: Partial<Record<StudentId, Roadmap['afterGraduation']>> = {
  kim: [
    { year: 1, text: '은행·증권사 데이터 직무로 입사, SQL과 대시보드 업무' },
    { year: 3, text: '금융 데이터 분석 자격 취득, 리스크 모델 프로젝트' },
    { year: 5, text: '데이터 기반 금융상품 기획으로 이동' },
  ],
  park: [
    { year: 1, text: '보안관제 업무로 시작' },
    { year: 3, text: '침해사고 대응팀으로 이동, 디지털 포렌식 자격 준비' },
  ],
  lee: [],
  choi: [
    { year: 1, text: '서비스 회사 UX 디자이너로 입사, 화면 설계와 사용성 테스트' },
    { year: 3, text: '디자인 시스템 운영과 리서치 담당' },
  ],
  song: [
    { year: 1, text: '금융회사 이상거래탐지(FDS)·자금세탁방지(AML) 분석 업무로 입사' },
    { year: 3, text: '탐지 룰과 거래 데이터 분석 고도화' },
  ],
  han: [
    { year: 1, text: '금융회사 이상거래탐지(FDS) 운영 업무로 입사' },
    { year: 3, text: '탐지 룰과 모델 고도화 프로젝트 참여' },
    { year: 5, text: '금융보안 데이터 분석 담당으로 성장' },
  ],
};

function decorate(id: StudentId, terms: PlanTerm[], first: number): PlanTerm[] {
  return terms.map((t) => {
    const extra = EXTRAS[id]?.[t.term];
    if (!extra || t.term < first) return t;
    return { ...t, goal: extra.goal ?? t.goal, items: [...t.items, ...(extra.items ?? [])] };
  });
}

/** 지난 학기에 계획했지만 듣지 못한 과목(달성률 예시). 김상상은 3학년 1학기에 머신러닝 활용 경제분석을 계획했다가 수강신청에 실패했다. */
/** 날짜와 상관없이 이번 학기 과목을 이미 수강신청한 학생(학기 중 모니터링 예시) */
const ENROLLED_NOW: Partial<Record<StudentId, true>> = { han: true };

const MISSED: Partial<Record<StudentId, { term: number; code: string; area: 'primary' | 'secondary' }>> = { kim: { term: 5, code: 'R010108', area: 'primary' } };


/** 지금 실제로 듣고 있는 과목(성적 전). 학교 데이터 연결 자리의 demo 구현이 갖고 있다(src/lib/school/demo.ts DEMO_ENROLLMENTS) */
export const IN_PROGRESS: Partial<Record<StudentId, InProgressCourse[]>> = DEMO_ENROLLMENTS;

/**
 * 지금 듣고 있는 과목코드 없는 강좌(직접 입력 과목, K-1). 송바름(가상 학생)의 K-MOOC 데이터 시각화 기초: 자율교양 P/F, 수강신청 학점 밖.
 * 인정 학점은 교양교육위원회 심의 뒤 정해져 0학점(심의 전)으로 둔다.
 */
export const IN_PROGRESS_CUSTOM: Partial<Record<StudentId, PlanItem[]>> = {
  song: [{ kind: 'custom', id: 'custom-kmooc-data-viz', name: '데이터 시각화 기초(K-MOOC)', credits: 0, source: 'kmooc', recognition: 'liberal', majorApproved: false, slot: 'primary', grade: 'P', status: 'enrolled' }],
};

/**
 * 학생의 지금 조합으로 만든 첫 로드맵(대표, 자동 배치 결과로 채움). enrolled를 주면(내 정보 온보딩 3단계) 그 과목을 이번 학기 수강 중으로 넣는다.
 * 다음에 다닐 학기가 이번 학기(학사일정, thisSemester)면 그 학기 과목은 수강 중으로 둔다(AK-2: 계획 · 달성률 0%로 보이지 않게).
 */
export function buildInitialRoadmap(id: StudentId, s: Student, enrolled?: InProgressCourse[], today: string = todayIso()): Roadmap {
  const inProgress = enrolled && enrolled.length > 0 ? enrolled : IN_PROGRESS[id];
  // 지금 듣는 과목이 있으면 그 학기는 수강 중으로 두고, 다 마쳤다고 본 학생으로 다음 학기부터 초안을 채운다
  const draft = inProgress
    ? {
        terms: [
          { term: s.completedTerms + 1, items: [...inProgress.map((c): PlanItem => ({ kind: 'course', code: c.code, area: c.area ?? 'primary', status: 'enrolled' })), ...(IN_PROGRESS_CUSTOM[id] ?? [])] },
          ...draftPlan(withInProgress(s, inProgress, cur), cur).terms,
        ],
      }
    : draftPlan(s, cur);
  const nowCal = calendarOf(s, s.completedTerms + 1);
  const sem = thisSemester(today);
  // 내 정보('me')는 온보딩 3단계에서 직접 넣은 과목만 수강 중이다(자동 초안을 수강 중으로 두지 않는다)
  if (ENROLLED_NOW[id] || (id !== 'me' && !inProgress && nowCal.year === sem.year && nowCal.semester === sem.semester)) {
    const now = draft.terms.find((t) => t.term === s.completedTerms + 1);
    now?.items.forEach((item) => {
      if (item.kind === 'course') item.status = 'enrolled';
    });
  }
  const past = pastTerms(s);
  const m = MISSED[id];
  if (m) past.forEach((t) => t.term === m.term && t.items.push({ kind: 'course', code: m.code, area: m.area, status: 'planned' }));
  const draftRoadmap: Roadmap = {
    id: `r-${id}-main`,
    title: id === 'lee' ? '역사문화큐레이션 + 영미문화콘텐츠' : '기본 계획',
    targetJob: s.targetJob,
    program: s.program,
    slots: s.slots,
    additions: s.additions,
    terms: [...past, ...decorate(id, draft.terms, s.completedTerms + 1)],
    afterGraduation: AFTER[id] ?? [],
    representative: true,
    visibility: 'private',
    origin: { type: 'self' },
    ...(JOB_OF[id] ? { goalJobId: JOB_OF[id] } : {}),
  };
  // 처음 대표 로드맵은 자동 배치 결과(T-1 기준 계획): 지금 조합, 학기당 18학점, 계절학기 없이, 목표 과목 먼저(AE-2). 학기 목표·교외활동 같은 칸은 그대로 둔다
  return referenceRoadmap(s, draftRoadmap, cur, ko.autoPlan.customName, goalCourseCodes(s, draftRoadmap, cur)).roadmap;
}

/**
 * 빈 로드맵에서 시작하기(AO-1): 마친 학기와 지금 듣는 학기만 두고 다음 학기부터 비운다. 1학년이 처음 짜면 여덟 학기가 모두 빈칸이다.
 * chosen이라 자동 배치가 채우지 않는다(lib/change referenceRoadmap). 목표 · 조합은 그대로 두고, 졸업 뒤 계획은 비운다
 */
export function blankRoadmap(s: Pick<Student, 'completedTerms'>, full: Roadmap): Roadmap {
  const now = s.completedTerms + 1;
  const enrolled = full.terms.some((t) => t.term === now && t.items.some((i) => (i.kind === 'course' || i.kind === 'custom') && i.status === 'enrolled'));
  const last = enrolled ? now : s.completedTerms;
  const { afterFor: _after, ...rest } = full;
  void _after;
  return { ...rest, chosen: true, afterGraduation: [], terms: full.terms.filter((t) => t.term <= last).map((t) => (t.term === now ? { term: t.term, items: t.items.filter((i) => i.kind !== 'credits' && !(i.kind === 'activity' && i.status === 'planned')) } : t)) };
}

/** 1학년의 시작(D-088): 고를 것이 없는 필수 교양만 권장 학기에 미리 넣어 둔다. 무엇을 언제 듣는지는 넣을 과목(restItems)과 같은 계산이다. 2학년부터는 빈 로드맵 그대로 */
export function startRoadmap(s: Student, full: Roadmap): Roadmap {
  const blank = blankRoadmap(s, full);
  if (s.completedTerms > 1) return blank;
  let codes: Set<string>;
  try {
    codes = new Set(selectBundle(cur, withCombination(s, blank)).common.liberalRules?.required.flatMap((g) => g.oneOf) ?? []);
  } catch (e) {
    if (!(e instanceof BundleError)) throw e;
    return blank;
  }
  const pins = restItems(s, blank, cur).filter((r) => r.item.kind === 'course' && r.item.area === 'liberal' && codes.has(r.item.code));
  return pins.length > 0 ? addRest(blank, pins) : blank;
}

/**
 * 새로 짜거나 가져온 로드맵에 내 지난 학기와 이번 학기를 그대로 둔다(D-059). 이번 학기에 듣는 과목은 마쳤다고 보고(withInProgress) 다음 학기부터 짠다.
 * make는 그 학생으로 다음 학기부터의 로드맵을 만든다. 이번 학기 과목은 새 조합에서의 자리로 옮긴다
 */
export function withMyTerms(s: Student, current: Pick<Roadmap, 'terms'>, make: (s: Student) => Roadmap): Roadmap {
  const enrolled = inProgressOf(s, current);
  const made = make(withInProgress(s, enrolled, cur));
  if (enrolled.length === 0) return { ...made, terms: [...pastTerms(s), ...made.terms.filter((t) => t.term > s.completedTerms)] };
  let slots: ReturnType<typeof selectBundle>['slots'] = [];
  try {
    slots = selectBundle(cur, withCombination(s, made)).slots;
  } catch (e) {
    // 내 학번에 그 전공의 교육과정이 없는 조합: 과목의 자리는 일반선택으로 두고, 점검이 까닭을 말한다
    if (!(e instanceof BundleError)) throw e;
  }
  const areaOf = (code: string, area: Area): Area => {
    if (area === 'liberal') return area;
    const hit = slots.filter((x) => matchInVersion(cur, x.version, code)).map((x) => x.role);
    return hit.includes(area as (typeof hit)[number]) ? area : (hit[0] ?? 'free');
  };
  const now: PlanTerm = { term: s.completedTerms + 1, items: enrolled.map((c): PlanItem => ({ kind: 'course', code: c.code, area: areaOf(c.code, c.area ?? 'free'), status: 'enrolled' })) };
  return { ...made, terms: [...pastTerms(s), now, ...made.terms.filter((t) => t.term > now.term)] };
}

/** 다른 조합으로 새 로드맵(초안 자동 채우기). current: 이번 학기에 듣는 과목을 읽을 지금 로드맵 */
export function roadmapFromCombination(s: Student, combo: Change, title: string, current: Pick<Roadmap, 'terms'>): Roadmap {
  const changed = applyChange(s, combo);
  return withMyTerms(s, current, (me) => ({
    id: newId(),
    title,
    targetJob: s.targetJob,
    program: changed.program,
    slots: changed.slots,
    additions: changed.additions,
    terms: draftPlan(me, cur, { combination: combo }).terms,
    afterGraduation: [],
    representative: false,
    visibility: 'private',
    origin: { type: 'self' },
  }));
}
export { newId };

/** 로드맵의 조합을 한 줄로 */
export function comboText(r: Pick<Roadmap, 'slots' | 'additions'>): string {
  const parts = [unitName(r.slots.primary), unitName(r.slots.secondary), unitName(r.slots.minor)].filter(Boolean);
  const adds = r.additions.map((a) => `+${a.type === 'md' ? 'MD' : '부전공'} ${unitName(a.unit)}`);
  return [parts.join(' + '), ...adds].join(' ');
}

// ---------- 지금 할 일 ----------
const calendar = loadCalendar();
/** 오늘이 수업 기간인 달력 학기(학사일정의 개강~종강). 방학이면 null. 기준 학기 표시(K-5)에 쓴다 */
/** 이번 학기(AK-2): 오늘 날짜와 학사일정으로 정한다(lib/calendar currentSemester). 홈 · 로드맵 · 시간표 · 졸업요건이 함께 쓴다 */
export const thisSemester = (today: string = todayIso()) => currentSemester(calendar, today);
/** 그 달력 학기가 종강했는지 */
export const termEnded = (t: { year: number; semester: 1 | 2 }, today: string = todayIso()): boolean => {
  const now = currentSemester(calendar, today);
  const gap = now.year * 2 + now.semester - (t.year * 2 + t.semester);
  return gap > 0 || (gap === 0 && sessionTermOf(calendar, today) === null);
};
/** 다음(또는 지금) 트랙선택 신청 기간(신입생 홈, AK-2) */
export const nextTrackSelect = (today: string = todayIso()) => nextPeriod(calendar, 'track-select', today);
export interface Todo {
  id: string;
  title: string;
  reason: string;
  to: Destination;
  /** 마감일(YYYY-MM-DD). 학사일정에서 온 할 일 */
  due?: string;
  /** 옆에 붙이는 "누구에게 물어보지?"(상담 길찾기 주제)와 상담 준비 카드 만들기 */
  consult?: { topic: TopicId; questions: string[] };
}

/** 할 일 문구(content/ko.ts demoTodo) */
const todoText = ko.demoTodo;

/** 비교과 할 일: 남은 포인트를 맞춤 프로그램으로 나눠 둔 계획을 보러 간다. 남은 학기는 홈과 같은 값(regularTermsLeft, V-1). 0이면 1로 적는다 */
function exTodo(s: Student, a: Assessment, roadmap: Pick<Roadmap, 'terms'> | null): Todo {
  const { remaining } = a.report.extracurricular;
  const termsLeft = Math.max(1, regularTermsLeft(s.completedTerms, roadmap ? isAttending(s, roadmap) : false));
  return { id: 'ex', title: todoText.ex(remaining), reason: todoText.exReason(termsLeft), to: 'activities' };
}

/** today(YYYY-MM-DD)는 학사일정에서 가장 가까운 신청 기간을 찾는 기준 날짜. 기본은 브라우저의 오늘. roadmap은 대표 로드맵(이번 학기 수강 중인지 보고 남은 학기를 센다) */
/**
 * K-MOOC 제출 할 일(AF-5): 이번 학기 K-MOOC 칸이 수강 중 · 이수증이면 "이수증을 받아 교학팀에 내요"(마감은 kmoocDeadline).
 * 제출 달(6월 · 12월)에는 홈 할 일 두 번째에, 그 밖에는 맨 뒤에 둔다.
 */
export function withKmoocTodos(list: Todo[], s: Student, today: string, roadmap: Pick<Roadmap, 'terms'> | null): Todo[] {
  // 이번 학기 칸과, 제출 기간이 아직 안 끝난 방금 마친 학기의 칸(결정 81: 성적을 넣어 학기를 마쳐도 마감까지는 할 일이다)
  const due = kmoocDeadlineOn(today);
  const open = (term: number) => {
    const cal = calendarOf(s, term);
    return cal.year === due.year && cal.semester === due.semester;
  };
  const items = (roadmap?.terms ?? []).flatMap((t) => (t.term === s.completedTerms + 1 || (t.term === s.completedTerms && open(t.term)) ? t.items : []));
  const k = ko.kmooc;
  const extra: Todo[] = kmoocTodos(items, today).map((t) => ({
    id: `kmooc-${t.id}`,
    title: t.step === 'certified' ? k.todoCert(t.name) : k.todo(t.name),
    reason: t.deadline.confirmed ? k.todoDue(t.deadline.due.replaceAll('-', '.'), t.daysLeft) : k.todoCheck(Number(t.deadline.due.slice(5, 7))),
    to: 'roadmap',
    ...(t.daysLeft > 0 ? { due: t.deadline.due } : {}),
  }));
  if (extra.length === 0) return list;
  return kmoocDeadlineOn(today).dueMonth ? [...list.slice(0, 1), ...extra, ...list.slice(1)] : [...list, ...extra];
}

export function todosFor(id: StudentId, s: Student, a: Assessment, today: string = todayIso(), roadmap: Pick<Roadmap, 'terms'> | null = null): Todo[] {
  return withKmoocTodos(withWishTodo(withSlotsTodo(baseTodosFor(id, s, a, today, roadmap), s, roadmap), s, today, roadmap), s, today, roadmap);
}

/** 계절학기 희망강좌조사(D-060): 조사하는 달(4월 · 10월)에만, 한 학기만 열리는 필수 과목이 남았으면 할 일 두 번째에 둔다 */
export function withWishTodo(list: Todo[], s: Student, today: string, roadmap: Pick<Roadmap, 'terms'> | null): Todo[] {
  if (!roadmap || !seasonalWishTime(today).open) return list;
  const full = { ...roadmap, program: s.program, slots: s.slots, additions: s.additions, id: 'now', title: '', representative: true } as Roadmap;
  let wishes: SeasonalWish[];
  try {
    wishes = seasonalWishes(s, full, cur);
  } catch {
    return list;
  }
  if (wishes.length === 0) return list;
  const w = ko.seasonal.wish;
  return [...list.slice(0, 1), { id: 'seasonal-wish', title: w.todo(wishes.slice(0, 2).map((x) => courseName(x.code)).join(', ')), reason: w.todoReason, to: 'requirements' }, ...list.slice(1)];
}

/** 고르지 않은 칸을 둘로(D-081): 학생이 과목을 고를 칸(pick)과, 과목표에 고를 과목이 없어 학과에 확인할 칸(confirm). 로드맵의 완성 카드와 같은 함수로 센다 */
export function slotCounts(s: Student, roadmap: Pick<Roadmap, 'terms'>): { pick: number; confirm: number } {
  const open = openSlots(s.completedTerms + 1, roadmap).length;
  if (open === 0) return { pick: 0, confirm: 0 };
  const full = { program: s.program, slots: s.slots, additions: s.additions, id: 'now', title: '', representative: true, ...roadmap } as Roadmap;
  const confirm = Math.min(open, confirmSlots(checkRoadmap(s, full, cur)).length);
  return { pick: open - confirm, confirm };
}

/** 로드맵의 빈칸 채우기(D-058): 마감이 있는 할 일 바로 다음에 둔다. 고를 과목이 없는 칸은 "고르기"라고 하지 않고 학과에 확인하기로, 맨 뒤에 둔다(D-081) */
export function withSlotsTodo(todos: Todo[], s: Student, roadmap: Pick<Roadmap, 'terms'> | null): Todo[] {
  const { pick: n, confirm } = roadmap ? slotCounts(s, roadmap) : { pick: 0, confirm: 0 };
  const list: Todo[] = confirm > 0 ? [...todos, { id: 'confirm-slots', title: ko.todoScreen.confirmTitle(confirm), reason: ko.todoScreen.confirmReason, to: 'consult-card' }] : todos;
  if (n === 0) return list;
  const at = list.findIndex((t) => !t.due);
  const slots: Todo = { id: 'slots', title: ko.todoScreen.slotsTitle(n), reason: ko.todoScreen.slotsReason, to: 'roadmap' };
  return at < 0 ? [...list, slots] : [...list.slice(0, at), slots, ...list.slice(at)];
}

/** 융합보안학과를 부전공으로 더할 때 인정을 확인해야 할 학점(트랙 바꾸면?과 같은 셈, 이번 학기 포함) */
const minorPending = (s: Student, roadmap: Pick<Roadmap, 'terms'> | null) => {
  const request = { type: 'slot', role: 'minor', unit: 'dept-convergence-security' } as const;
  return (roadmap ? changeCreditsOf(s, roadmap, request, cur) : changeCredits(s, request, cur)).pendingCredits;
};

function baseTodosFor(id: StudentId, s: Student, a: Assessment, today: string, roadmap: Pick<Roadmap, 'terms'> | null): Todo[] {
  if (id === 'lee')
    return [
      { id: 'combo', title: todoText.combo, reason: todoText.comboReason, to: 'roadmaps' },
      { id: 'cond', title: todoText.cond, reason: todoText.condReason(nextApplicationText('track-select', today)), to: 'change' },
      { id: 'alumni', title: todoText.alumni, reason: todoText.alumniReason, to: 'shared' },
    ];
  // 고를 전공필수가 남았으면 고르기, 로드맵에 다 넣어 두었으면 시간표에 놓기(D-058)
  const req = nextRequired(s, a, roadmap);
  const t = ko.todoScreen;
  const names = (list: NextRequired['open']) => list.map((r) => courseName(r.code));
  const first: Todo[] =
    req.open.length > 0
      ? [{ id: 'req', title: t.todoTitle, reason: t.todoReason(req.gaps, names(req.open)), to: 'todo' }]
      : req.planned.length > 0
        ? [{ id: 'req', title: t.placeTitle(req.planned.length), reason: t.placeReason(names(req.planned)), to: 'timetable' }]
        : [];
  const areas = a.report.liberalDetail?.distribution;
  if (id === 'han')
    return [
      ...first,
      { id: 'liberal', title: todoText.liberal, reason: todoText.liberalReasonHan(areas?.minAreas ?? 0, areas?.doneAreas ?? 0), to: 'requirements' },
      { id: 'minor', title: todoText.minor, reason: todoText.minorReason(minorPending(s, roadmap)), to: 'change' },
    ];
  if (id === 'song') {
    const change = plannedChangeTodo(s, cur, calendar, today);
    return [
      ...(change ? [{ id: change.id, title: change.title, reason: change.reason, to: 'change' as const, due: change.due, consult: { topic: change.topic, questions: change.questions } }] : []),
      ...first,
      { id: 'fill', title: todoText.fill, reason: todoText.fillReason, to: 'roadmap' },
    ];
  }
  if (id === 'kim')
    return [
      ...first,
      exTodo(s, a, roadmap),
      { id: 'track', title: todoText.track, reason: todoText.trackReason(nextApplicationText('track-change', today)), to: 'change' },
    ];
  return [
    ...first,
    exTodo(s, a, roadmap),
    { id: 'design', title: todoText.design, reason: todoText.designReason, to: 'design' },
  ];
}

// ---------- 목표 직무 ----------
// 예전 "진로 역산" 가상 목록(JOBS: 필요 역량·관련 단위·과목)은 RM-2에서 지웠다. 직무와 과목·자격증·비교과의 연결은 진로 목표 패키지(lib/career, src/data/career/jobs.json) 하나만 쓴다.
/** 체험 학생의 희망 직무(jobs.json의 id). 로드맵에 목표가 없을 때의 처음 값 */
export const JOB_OF: Partial<Record<StudentId, string>> = { kim: 'fin-data', park: 'sec', lee: 'museum', han: 'fds', choi: 'ux', song: 'fds' };
