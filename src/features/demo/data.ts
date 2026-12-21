// 프로토타입 데이터.
// 학점·이수구분·졸업 시기·로드맵 점검은 계산 모듈(src/lib)이 하고, 아직 학교 자료가 없는 것(역량별 활동, 추천 점수, 직무, 커뮤니티 글, 관리자 통계)은 가상 값으로 둔다.
import { loadDirectory } from '@/lib/curriculum/directory';
import { selectBundle } from '@/lib/curriculum/load';
import { clientSchoolData, DEMO_ENROLLMENTS } from '@/lib/school';
import type { Category, Student } from '@/lib/curriculum/schema';
import { applyChange, hasPassed, passedCodes as enginePassed, type Assessment, type Change } from '@/lib/engine';
import { calendarOf, draftPlan, isAttending, kmoocDeadlineOn, kmoocTodos, regularTermsLeft, semesterOf, withInProgress, type InProgressCourse, type PlanItem, type PlanTerm, type Roadmap } from '@/lib/roadmap';
import { currentSemester, loadCalendar, nextPeriod, schoolDate } from '@/lib/calendar';
import { referenceRoadmap } from '@/lib/change';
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
  const recorded = [...new Set(s.records.map((r) => r.term))].sort();
  const i = recorded.indexOf(term);
  if (i >= 0 && recorded.length === s.completedTerms) return i + 1;
  const [y, sem] = term.split('-').map(Number);
  return (y - s.admissionYear) * 2 + sem - (s.entrySemester - 1);
}

/** 지난 학기는 이수 내역으로 채운다(마친 과목). */
function pastTerms(s: Student): PlanTerm[] {
  const by = new Map<number, PlanItem[]>();
  for (const r of s.records) {
    const t = ordinalOf(s, r.term);
    if (t < 1 || t > s.completedTerms) continue;
    by.set(t, [...(by.get(t) ?? []), { kind: 'course', code: r.code, area: r.area ?? 'free', status: 'done' }]);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([term, items]) => ({ term, items }));
}

/**
 * 가상 학생마다 학기 목표와 학사제도·교외활동 계획을 사람이 쓴 것처럼 더한다.
 * 비교과는 초안이 맞춤 프로그램(src/data/extracurricular/programs.json)으로 이미 채워 두므로 여기서 넣지 않는다.
 */
const EXTRAS: Partial<Record<StudentId, Record<number, { goal?: string; items?: PlanItem[] }>>> = {
  kim: {
    6: { goal: '계량경제학으로 데이터 분석 기본기 다지기', items: [{ kind: 'external', name: '데이터 분석 자격 시험(ADsP)', status: 'planned' }] },
    7: { goal: '금융 실무 과목과 인턴 준비', items: [{ kind: 'external', name: '금융권 하계 인턴 지원', status: 'planned' }] },
    8: { goal: '캡스톤으로 포트폴리오 완성', items: [{ kind: 'program', name: '졸업종합시험', status: 'planned' }] },
  },
  park: {
    5: { goal: '침해대응 기본기', items: [{ kind: 'external', name: '정보보안기사 필기', status: 'planned' }] },
    6: { items: [{ kind: 'program', name: '개인정보보호 실무 마이크로디그리', status: 'planned' }] },
    7: { goal: '현장 경험', items: [{ kind: 'external', name: '보안관제 인턴', status: 'planned' }] },
  },
  han: {
    6: { goal: '데이터베이스·알고리즘으로 탐지 모델 기초', items: [{ kind: 'external', name: 'ADsP 응시', status: 'planned' }] },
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
    7: { goal: '제2트랙 변경이 받아들여지면 융합보안 전공필수부터', items: [{ kind: 'external', name: '정보보안기사 필기', status: 'planned' }] },
    8: { goal: '이상거래탐지(FDS) 주제로 캡스톤, 졸업', items: [{ kind: 'external', name: '금융보안·자금세탁방지(AML) 직무 인턴 지원', status: 'planned' }] },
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
    title: id === 'lee' ? '역사문화큐레이션 + 영미문화콘텐츠' : '내 로드맵',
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

/** 다른 조합으로 새 로드맵(초안 자동 채우기) */
export function roadmapFromCombination(s: Student, combo: Change, title: string): Roadmap {
  const changed = applyChange(s, combo);
  const draft = draftPlan(s, cur, { combination: combo });
  return {
    id: newId(),
    title,
    targetJob: s.targetJob,
    program: changed.program,
    slots: changed.slots,
    additions: changed.additions,
    terms: [...pastTerms(s), ...draft.terms],
    afterGraduation: [],
    representative: false,
    visibility: 'private',
    origin: { type: 'self' },
  };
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
 * K-MOOC 제출 할 일(AF-5): 이번 학기 K-MOOC 칸이 수강 중 · 이수증이면 "이수증을 받아 교학팀에 내요"(1학기분 6월 말, 2학기분 12월 말).
 * 제출 달(6월 · 12월)에는 홈 할 일 두 번째에, 그 밖에는 맨 뒤에 둔다.
 */
export function withKmoocTodos(list: Todo[], s: Student, today: string, roadmap: Pick<Roadmap, 'terms'> | null): Todo[] {
  const items = roadmap?.terms.find((t) => t.term === s.completedTerms + 1)?.items ?? [];
  const k = ko.kmooc;
  const extra: Todo[] = kmoocTodos(items, today).map((t) => ({
    id: `kmooc-${t.id}`,
    title: t.step === 'certified' ? k.todoCert(t.name) : k.todo(t.name),
    reason: k.todoDue(t.deadline.due.replaceAll('-', '.'), t.daysLeft),
    to: 'roadmap',
    due: t.deadline.due,
  }));
  if (extra.length === 0) return list;
  return kmoocDeadlineOn(today).dueMonth ? [...list.slice(0, 1), ...extra, ...list.slice(1)] : [...list, ...extra];
}

export function todosFor(id: StudentId, s: Student, a: Assessment, today: string = todayIso(), roadmap: Pick<Roadmap, 'terms'> | null = null): Todo[] {
  return withKmoocTodos(baseTodosFor(id, s, a, today, roadmap), s, today, roadmap);
}

function baseTodosFor(id: StudentId, s: Student, a: Assessment, today: string, roadmap: Pick<Roadmap, 'terms'> | null): Todo[] {
  if (id === 'lee')
    return [
      { id: 'combo', title: todoText.combo, reason: todoText.comboReason, to: 'roadmaps' },
      { id: 'cond', title: todoText.cond, reason: todoText.condReason(nextApplicationText('track-select', today)), to: 'change' },
      { id: 'alumni', title: todoText.alumni, reason: todoText.alumniReason, to: 'shared' },
    ];
  const req = requiredForNextTerm(s, a);
  const first: Todo = {
    id: 'req',
    title: ko.todoScreen.todoTitle,
    reason: ko.todoScreen.todoReason(requiredGaps(a), req.map((r) => courseName(r.code))),
    to: 'todo',
  };
  if (id === 'han')
    return [
      first,
      { id: 'liberal', title: todoText.liberal, reason: todoText.liberalReasonHan, to: 'requirements' },
      { id: 'minor', title: todoText.minor, reason: todoText.minorReason, to: 'change' },
    ];
  if (id === 'song') {
    const change = plannedChangeTodo(s, cur, calendar, today);
    return [
      ...(change ? [{ id: change.id, title: change.title, reason: change.reason, to: 'change' as const, due: change.due, consult: { topic: change.topic, questions: change.questions } }] : []),
      first,
      { id: 'fill', title: todoText.fill, reason: todoText.fillReason, to: 'roadmap' },
    ];
  }
  if (id === 'kim')
    return [
      first,
      exTodo(s, a, roadmap),
      { id: 'track', title: todoText.track, reason: todoText.trackReason(nextApplicationText('track-change', today)), to: 'change' },
    ];
  return [
    first,
    exTodo(s, a, roadmap),
    { id: 'design', title: todoText.design, reason: todoText.designReason, to: 'design' },
  ];
}

// ---------- 가상 값: 트랙 추천 점수 ----------
export const REC_ITEMS = [
  { key: 'a', label: '학업 성취', max: 35 },
  { key: 'c', label: '이수 연계', max: 25 },
  { key: 'i', label: '흥미·진로 일치', max: 30 },
  { key: 'r', label: '준비도', max: 10 },
] as const;
export type RecKey = (typeof REC_ITEMS)[number]['key'];

export const REC_TRACKS: { id: string; name: string; tag: string; tagTone: 'blue' | 'warn'; scores: Record<RecKey, number>; why: string; whyTone: 'normal' | 'warn' }[] = [
  { id: 'track-biz-econ', name: '기업ㆍ경제분석트랙', tag: '현재 제1트랙', tagTone: 'blue', scores: { a: 31, c: 15, i: 24, r: 10 }, why: '통계·경제 과목 6개의 평균 성적이 A0이고, 들은 과목 24학점이 이 트랙 전공으로 인정돼요.', whyTone: 'normal' },
  { id: 'track-econ-fin', name: '경제금융투자트랙', tag: '현재 제2트랙', tagTone: 'blue', scores: { a: 27, c: 10, i: 23, r: 9 }, why: '금융 과목 성적은 좋지만, 전공선택을 아직 3학점만 들었어요.', whyTone: 'normal' },
  { id: 'track-bigdata', name: '빅데이터트랙', tag: '관심 진로와 가장 잘 맞음', tagTone: 'warn', scores: { a: 30, c: 4, i: 28, r: 6 }, why: '지금까지 들은 전공 과목 가운데 이 트랙에서 인정되는 과목이 없어요. 전공기초부터 새로 들어야 해요.', whyTone: 'warn' },
];

export const REC_BY: Partial<Record<StudentId, typeof REC_TRACKS>> = {
  kim: REC_TRACKS,
  han: [
    { id: 'track-bigdata', name: '빅데이터트랙', tag: '현재 제1트랙', tagTone: 'blue', scores: { a: 29, c: 16, i: 27, r: 8 }, why: '들은 전공 21학점이 이 트랙으로 인정되고, 이상거래 탐지 진로와 잘 맞아요. 전공필수 6학점이 남았어요.', whyTone: 'normal' },
    { id: 'track-engineering-4910', name: '웹공학트랙', tag: '현재 제2트랙', tagTone: 'blue', scores: { a: 28, c: 10, i: 20, r: 7 }, why: '빅데이터트랙에서 들은 웹프로그래밍이 이 트랙에서는 전공필수예요.', whyTone: 'normal' },
    { id: 'dept-convergence-security', name: '융합보안학과(부전공)', tag: '관심 진로와 가장 잘 맞음', tagTone: 'warn', scores: { a: 31, c: 9, i: 29, r: 5 }, why: '일반선택으로 들은 보안 과목 12학점이 있어요. 부전공으로 인정받으려면 이수구분 변경 신청이 필요해요.', whyTone: 'warn' },
  ],
  lee: [
    { id: 'track-hmnart-5629', name: '역사문화큐레이션트랙', tag: '희망 제1트랙', tagTone: 'blue', scores: { a: 30, c: 8, i: 28, r: 5 }, why: '역사문화 큐레이션의 이해 A0, 들은 전공기초 3학점이 이 트랙으로 인정돼요. 전시 기획 진로와 가장 잘 맞아요.', whyTone: 'normal' },
    { id: 'track-hmnart-5643', name: '영미문화콘텐츠트랙', tag: '희망 제2트랙', tagTone: 'warn', scores: { a: 29, c: 3, i: 24, r: 4 }, why: '신화와 상상력 A+, 설문의 관심 분야(문화콘텐츠)와 잘 맞아요. 아직 이 트랙 전공기초를 듣지 않았어요.', whyTone: 'warn' },
    { id: 'track-hmnart-5636', name: '역사콘텐츠트랙', tag: '크리에이티브인문학부', tagTone: 'blue', scores: { a: 28, c: 6, i: 22, r: 4 }, why: '역사문화큐레이션트랙과 전공선택 과목을 많이 함께 써요.', whyTone: 'normal' },
  ],
  choi: [
    { id: 'track-design-5175', name: 'UX/UI 디자인트랙', tag: '현재 제1트랙', tagTone: 'blue', scores: { a: 33, c: 17, i: 29, r: 8 }, why: 'UX/UI 전공 과목 평균이 A0를 넘고, 들은 전공 24학점이 이 트랙으로 인정돼요.', whyTone: 'normal' },
    { id: 'track-design-5140', name: '제품 · 서비스디자인 트랙', tag: '관심 진로와 잘 맞음', tagTone: 'warn', scores: { a: 31, c: 15, i: 26, r: 7 }, why: 'UX/UI 디자인트랙과 과목 21개를 함께 써요. 서비스 기획 쪽 진로라면 같이 볼 만해요.', whyTone: 'warn' },
    { id: 'track-design-5154', name: 'VMDㆍ전시디자인트랙', tag: '현재 제2트랙', tagTone: 'blue', scores: { a: 29, c: 12, i: 20, r: 7 }, why: '공간·전시 과목 18학점을 들었어요. 전공필수 6학점이 남았어요.', whyTone: 'normal' },
  ],
};

// ---------- 목표 직무 ----------
// 예전 "진로 역산" 가상 목록(JOBS: 필요 역량·관련 단위·과목)은 RM-2에서 지웠다. 직무와 과목·자격증·비교과의 연결은 진로 목표 패키지(lib/career, src/data/career/jobs.json) 하나만 쓴다.
/** 체험 학생의 희망 직무(jobs.json의 id). 로드맵에 목표가 없을 때의 처음 값 */
export const JOB_OF: Partial<Record<StudentId, string>> = { kim: 'fin-data', park: 'sec', lee: 'museum', han: 'fds', choi: 'ux', song: 'fds' };

// ---------- 가상 값: 조합별 커뮤니티 ----------
export interface Post {
  id: string;
  body: string;
  ago: string;
  replies: string[];
  mine?: boolean;
}
export const COMMUNITY: Record<string, Post[]> = {
  'track-biz-econ+track-econ-fin': [
    { id: 'p1', body: '계량경제학이랑 금융투자실무 같은 학기에 들어도 괜찮을까요? 둘 다 과제가 많다고 들어서요.', ago: '2시간 전', replies: ['작년에 같이 들었는데 중간고사 주간만 겹치고 할 만했어요.', '투자론은 엑셀 과제가 많아요. 계량은 R 써요.'] },
    { id: 'p2', body: '거시경제학이 우리 조합에서는 제2트랙 필수인데 제1트랙 선택으로도 인정돼요. 수강신청 때 트랙 꼭 확인하세요!', ago: '어제', replies: ['이거 몰라서 이수구분 변경 신청했어요 ㅠ'] },
    { id: 'p3', body: '이 조합으로 은행 데이터팀 간 선배 로드맵 올라왔던데 보신 분?', ago: '3일 전', replies: [] },
  ],
  'track-biz-econ+track-bigdata': [
    { id: 'p4', body: '빅데이터트랙 트랙기초 성취 기준이 어느 정도인지 아시는 분 있나요?', ago: '5시간 전', replies: ['작년 기준으로는 트랙기초 과목 B0 이상이었다고 들었어요(공지 확인 필요).'] },
    { id: 'p5', body: '경제수학이랑 자료구조 같이 들으면 1학년 2학기 버틸 만한가요?', ago: '2일 전', replies: [] },
  ],
  'dept-convergence-security': [
    { id: 'p6', body: '정보보안기사 필기 2학년 겨울에 준비하신 분 계세요?', ago: '1일 전', replies: ['네트워크보안 듣고 나서 보니까 훨씬 수월했어요.'] },
  ],
};

// ---------- 가상 값: 관리자 통계(지난 14일) ----------
export const ADMIN_FEATURES = [
  { key: 'roadmap_edit', label: '로드맵 편집' },
  { key: 'draft_create', label: '초안 자동 채우기' },
  { key: 'change_check', label: '트랙 바꾸면?' },
  { key: 'roadmap_import', label: '로드맵 가져오기' },
  { key: 'portfolio_export', label: '포트폴리오 내보내기' },
  { key: 'community_post', label: '커뮤니티 글' },
] as const;
export const ADMIN_DAILY: { day: string; users: number; byFeature: Record<(typeof ADMIN_FEATURES)[number]['key'], number> }[] = Array.from({ length: 14 }, (_, i) => {
  const d = new Date(2026, 10, 12 + i);
  const peak = i >= 9 ? 1.8 : 1; // 트랙 선택 주간(11월 넷째 주)에 몰림
  const w = d.getDay() === 0 || d.getDay() === 6 ? 0.55 : 1;
  const base = Math.round((310 + i * 9) * peak * w);
  return {
    day: `${d.getMonth() + 1}/${d.getDate()}`,
    users: base,
    byFeature: {
      roadmap_edit: Math.round(base * 2.1),
      draft_create: Math.round(base * 0.42),
      change_check: Math.round(base * (i >= 9 ? 0.95 : 0.38)),
      roadmap_import: Math.round(base * 0.21),
      portfolio_export: Math.round(base * 0.06),
      community_post: Math.round(base * 0.12),
    },
  };
});
export const ADMIN_COMBOS: { primary: string; secondary: string; simulated: number; chosen: number }[] = [
  { primary: '기업ㆍ경제분석트랙', secondary: '빅데이터트랙', simulated: 286, chosen: 74 },
  { primary: '기업ㆍ경제분석트랙', secondary: '경제금융투자트랙', simulated: 241, chosen: 198 },
  { primary: '경제금융투자트랙', secondary: '빅데이터트랙', simulated: 173, chosen: 41 },
  { primary: '기업ㆍ경제분석트랙', secondary: '융합보안학과', simulated: 92, chosen: 12 },
  { primary: '경제금융투자트랙', secondary: '기업ㆍ경제분석트랙', simulated: 88, chosen: 69 },
];
export const ADMIN_PROBLEMS: { kind: string; label: string; count: number }[] = [
  { kind: 'not-offered', label: '열리지 않는 학기에 넣음', count: 1284 },
  { kind: 'prerequisite', label: '먼저 들을 과목 없이 넣음', count: 762 },
  { kind: 'over-credit-cap', label: '18학점 넘김', count: 411 },
  { kind: 'not-in-unit', label: '다른 전공 과목을 전공으로 넣음', count: 233 },
  { kind: 'missed', label: '계획했지만 듣지 않음', count: 198 },
];
