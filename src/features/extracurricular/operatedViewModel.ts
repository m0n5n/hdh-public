// 비교과 화면의 "내가 한 활동 기록하기"(운영 기록)와 맨 위 포인트 6칸 요약.
// 기록·이월·소멸 계산은 lib/extracurricular(operated.ts, carry.ts)가 하고, 여기서는 지금 학기를 정해 넘기고 문장을 만든다.
// 운영 기록 자료(catalog)는 인자로 받는다(화면은 필요할 때 operated-data.ts를 불러온다).
import { ko } from '../../content/ko';
import { selectBundle, type Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { PointRules } from '../../lib/extracurricular/carry';
import {
  applyOperatedLogs,
  detailUrlOf,
  operatedTerm,
  pointSummary,
  recordOperated,
  searchOperated,
  type OperatedCatalog,
  type OperatedLog,
  type RecordFail,
  type RecordOptions,
} from '../../lib/extracurricular/operated';
import { calendarLabel, calendarOf } from '../../lib/roadmap/terms';

const o = ko.operatedLog;

/** 학생의 학교 비교과 규칙(학기 한도, 8학기 차 한도, 이월 한도) */
export function pointRulesOf(student: Student, cur: Curriculum): PointRules {
  const ex = selectBundle(cur, student).common.extracurricular;
  return { perTermCap: ex.perTermCap, carryOverCap: ex.carryOverCap, finalTermFrom: ex.finalTermFrom, finalTermCap: ex.finalTermCap };
}

/** 지금 다니는(또는 곧 시작할) 학기: 순번과 달력 학기 */
export function currentTermOf(student: Student): { no: number; label: string } {
  const no = student.completedTerms + 1;
  return { no, label: calendarLabel(calendarOf(student, no)) };
}

/** 기록하기에 넘길 값(포인트 선택 빼고) */
export function recordOptionsFor(student: Student, cur: Curriculum, catalog: OperatedCatalog): Omit<RecordOptions, 'points'> {
  const t = currentTermOf(student);
  return { currentTerm: t.label, currentTermNo: t.no, rules: pointRulesOf(student, cur), annualYear: catalog.annualYear };
}

/** 체험 모드에서 학생이 화면에서 기록한 활동을 학생 값에 넣는다 */
export function withOperatedLogs(student: Student, logs: OperatedLog[], cur: Curriculum, catalog: OperatedCatalog): Student {
  if (logs.length === 0) return student;
  return applyOperatedLogs(student, logs, catalog, recordOptionsFor(student, cur, catalog)).student;
}

export interface PointSummaryViewModel {
  title: string;
  term: string;
  cells: { key: 'earned' | 'carriedIn' | 'carriedOut' | 'lost' | 'total' | 'recognized'; label: string; value: number; tone: 'normal' | 'warn' | 'strong' }[];
  /** 소멸 주의 칩. 없으면 빈 배열 */
  warnings: string[];
  cap: string;
  notes: string[];
}

/** planLost: 학기별 계획(대표 로드맵)에서 한도를 넘겨 사라지는 포인트 합 */
export function buildPointSummaryViewModel(student: Student, cur: Curriculum, planLost = 0): PointSummaryViewModel {
  const s = ko.pointSummary;
  const t = currentTermOf(student);
  const sum = pointSummary(student, pointRulesOf(student, cur), t.no);
  const cells: PointSummaryViewModel['cells'] = [
    { key: 'earned', label: s.cells.earned, value: sum.earned, tone: 'normal' },
    { key: 'carriedIn', label: s.cells.carriedIn, value: sum.carriedIn, tone: 'normal' },
    { key: 'carriedOut', label: s.cells.carriedOut, value: sum.carriedOut, tone: 'normal' },
    { key: 'lost', label: s.cells.lost, value: sum.lost, tone: sum.lost > 0 ? 'warn' : 'normal' },
    { key: 'total', label: s.cells.total, value: sum.total, tone: 'normal' },
    { key: 'recognized', label: s.cells.recognized, value: sum.recognized, tone: 'strong' },
  ];
  return {
    title: s.title,
    term: s.termLabel(t.label),
    cells,
    warnings: [...(sum.lost > 0 ? [s.lostWarn(sum.lost)] : []), ...(planLost > 0 ? [s.planLostWarn(planLost)] : [])],
    cap: s.cap(sum.cap),
    notes: [s.totalNote, s.basis],
  };
}

export interface OperatedRow {
  id: string;
  name: string;
  meta: string;
  certified: boolean;
  recurring: boolean;
  /** 연간 목록에 같은 프로그램이 있음 */
  annual: boolean;
  recorded: boolean;
  /** 포인트가 여러 값이면 고를 값 */
  pointsOptions: number[] | null;
  /** 기록할 수 없는 까닭(이미 기록함은 recorded로). 기록할 수 있으면 null */
  blocked: string | null;
  url: string;
}

export interface OperatedSearchViewModel {
  title: string;
  sub: string;
  pastTitle: string;
  pastSub: string;
  found: string | null;
  empty: string | null;
  rows: OperatedRow[];
  basis: string;
}

/** 검사만 하는 기록(학생 값은 쓰지 않는다): 포인트를 고르기 전이면 첫 값으로 본다 */
function blockedOf(student: Student, id: string, cur: Curriculum, catalog: OperatedCatalog): RecordFail | null {
  const op = catalog.byId.get(id)!;
  const r = recordOperated(student, op, { ...recordOptionsFor(student, cur, catalog), points: op.pointsOptions?.[0] });
  return r.ok ? null : r.reason;
}

export function buildOperatedSearchViewModel(student: Student, query: string, cur: Curriculum, catalog: OperatedCatalog, limit = 20): OperatedSearchViewModel {
  const { items, total } = searchOperated(catalog, query, limit);
  const rows = items.map((op): OperatedRow => {
    const reason = blockedOf(student, op.id, cur, catalog);
    return {
      id: op.id,
      name: op.name,
      meta: o.meta(o.term(op.year, op.semester), o.points(op.points, op.pointsOptions), op.department),
      certified: op.certified,
      recurring: op.recurring === true,
      annual: op.programIds.length > 0,
      recorded: reason === 'already',
      pointsOptions: op.pointsOptions ?? null,
      blocked: reason && reason !== 'already' && reason !== 'pick-points' ? o.fail[reason] : null,
      url: detailUrlOf(catalog, op),
    };
  });
  const searched = query.trim().length > 0;
  return {
    title: o.title,
    sub: o.sub,
    pastTitle: o.pastTitle,
    pastSub: o.pastSub(catalog.years.join('·'), catalog.items.length),
    found: searched && total > 0 ? o.found(rows.length, total) : null,
    empty: searched && total === 0 ? o.none : null,
    rows,
    basis: o.basis(catalog.asOf.replaceAll('-', '.')),
  };
}

export interface MyActivitiesViewModel {
  title: string;
  empty: string | null;
  items: { id: string; name: string; meta: string; certified: boolean; recurring: boolean; removable: boolean; note: string | null }[];
}

/** 학생이 기록한 운영 기록(최근 운영분이 먼저). logs: 이 화면에서 더한 기록(지울 수 있음) */
export function buildMyActivitiesViewModel(student: Student, logs: OperatedLog[], catalog: OperatedCatalog): MyActivitiesViewModel {
  const added = new Set(logs.map((l) => l.id));
  const items = student.completedOperated
    .flatMap((id) => {
      const op = catalog.byId.get(id);
      return op ? [op] : [];
    })
    .sort((a, b) => operatedTerm(b).localeCompare(operatedTerm(a)) || Number(b.no) - Number(a.no))
    .map((op) => {
      const picked = logs.find((l) => l.id === op.id)?.points;
      return {
        id: op.id,
        name: op.name,
        meta: o.meta(o.term(op.year, op.semester), o.points(picked ?? op.points, picked !== undefined ? undefined : op.pointsOptions), op.department),
        certified: op.certified,
        recurring: op.recurring === true,
        removable: added.has(op.id),
        note: added.has(op.id) ? null : o.fromProfile,
      };
    });
  return { title: o.mineTitle(items.length), empty: items.length === 0 ? o.mineEmpty : null, items };
}

/** 연간 목록 밖에서 마친 프로그램 이름(한성인재인증 지정 프로그램 맞추기에 쓴다) */
export function operatedNames(student: Student, catalog: OperatedCatalog): string[] {
  return student.completedOperated.flatMap((id) => {
    const op = catalog.byId.get(id);
    return op ? [op.name] : [];
  });
}
