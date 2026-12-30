// 과목의 담당 교수와 주간 · 야간(결정 88). 자료는 로그인 없이 공개된 학교 시간표(src/data/timetable/professors.json)뿐이다. 문장은 화면이 만든다.
// 자료가 커서(약 110KB) 화면을 그린 뒤에 받는다(features/roadmap/useProfessors.ts). 받기 전(null)에는 이름을 비우고 과목을 막지 않는다.
import { z } from 'zod';

/** 학생의 학적: 주간 · 야간 */
export type Shift = 'day' | 'night';
const Row = z.tuple([z.enum(['d', 'n', 'b']), z.string(), z.string()]);
const Term = z.object({ y: z.number().int(), s: z.array(Row).min(1) });
const FileSchema = z.object({ checkedAt: z.string(), courses: z.record(z.string(), z.object({ 1: Term.optional(), 2: Term.optional() })) });
export type ProfessorFile = z.infer<typeof FileSchema>;

export const parseProfessors = (json: unknown): ProfessorFile => FileSchema.parse(json);

const mine = (kind: 'd' | 'n' | 'b', shift: Shift | undefined) => !shift || kind === 'b' || kind === (shift === 'day' ? 'd' : 'n');

export interface Teachers {
  /** 담당 교수(중복 없이). 시간표에 "강사"로만 적힌 분반은 뺀다 */
  names: string[];
  /** 자료의 연도 */
  year: number;
  semester: 1 | 2;
  /** 내 학적으로 신청할 수 있는 분반이 있는지 */
  open: boolean;
  /** 이 과목이 열리는 학적(합반이면 둘 다) */
  shifts: Shift[];
}

/** 그 학기의 담당 교수. semester를 주지 않으면 자료가 있는 학기. 시간표에 없으면 null */
export function teachersOf(code: string, semester: 1 | 2 | null, shift: Shift | undefined, file: ProfessorFile | null): Teachers | null {
  const c = file?.courses[code];
  const sem = semester ?? (c?.[1] ? 1 : 2);
  const t = c?.[sem];
  if (!t) return null;
  const own = t.s.filter(([k]) => mine(k, shift));
  const kinds = new Set(t.s.map(([k]) => k));
  return {
    names: [...new Set((own.length > 0 ? own : t.s).map(([, , n]) => n).filter(Boolean))],
    year: t.y,
    semester: sem,
    open: own.length > 0,
    shifts: [...(kinds.has('d') || kinds.has('b') ? (['day'] as const) : []), ...(kinds.has('n') || kinds.has('b') ? (['night'] as const) : [])],
  };
}

/** 내 학적으로 신청할 수 있는지. 학적을 고르지 않았거나 시간표에 없는 과목은 막지 않는다 */
export const shiftOpen = (code: string, semester: 1 | 2, shift: Shift | undefined, file: ProfessorFile | null): boolean => !shift || (teachersOf(code, semester, shift, file)?.open ?? true);

/** 분반 이름의 규칙(학교 시간표): A~M 주간, N~Y 야간. 숫자와 Z는 합반이 섞여 있어 막지 않는다 */
export const sectionOpen = (id: string, shift: Shift | undefined): boolean => !shift || !/^[A-Y]/.test(id) || (id[0] < 'N') === (shift === 'day');
