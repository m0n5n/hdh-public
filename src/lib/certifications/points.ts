// 교외 비교과 배점표(src/data/extracurricular/outside-points.json)로 자격증마다 받을 비교과포인트를 셈한다.
// 자격증 데이터의 kind와 이름에 적힌 등급(기술사·기능장·기사·산업기사·기능사, 1급·2급·3급)만 쓴다. 등급을 알 수 없으면 unknown.
// 이 모듈은 data만 가져온다(lib/curriculum도 쓰지 않음).
import { z } from 'zod';
import pointsJson from '../../data/extracurricular/outside-points.json';
import type { CertKind, Certification } from './schema';

export const PointRowSchema = z.object({
  section: z.string().min(1),
  type: z.string().min(1),
  category: z.string(),
  condition: z.string().min(1),
  points: z.number().int().min(0),
  note: z.string().optional(),
  /** 학교 표 원문이 이상해 확인이 필요한 줄 */
  check: z.literal(true).optional(),
});
export type PointRow = z.infer<typeof PointRowSchema>;

export const OutsidePointsSchema = z.object({
  /** 배점표 개정일 */
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** 교외 비교과 신청(스마트자기관리시스템 → 교외비교과활동) */
  claimUrl: z.string().url(),
  rows: z.array(PointRowSchema).min(1),
});
export type OutsidePoints = z.infer<typeof OutsidePointsSchema>;

let cached: OutsidePoints | null = null;
export function loadOutsidePoints(): OutsidePoints {
  cached ??= OutsidePointsSchema.parse(pointsJson);
  return cached;
}

export type CertPoints =
  /** 등급 하나로 정해짐. upToGrade: 이름에 등급이 없어 "1급 또는 단일등급" 값을 쓴 것(등급에 따라 이보다 적을 수 있음) */
  | { kind: 'fixed'; points: number; upToGrade: boolean }
  /** 이름에 여러 등급이 있음(예: 전산세무 1급·2급) */
  | { kind: 'by-grade'; grades: { grade: string; points: number }[] }
  /** ITQ·MOS: 과목당, 4과목 이상이면 fourPlus */
  | { kind: 'per-subject'; perSubject: number; fourPlus: number }
  | { kind: 'unknown' };

/** 자격증 kind → 배점표 유형 */
const TYPE_OF: Record<CertKind, string> = {
  'national-technical': '국가기술자격',
  'national-professional': '국가전문자격',
  'national-accredited': '국가공인자격(민간)',
  private: '등록민간자격',
  international: '국제자격증(국외 주관)',
};

/** 국가기술자격 기술·기능 분야 등급. 산업기사를 기사보다 먼저 본다 */
const TECH_LEVELS = ['기술사', '기능장', '산업기사', '기능사', '기사'];

const rowsOf = (t: OutsidePoints, section: string, type: string, category?: string) =>
  t.rows.filter((r) => r.section === section && r.type === type && (category === undefined || r.category === category));

/** 이름에 적힌 급(1급·2급·3급). 없으면 빈 배열 */
export const gradesInName = (name: string): number[] => [...new Set([...name.matchAll(/([1-3])급/g)].map((m) => Number(m[1])))].sort();

/** 조건 칸("1급 또는 단일등급", "2급")에서 n급 줄을 찾는다 */
const gradeRow = (rows: PointRow[], n: number) => rows.find((r) => new RegExp(`(^|\\s)${n}급`).test(r.condition));

function byGrades(rows: PointRow[], grades: number[]): CertPoints {
  const found = grades.map((g) => ({ grade: `${g}급`, row: gradeRow(rows, g) }));
  if (found.some((f) => !f.row)) return { kind: 'unknown' };
  if (found.length === 1) return { kind: 'fixed', points: found[0].row!.points, upToGrade: false };
  return { kind: 'by-grade', grades: found.map((f) => ({ grade: f.grade, points: f.row!.points })) };
}

export function certPoints(cert: Pick<Certification, 'name' | 'kind'>, table: OutsidePoints = loadOutsidePoints()): CertPoints {
  const name = cert.name.normalize('NFC');
  // 배점표에 따로 있는 시험
  if (name.includes('한국사능력검정')) {
    const rows = rowsOf(table, '어학·검정', '한국사');
    const g = gradesInName(name);
    return byGrades(rows, g.length > 0 ? g : [1, 2, 3]);
  }
  if (/\bMOS\b|\bITQ\b/.test(name)) {
    const row = rowsOf(table, '자격증', 'ITQ·MOS')[0];
    if (!row) return { kind: 'unknown' };
    const four = /(\d)과목 이상[^\d]*(\d+)/.exec(row.note ?? '');
    return { kind: 'per-subject', perSubject: row.points, fourPlus: four ? Number(four[2]) : row.points * 4 };
  }

  const type = TYPE_OF[cert.kind];
  const grades = gradesInName(name);
  if (cert.kind === 'national-technical') {
    const level = TECH_LEVELS.find((l) => name.includes(l));
    if (level) {
      const row = rowsOf(table, '자격증', type, '기술·기능 분야').find((r) => r.condition === level);
      return row ? { kind: 'fixed', points: row.points, upToGrade: false } : { kind: 'unknown' };
    }
    // 서비스 분야는 1·2·3급이 이름에 있을 때만 셈한다(단일등급인지는 이름으로 알 수 없다)
    return grades.length > 0 ? byGrades(rowsOf(table, '자격증', type, '서비스 분야'), grades) : { kind: 'unknown' };
  }
  const rows = rowsOf(table, '자격증', type);
  if (rows.length === 0) return { kind: 'unknown' };
  if (grades.length > 0) return byGrades(rows, grades);
  // 이름에 급이 없으면 "1급 또는 단일등급" 값을 최대로 보여 준다(등급 확인 필요)
  const top = rows.find((r) => r.condition.includes('단일등급'));
  return top ? { kind: 'fixed', points: top.points, upToGrade: true } : { kind: 'unknown' };
}

/** 배점표 한 묶음(예: TOEIC, 국제 단위 공모전): 조건과 포인트를 표 순서대로 */
export interface PointGroup {
  type: string;
  category: string;
  levels: { condition: string; points: number }[];
  note?: string;
  check: boolean;
}

/** section의 줄을 (유형, 분류)로 묶는다. 비고는 묶음 첫 줄의 것 */
export function pointGroups(section: string, table: OutsidePoints = loadOutsidePoints()): PointGroup[] {
  const out: PointGroup[] = [];
  for (const r of table.rows.filter((x) => x.section === section)) {
    let g = out.find((x) => x.type === r.type && x.category === r.category);
    if (!g) {
      g = { type: r.type, category: r.category, levels: [], ...(r.note ? { note: r.note } : {}), check: false };
      out.push(g);
    }
    g.levels.push({ condition: r.condition, points: r.points });
    if (r.check) g.check = true;
  }
  return out;
}
