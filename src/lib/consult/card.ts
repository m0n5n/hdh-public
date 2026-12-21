// 상담 준비 카드: 학생 기본, 졸업까지 남은 것, 대표 로드맵 요약, 위험 신호, 학교 확인이 필요한 항목을 한 장에 모은 값.
// 이름과 학번 전체는 넣지 않는다(입학 연도만). 문장은 만들지 않는다.
import programsRaw from '../../data/curriculum/programs.json';
import { unitFiles } from '../../data/curriculum/units/index';
import type { Curriculum } from '../curriculum/load';
import type { Category, Student } from '../curriculum/schema';
import type { Assessment } from '../engine/assess';
import type { RoadmapCheck } from '../roadmap/check';
import type { Roadmap } from '../roadmap/schema';
import type { RiskSignal } from './signals';

export interface CardSlot {
  /** primary·secondary·minor */
  role: string;
  /** track·department 등(화면이 "제1트랙"·"학과 전공"을 고른다) */
  unitKind: string;
  unitId: string;
  unitName: string;
  earned: number;
  required: number;
  byCategory: Record<Category, [earned: number, required: number]>;
  /** 아직 듣지 않은 전공기초·전공필수 과목 코드 */
  missingRequired: string[];
}

export interface CardTerm {
  term: number;
  courses: number;
  credits: number;
  /** 그 학기에 계획한 과목 코드(교수 추천 표시에 쓴다) */
  codes: string[];
}

export interface ConsultCard {
  /** 적용한 교육과정과 규칙 갱신일(원칙 4) */
  basis: { admissionYear: number; programId: string; programName: string; rulesUpdatedAt: string };
  student: {
    admissionYear: number;
    affiliation: string;
    units: { role: string; unitKind: string; unitId: string; unitName: string }[];
    additions: { type: 'minor' | 'md'; unitId: string; unitName: string }[];
    completedTerms: number;
  };
  credits: {
    total: [earned: number, required: number];
    remaining: number;
    remainingMajor: number;
    slots: CardSlot[];
    liberal: [earned: number, required: number];
    /** 덜 채운 교양필수 묶음 */
    liberalGroups: string[];
    /** 선택필수교양 영역: 채운 수, 필요한 수. 세부 요건이 없는 학번은 null */
    liberalAreas: [done: number, min: number] | null;
    /** 졸업 학기 순번(남은 학점·비교과로 어림) */
    graduationTerm: number;
    /** 재수강 한도(AK-3): 남은 학점, 재학 중 한도. 평점은 넣지 않는다. 계산하지 않았으면 없음 */
    retake?: [left: number, total: number];
  };
  extracurricular: { earned: number; target: number; remaining: number; perTermCap: number };
  /** 대표 로드맵의 남은 학기 요약. 로드맵이 없으면 null */
  roadmap: { title: string; terms: CardTerm[]; graduationTerm: number } | null;
  signals: RiskSignal[];
  /** 이 학생에게 해당하는 아직 확인하지 못한 학교 기준(데이터의 _unverified) */
  unverified: string[];
}

interface RawUnit {
  id?: string;
  _unverified?: string[];
  versions?: { _unverified?: string[] }[];
}
interface RawProgram {
  id: string;
  _unverified?: string[];
}

/** 학생의 이수 과정·전공·더하기 단위에 붙은 _unverified(같은 문장은 한 번만) */
export function unverifiedFor(student: Pick<Student, 'program' | 'slots' | 'additions'>): string[] {
  const units = new Map<string, RawUnit>();
  for (const raw of Object.values(unitFiles) as RawUnit[]) if (raw.id) units.set(raw.id, raw);
  const ids = [student.slots.primary, student.slots.secondary, student.slots.minor, ...student.additions.map((a) => a.unit)].filter((x): x is string => !!x);
  const program = ((programsRaw as { versions: RawProgram[] }).versions ?? []).find((p) => p.id === student.program);
  const notes = [...(program?._unverified ?? []), ...ids.flatMap((id) => [...(units.get(id)?._unverified ?? []), ...(units.get(id)?.versions ?? []).flatMap((v) => v._unverified ?? [])])];
  return [...new Set(notes)];
}

export interface CardInput {
  student: Student;
  assessment: Assessment;
  cur: Pick<Curriculum, 'updatedAt' | 'catalog'>;
  roadmap?: Roadmap | null;
  roadmapCheck?: RoadmapCheck | null;
  signals: RiskSignal[];
}

export function buildCard({ student, assessment, cur, roadmap, roadmapCheck, signals }: CardInput): ConsultCard {
  const r = assessment.report;
  const pair = (p: { earned: number; required: number }): [number, number] => [p.earned, p.required];
  const lib = r.liberalDetail;
  const future = roadmap ? roadmap.terms.filter((t) => t.term > student.completedTerms) : [];
  return {
    basis: { admissionYear: r.admissionYear, programId: r.programId, programName: r.programName, rulesUpdatedAt: cur.updatedAt },
    student: {
      admissionYear: student.admissionYear,
      affiliation: student.affiliation,
      units: r.slots.map((s) => ({ role: s.role, unitKind: s.unitKind, unitId: s.unitId, unitName: s.unitName })),
      additions: r.additions.map((a) => ({ type: a.type, unitId: a.unitId, unitName: a.unitName })),
      completedTerms: student.completedTerms,
    },
    credits: {
      total: pair(r.total),
      remaining: r.remaining.credits,
      remainingMajor: r.remaining.majorCredits,
      slots: r.slots.map((s) => ({
        role: s.role,
        unitKind: s.unitKind,
        unitId: s.unitId,
        unitName: s.unitName,
        earned: s.earned,
        required: s.required,
        byCategory: { 전공기초: pair(s.byCategory.전공기초), 전공필수: pair(s.byCategory.전공필수), 전공선택: pair(s.byCategory.전공선택) },
        missingRequired: s.missingRequired,
      })),
      liberal: pair(r.liberal),
      liberalGroups: lib ? lib.required.filter((g) => !g.done).map((g) => g.label) : [],
      liberalAreas: lib?.distribution ? [lib.distribution.doneAreas, lib.distribution.minAreas] : null,
      graduationTerm: assessment.graduation.graduationTerm,
    },
    extracurricular: { earned: r.extracurricular.earned, target: r.extracurricular.target, remaining: r.extracurricular.remaining, perTermCap: r.extracurricular.perTermCap },
    roadmap: roadmap
      ? {
          title: roadmap.title,
          graduationTerm: roadmapCheck && !roadmapCheck.combinationError ? roadmapCheck.graduationTerm : assessment.graduation.graduationTerm,
          terms: future
            .map((t) => {
              const codes = t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []));
              const slotCredits = t.items.reduce((s, i) => s + (i.kind === 'credits' ? i.credits : 0), 0);
              return { term: t.term, courses: codes.length, credits: codes.reduce((s, c) => s + (cur.catalog.get(c)?.credits ?? 3), 0) + slotCredits, codes };
            })
            .filter((t) => t.courses > 0 || t.credits > 0)
            .sort((a, b) => a.term - b.term),
        }
      : null,
    signals,
    unverified: unverifiedFor(student),
  };
}
