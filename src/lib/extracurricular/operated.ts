// 비교과 운영 기록: 스마트자기관리시스템에서 실제로 운영된 2025·2026학년도 프로그램(src/data/extracurricular/operated.json).
// 연간 목록(programs.json)은 계획 위주라 실제로 운영된 프로그램 다수가 없다. 운영 기록은 학생이 "내가 한 활동"을 고를 때만 쓰고,
// 맞춤 추천·자동 계획은 지금처럼 연간 목록과 모집 목록으로 한다. 연간 목록과 같은 프로그램은 programIds로 잇는다(scripts/extracurricular/import-operated.mts).
// 이 파일의 계산은 학기와 규칙을 인자로 받는다(오늘 날짜를 읽지 않는다). 자료(1,079개)는 operated-data.ts가 읽는다(화면이 필요할 때만 불러오게 나눔).
import { z } from 'zod';
import type { Student } from '../curriculum/schema';
import { recognizePoints, termCap, type PointRules } from './carry';
import type { ExCatalog } from './load';

const IdSchema = z.string().regex(/^op-\d+$/, '운영 기록 id는 op-번호');
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PeriodSchema = z.object({ from: DateSchema, to: DateSchema });

export const OperatedSchema = z.object({
  id: IdSchema,
  /** 스마트자기관리시스템 프로그램 번호 */
  no: z.string().regex(/^\d+$/),
  /** 학년도 */
  year: z.number().int(),
  semester: z.union([z.literal(1), z.literal(2)]),
  name: z.string().min(1),
  department: z.string().min(1),
  /** 스마트자기관리시스템 분류 그대로 */
  category: z.string(),
  area: z.string().optional(),
  type: z.string().optional(),
  /** 받는 포인트. 회차·조건마다 다르면 null(pointsOptions), 자료에 없으면 null */
  points: z.number().int().min(0).max(200).nullable(),
  pointsOptions: z.array(z.number().int().min(0).max(200)).min(2).optional(),
  /** 한성인재인증 프로그램 */
  certified: z.boolean(),
  /** 모집 대상, 학년/성별 칸 그대로 */
  target: z.string(),
  grades: z.string(),
  gradeRange: z.object({ from: z.number().int().min(1).max(4), to: z.number().int().min(1).max(4) }).optional(),
  /** 회차 수 */
  sessions: z.number().int().min(1),
  /** 핵심역량 지수가 0보다 큰 역량 id */
  competencies: z.array(z.string()),
  /** 핵심역량 지수 그대로 */
  weights: z.record(z.string(), z.number()).optional(),
  applyPeriod: PeriodSchema.optional(),
  runPeriod: PeriodSchema.optional(),
  /** 같은 프로그램인 연간 목록 id(C-2 매칭 표) */
  programIds: z.array(z.string()),
  /** 상시·반복 활동이고 2025·2026학년도 모두 운영된 것을 확인함 */
  recurring: z.literal(true).optional(),
  international: z.literal(true).optional(),
});
export type Operated = z.infer<typeof OperatedSchema>;

export const OperatedFileSchema = z.object({
  kind: z.literal('operated'),
  annualYear: z.number().int(),
  asOf: DateSchema,
  detailUrl: z.string().url(),
  years: z.array(z.number().int()).min(1),
  items: z.array(OperatedSchema).min(1),
});

export interface OperatedCatalog {
  asOf: string;
  /** 연간 목록의 학년도 */
  annualYear: number;
  years: number[];
  detailUrl: string;
  /** 번호 순 */
  items: Operated[];
  byId: Map<string, Operated>;
}

/** 형식이 틀리거나, 연간 목록·역량에 없는 id를 가리키거나, id가 겹치면 멈춘다 */
export function parseOperated(raw: unknown, ex: ExCatalog): OperatedCatalog {
  const r = OperatedFileSchema.safeParse(raw);
  if (!r.success) throw new Error(`비교과 운영 기록 형식 오류: extracurricular/operated.json\n${z.prettifyError(r.error)}`);
  const competencyIds = new Set(ex.competencies.map((c) => c.id));
  const byId = new Map<string, Operated>();
  for (const it of r.data.items) {
    if (byId.has(it.id)) throw new Error(`operated.json: id가 겹친다(${it.id}).`);
    if (it.id !== `op-${it.no}`) throw new Error(`operated.json ${it.id}: id와 번호가 다르다.`);
    if (!r.data.years.includes(it.year)) throw new Error(`operated.json ${it.id}: 학년도 ${it.year}이(가) years에 없다.`);
    const badProgram = it.programIds.find((p) => !ex.byId.has(p));
    if (badProgram) throw new Error(`operated.json ${it.id}: 연간 목록에 없는 프로그램 "${badProgram}".`);
    const badCompetency = it.competencies.find((c) => !competencyIds.has(c));
    if (badCompetency) throw new Error(`operated.json ${it.id}: 역량 "${badCompetency}"이(가) 없다.`);
    byId.set(it.id, it);
  }
  return { asOf: r.data.asOf, annualYear: r.data.annualYear, years: r.data.years, detailUrl: r.data.detailUrl, items: r.data.items, byId };
}

/** 운영 기록의 달력 학기(예: "2026-2") */
export const operatedTerm = (o: Pick<Operated, 'year' | 'semester'>): string => `${o.year}-${o.semester}`;
export const detailUrlOf = (catalog: OperatedCatalog, o: Pick<Operated, 'no'>): string => `${catalog.detailUrl}${o.no}`;

/** 이름 찾기용: 호환 문자(전각 숫자 등)를 풀고 띄어쓰기·기호를 뗀 소문자 */
export const searchKey = (s: string): string =>
  s
    .normalize('NFKC')
    .replace(/[^0-9A-Za-z가-힣]/g, '')
    .toLowerCase();

/**
 * 이름(또는 운영부서)으로 운영 기록 찾기. 띄어쓰기로 나눈 낱말이 모두 들어 있어야 한다.
 * 최근 운영분이 먼저(학년도, 학기, 번호가 큰 순). 빈 검색어면 빈 결과
 */
export function searchOperated(catalog: OperatedCatalog, query: string, limit = 20): { items: Operated[]; total: number } {
  const words = query.split(/\s+/).map(searchKey).filter(Boolean);
  if (words.length === 0) return { items: [], total: 0 };
  const hits = catalog.items
    .filter((o) => {
      const key = searchKey(`${o.name} ${o.department}`);
      return words.every((w) => key.includes(w));
    })
    .sort((a, b) => b.year - a.year || b.semester - a.semester || Number(b.no) - Number(a.no));
  return { items: hits.slice(0, limit), total: hits.length };
}

export interface RecordOptions {
  /** 지금 다니는 학기의 달력 학기(예: "2026-2"). 이 학기 기록은 학기 한도와 이월을 다시 센다 */
  currentTerm: string;
  /** 지금 다니는 학기의 재학 학기 순번(completedTerms + 1) */
  currentTermNo: number;
  rules: PointRules;
  /** 포인트가 여러 값(pointsOptions)인 운영 기록에서 고른 값 */
  points?: number;
  /** 연간 목록의 학년도(이 해 운영분이면 이어진 연간 목록 프로그램도 마친 것으로 본다) */
  annualYear: number;
}

export type RecordFail = 'already' | 'no-points' | 'pick-points' | 'future' | 'before-admission';

export type RecordResult =
  | {
      ok: true;
      student: Student;
      /** 받은 포인트 */
      points: number;
      /** 졸업 인정 포인트에 더해진 만큼(이번 학기 한도를 넘으면 points보다 작다) */
      recognized: number;
      /** 이번 학기 기록이면 true */
      current: boolean;
      certified: boolean;
    }
  | { ok: false; reason: RecordFail };

/** 이번 학기 한 줄: 받은 포인트, 넘어온 포인트로 인정·이월·소멸을 센다(다음 학기가 있다고 본다) */
function currentRow(earned: number, carryIn: number, termNo: number, rules: PointRules) {
  return recognizePoints(
    [
      { term: termNo, earned },
      { term: termNo + 1, earned: 0 },
    ],
    rules,
    carryIn,
  )[0];
}

/**
 * 운영 기록 하나를 학생의 이수 기록에 넣는다(학생 값을 바꾸지 않고 새 값을 돌려준다).
 * - 이번 학기 기록: currentTermPoints에 더하고, 학기 한도(carry.ts)로 다시 센 인정분의 차이만 extracurricularPoints에 더한다.
 * - 지난 학기 기록: 그 학기 전체 포인트를 몰라 한도를 다시 세지 않고 extracurricularPoints에 그대로 더한다.
 * - 앞으로의 학기, 입학 전 학년도, 이미 기록한 것, 포인트가 없는 것은 넣지 않는다.
 * - 연간 목록 학년도(annualYear) 운영분이면 이어진 연간 목록 id도 completedPrograms에 넣는다(맞춤 추천에서 빠진다).
 */
export function recordOperated(student: Student, o: Operated, opts: RecordOptions): RecordResult {
  if (student.completedOperated.includes(o.id)) return { ok: false, reason: 'already' };
  if (o.year < student.admissionYear) return { ok: false, reason: 'before-admission' };
  const term = operatedTerm(o);
  if (term > opts.currentTerm) return { ok: false, reason: 'future' };
  let points: number;
  if (o.points !== null) points = o.points;
  else if (o.pointsOptions) {
    if (opts.points === undefined || !o.pointsOptions.includes(opts.points)) return { ok: false, reason: 'pick-points' };
    points = opts.points;
  } else return { ok: false, reason: 'no-points' };

  const current = term === opts.currentTerm;
  const prev = student.currentTermPoints ?? 0;
  const recognized = current
    ? currentRow(prev + points, student.carryOverPoints, opts.currentTermNo, opts.rules).recognized - currentRow(prev, student.carryOverPoints, opts.currentTermNo, opts.rules).recognized
    : points;
  const linked = o.year === opts.annualYear ? o.programIds.filter((id) => !student.completedPrograms.includes(id)) : [];
  return {
    ok: true,
    student: {
      ...student,
      completedOperated: [...student.completedOperated, o.id],
      completedPrograms: [...student.completedPrograms, ...linked],
      extracurricularPoints: student.extracurricularPoints + recognized,
      ...(current ? { currentTermPoints: prev + points } : {}),
    },
    points,
    recognized,
    current,
    certified: o.certified,
  };
}

/** 기록 하나(운영 기록 id와 고른 포인트) */
export interface OperatedLog {
  id: string;
  points?: number;
}

/** 기록을 차례로 넣는다. 넣지 못한 기록은 건너뛰고 그 이유를 돌려준다 */
export function applyOperatedLogs(student: Student, logs: OperatedLog[], catalog: OperatedCatalog, opts: Omit<RecordOptions, 'points'>): { student: Student; skipped: { id: string; reason: RecordFail | 'unknown' }[] } {
  let s = student;
  const skipped: { id: string; reason: RecordFail | 'unknown' }[] = [];
  for (const log of logs) {
    const o = catalog.byId.get(log.id);
    if (!o) {
      skipped.push({ id: log.id, reason: 'unknown' });
      continue;
    }
    const r = recordOperated(s, o, { ...opts, points: log.points });
    if (r.ok) s = r.student;
    else skipped.push({ id: log.id, reason: r.reason });
  }
  return { student: s, skipped };
}

/** 학교 스마트자기관리시스템 화면의 비교과 포인트 6칸 */
export interface PointSummary {
  /** 이번 학기 취득 */
  earned: number;
  /** 지난 학기에서 넘어온 포인트 */
  carriedIn: number;
  /** 다음 학기로 넘어갈 포인트 */
  carriedOut: number;
  /** 사라지는 포인트 */
  lost: number;
  /** 전체 누적: 졸업 인정 + 이번 학기 한도를 넘긴 포인트(이월·소멸). 지난 학기에 사라진 포인트는 자료에 없어 넣지 않는다 */
  total: number;
  /** 졸업 인정 포인트 */
  recognized: number;
  /** 이번 학기 인정 한도 */
  cap: number;
}

/** termNo: 지금 다니는 학기의 재학 학기 순번 */
export function pointSummary(student: Student, rules: PointRules, termNo: number): PointSummary {
  const earned = student.currentTermPoints ?? 0;
  const row = currentRow(earned, student.carryOverPoints, termNo, rules);
  // 넘어온 포인트는 이번 학기 인정분을 먼저 채우고 졸업 인정에 든다(AE-1, engine evaluate의 extracurricular.earned와 같은 값)
  const recognized = student.extracurricularPoints + Math.min(row.carriedIn, termCap(rules, termNo));
  return {
    earned,
    carriedIn: row.carriedIn,
    carriedOut: row.carriedOut,
    lost: row.lost,
    total: recognized + row.carriedOut + row.lost,
    recognized,
    cap: termCap(rules, termNo),
  };
}
