// SW연계전공: 학생의 트랙 · 학과와 이어지는 연계전공을 고르고, 과목이 몇 개 겹치는지 센다.
// 공지에 과목코드가 없어 과목 이름이 똑같은 것만 센다. 학점 · 졸업 시기 계산에는 쓰지 않는다.
// 오늘 날짜(YYYY-MM-DD)는 인자로 받는다. 문장은 만들지 않는다(features/linked/viewModel.ts가 만든다).
import { z } from 'zod';
import { nearestUnitVersion, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { hasPassed, passedCodes } from '../engine';
import linkedJson from '../../data/curriculum/linked-majors.json';

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const LinkedMajorSchema = z.object({
  id: z.string().regex(/^Y\d{3}$/),
  name: z.string().min(1),
  /** 처음 연 학년도 */
  since: z.number().int(),
  /** 참여 전공 이름(공지 그대로) */
  partner: z.string().min(1),
  partnerCredits: z.number().int().positive(),
  aiCredits: z.number().int().positive(),
  /** 참여 전공에 해당하는 트랙 · 학과 id(HDH가 이었다) */
  units: z.array(z.string()).min(1),
  /** 참여 전공 과목 이름(공지 그대로, 코드는 공지에 없다) */
  courses: z.array(z.string()).min(1),
});
export type LinkedMajor = z.infer<typeof LinkedMajorSchema>;

export const LinkedSchema = z.object({
  updatedAt: Day,
  url: z.string().url(),
  contact: z.string().min(1),
  need: z.object({ credits: z.number(), 전공기초: z.number(), 전공필수: z.number() }),
  /** 이 학기 수를 마쳤거나 마칠 예정이면 신청할 수 있다 */
  minTerms: z.number().int().positive(),
  apply: z.object({ year: z.number().int(), from: Day, to: Day, toHour: z.number().int().min(0).max(24), resultOn: Day }),
  /** SW 전공일 수 있어 신청 전에 확인하라고 안내할 학부 */
  swAffiliations: z.array(z.string()),
  majors: z.array(LinkedMajorSchema).min(1),
});
export type LinkedData = z.infer<typeof LinkedSchema>;

export const loadLinked = (raw: unknown = linkedJson): LinkedData => LinkedSchema.parse(raw);

/** 정규 학기 수. 마지막 학기에는 다음 학년도 과정을 권하지 않는다 */
const NORMAL_TERMS = 8;

const nameKey = (s: string) => s.replace(/[\s·ㆍ・․,()/&-]/g, '').toLowerCase();

export interface LinkedMatch {
  major: LinkedMajor;
  /** 이어진 학생의 트랙 · 학과 */
  unit: string;
  /** 그 전공 과목표에서 연계전공 과목과 이름이 같은 과목코드 */
  shared: string[];
  /** 그중 이미 통과한 과목코드 */
  passed: string[];
}

/** 트랙 · 학과 목록과 이어지는 연계전공. 이미 들은 과목이 많은 순, 같으면 공지 순서 */
export function linkedFor(data: LinkedData, cur: Curriculum, units: readonly string[], admissionYear: number, student: Student | null): LinkedMatch[] {
  const done = student ? passedCodes(cur, student) : new Set<string>();
  const found = data.majors.flatMap((major): LinkedMatch[] => {
    const unit = units.find((u) => major.units.includes(u));
    const def = unit ? cur.units.get(unit) : undefined;
    if (!unit || !def) return [];
    const names = new Set(major.courses.map(nameKey));
    const codes = nearestUnitVersion(def, admissionYear).version.courses.map((c) => c.code);
    const shared = [...new Set(codes)].filter((code) => names.has(nameKey(cur.catalog.get(code)?.name ?? '')));
    return [{ major, unit, shared, passed: shared.filter((code) => hasPassed(cur, done, code)) }];
  });
  return found.sort((a, b) => b.passed.length - a.passed.length || a.major.id.localeCompare(b.major.id));
}

const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export type ApplyState = { kind: 'before' | 'open'; daysLeft: number } | { kind: 'closed' };

/** 신청 기간과 오늘. 마감 날까지는 열려 있다고 본다(마감 시각은 화면이 함께 보인다) */
export function applyState(apply: LinkedData['apply'], today: string): ApplyState {
  if (today > apply.to) return { kind: 'closed' };
  return { kind: today < apply.from ? 'before' : 'open', daysLeft: dayGap(today, apply.to) };
}

/** 홈에 띄울 학생인지: 두 학기째(마칠 예정)부터, 마지막 정규 학기 전까지 */
export const canStart = (data: LinkedData, student: Pick<Student, 'completedTerms'>): boolean => student.completedTerms + 1 >= data.minTerms && student.completedTerms + 1 < NORMAL_TERMS;
