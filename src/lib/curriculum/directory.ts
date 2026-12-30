// 학교 홈페이지의 전체 트랙·학과 목록(directory.json). 단위를 고르는 화면이 단과대학·학부별로 묶고 이름으로 찾는 데 쓴다.
// 고를 수 있는 단위는 units/*.json에 있는 것뿐이고, 과목코드가 없어 넣지 못한 단위는 "아직 지원하지 않음"으로 따로 돌려준다.
import { z } from 'zod';
import directoryJson from '../../data/curriculum/directory.json';
import reformsJson from '../../data/curriculum/reforms.json';

export const DirectoryEntrySchema = z.object({
  college: z.string().min(1),
  affiliation: z.string().min(1),
  name: z.string().min(1),
  status: z.string(),
  /** 앱에 있는 단위 ID. 과목코드가 없어 넣지 못한 단위는 null */
  unitId: z.string().regex(/^[a-z0-9-]+$/).nullable(),
  url: z.string().url(),
  /** 졸업 규칙이 일반 트랙과 다를 수 있어 "졸업요건 계산 확인 필요"를 보일 단위 */
  graduationCheck: z.boolean(),
  /** 단위 고르기에서 이 단위 옆에 보일 안내(예: "시간표에 전공으로 나오지 않음(개편된 트랙으로 보임)") */
  notice: z.string().nullable().default(null),
});
export type DirectoryEntry = z.infer<typeof DirectoryEntrySchema>;
export const DirectorySchema = z.object({ units: z.array(DirectoryEntrySchema).min(1) });

/**
 * 학사 개편(reforms.json, docs/reforms.md). 새 이름은 보여 주기와 찾기에만 쓴다.
 * 트랙 변경 기준과 재학생 소속이 옛 이름으로 적혀 있어 계산에 쓰는 college·affiliation은 바꾸지 않는다.
 */
export const ReformSchema = z.object({
  /** college 단과대학 이름 · affiliation 학부(과) 이름 · belongs 학과가 들어갈 새 학부 · unit 트랙·학과 이름 · added 새로 생기는 학과 */
  kind: z.enum(['college', 'affiliation', 'belongs', 'unit', 'added']),
  college: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  when: z.string().min(1),
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.string().url(),
});
export type Reform = z.infer<typeof ReformSchema>;
export const ReformsSchema = z.object({ reforms: z.array(ReformSchema) });

export interface Directory {
  entries: DirectoryEntry[];
  byUnit: Map<string, DirectoryEntry>;
  reforms: Reform[];
}

export function loadDirectory(raw: unknown = directoryJson, rawReforms: unknown = reformsJson): Directory {
  const { units } = DirectorySchema.parse(raw);
  const byUnit = new Map<string, DirectoryEntry>();
  for (const e of units) if (e.unitId) byUnit.set(e.unitId, e);
  return { entries: units, byUnit, reforms: ReformsSchema.parse(rawReforms).reforms };
}

/** 이 단과대학의 새 이름. 바뀌지 않으면 null */
export const collegeReform = (dir: Directory, college: string | null): Reform | null => dir.reforms.find((r) => r.kind === 'college' && r.from === college) ?? null;
/** 이 학부(과)의 새 이름(affiliation)이나 이 학과가 들어갈 새 학부(belongs). 바뀌지 않으면 null */
export const affiliationReform = (dir: Directory, college: string | null, affiliation: string | null): Reform | null =>
  dir.reforms.find((r) => (r.kind === 'affiliation' || r.kind === 'belongs') && r.college === college && r.from === affiliation) ?? null;
/** 이 트랙·학과의 새 이름. 바뀌지 않으면 null */
export const unitReform = (dir: Directory, e: DirectoryEntry | null): Reform | null => (e ? (dir.reforms.find((r) => r.kind === 'unit' && r.college === e.college && r.from === e.name) ?? null) : null);

/** 찾기에 쓰는 새 이름들 */
const newNames = (dir: Directory, e: DirectoryEntry | null): string[] =>
  e ? [collegeReform(dir, e.college), affiliationReform(dir, e.college, e.affiliation), unitReform(dir, e)].flatMap((r) => (r ? [r.to] : [])) : [];

/** 이름 찾기용: 띄어쓰기와 가운뎃점(ㆍ·)을 무시하고, 영문은 대소문자를 가리지 않는다 */
export const nameKey = (s: string) => s.normalize('NFC').replace(/[\sㆍ·‧・&]/g, '').toLowerCase();
const matches = (query: string, ...texts: string[]) => {
  const q = nameKey(query);
  return q === '' || texts.some((t) => nameKey(t).includes(q));
};

export interface UnitChoice {
  id: string;
  name: string;
  kind: string;
  /** 마이크로디그리 유형(units/md-*.json의 md). 단위 고르기에서 유형별로 묶는다 */
  md?: { type: string; form: string };
}
export interface UnitGroup {
  /** 단과대학. 목록에 없는 단위(마이크로디그리, 예시 단위)는 null */
  college: string | null;
  affiliation: string | null;
  units: (UnitChoice & { graduationCheck: boolean; notice: string | null })[];
}

/**
 * 고를 수 있는 단위를 단과대학 → 학부(과) 순서(학교 목록 순서)로 묶는다. query가 있으면 단위·학부·단과대학 이름에 들어 있는 것만 남긴다.
 * keep에 준 단위는 검색에 걸리지 않아도 남긴다(지금 고른 단위가 목록에서 사라지지 않게).
 */
export function groupUnits(dir: Directory, choices: UnitChoice[], query = '', keep: string[] = []): UnitGroup[] {
  const groups: UnitGroup[] = [];
  const order = new Map(dir.entries.map((e, i) => [e.unitId ?? `#${i}`, i]));
  const sorted = [...choices].sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
  for (const u of sorted) {
    const e = dir.byUnit.get(u.id) ?? null;
    if (!keep.includes(u.id) && !matches(query, u.name, e?.affiliation ?? '', e?.college ?? '', ...newNames(dir, e))) continue;
    const college = e?.college ?? null;
    const affiliation = e?.affiliation ?? null;
    let g = groups.find((x) => x.college === college && x.affiliation === affiliation);
    if (!g) groups.push((g = { college, affiliation, units: [] }));
    g.units.push({ ...u, graduationCheck: e?.graduationCheck ?? false, notice: e?.notice ?? null });
  }
  return groups;
}

/** 학교 홈페이지에 과목코드가 없어 아직 고를 수 없는 단위. 단과대학별로 묶는다 */
export function unsupportedUnits(dir: Directory, query = ''): { college: string; units: DirectoryEntry[] }[] {
  const out: { college: string; units: DirectoryEntry[] }[] = [];
  for (const e of dir.entries) {
    if (e.unitId || !matches(query, e.name, e.affiliation, e.college, ...newNames(dir, e))) continue;
    let g = out.find((x) => x.college === e.college);
    if (!g) out.push((g = { college: e.college, units: [] }));
    g.units.push(e);
  }
  return out;
}

/** 새로 생기는 학과. 교육과정을 확인하기 전이라 고를 수 없다 */
export function addedUnits(dir: Directory, query = ''): Reform[] {
  return dir.reforms.filter((r) => r.kind === 'added' && matches(query, r.to, r.from, r.college, collegeReform(dir, r.college)?.to ?? ''));
}

export const needsGraduationCheck = (dir: Directory, unitId: string | undefined | null): boolean => !!unitId && (dir.byUnit.get(unitId)?.graduationCheck ?? false);

/**
 * 전공을 정하지 않고 입학하는 모집단위(자유전공). 2학년이 되기 전에 고른다: 제1트랙은 예술학부를 뺀 43개, 제2트랙은 48개 전부.
 * 성인학습자단과대학 · 계약학과 · 외국인학부는 이 48개에 들지 않는다. https://www.hansung.ac.kr/hansung/6023/subview.do (2026-12-30 확인)
 */
export const OPEN_MAJOR = '상상력인재학부';
const OUTSIDE_OPEN: readonly string[] = ['미래플러스대학', '글로벌인재대학'];
export const NOT_FIRST_FOR_OPEN = '예술학부';
export function openMajorEntries(dir: Directory, role: 'primary' | 'secondary'): (DirectoryEntry & { unitId: string })[] {
  return dir.entries.filter(
    (e): e is DirectoryEntry & { unitId: string } => !!e.unitId && !OUTSIDE_OPEN.includes(e.college) && !e.name.includes('계약') && (role === 'secondary' || e.affiliation !== NOT_FIRST_FOR_OPEN),
  );
}

let cachedDirectory: Directory | null = null;
/**
 * 학생의 단과대학. 학생 정보에 없으면(트랙제 학부 학생) 학교 목록에서 소속 학부의 단과대학을 찾는다.
 * 1학년 교양필수 일괄 등록 학기가 단과대학마다 다르다(학업이수가이드 p.16). 상상력인재학부는 고른 전공이 아니라 입학한 학부의 단과대학(창의융합대학)을 따른다.
 */
export function collegeOf(student: { college: string | null; affiliation: string }, dir: Directory = (cachedDirectory ??= loadDirectory())): string | null {
  const entered = student.affiliation === OPEN_MAJOR ? null : student.college;
  return entered ?? dir.entries.find((e) => e.affiliation === student.affiliation)?.college ?? null;
}
