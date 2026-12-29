// 교육과정 데이터를 읽어 검사하고, 학생의 학번·소속·이수 과정에 맞는 규칙 묶음을 고른다.
import { z } from 'zod';
import catalogJson from '../../data/curriculum/catalog.json';
import changeRulesJson from '../../data/curriculum/change-rules.json';
import commonJson from '../../data/curriculum/common.json';
import programsJson from '../../data/curriculum/programs.json';
import substitutionsJson from '../../data/curriculum/substitutions.json';
import { unitFiles } from '../../data/curriculum/units';
import { withCenter } from '../center/override';
import {
  CatalogSchema,
  ChangeRulesSchema,
  CommonSchema,
  ProgramsSchema,
  SubstitutionsSchema,
  UnitSchema,
  type Category,
  type CategoryMin,
  type ChangeRuleVersion,
  type CommonVersion,
  type Course,
  type MdAddition,
  type MinorAddition,
  type ProgramVersion,
  type SlotRole,
  type Student,
  type Substitution,
  type Unit,
  type UnitVersion,
  type Years,
} from './schema';

export interface Curriculum {
  /** 규칙 데이터를 학교 자료와 마지막으로 맞춘 날(YYYY-MM-DD) */
  updatedAt: string;
  catalog: Map<string, Course>;
  commons: CommonVersion[];
  programs: ProgramVersion[];
  additions: { minor?: MinorAddition; md?: MdAddition };
  units: Map<string, Unit>;
  substitutions: Substitution[];
  /** 대체 과목 표로 이어진 과목 묶음. 과목 코드 → 같은 과목으로 보는 코드들(자기 자신 포함) */
  equivalents: Map<string, ReadonlySet<string>>;
  /** 대체 인정 과목(sameCourse가 false·null): 옛 과목 코드 → 이수를 인정하는 과목 코드들. 같은 과목이 아니라 재수강으로 묶지 않는다 */
  recognizedAs: Map<string, string[]>;
  changeRules: ChangeRuleVersion[];
}

export interface RawCurriculum {
  catalog: unknown;
  common: unknown;
  programs: unknown;
  substitutions: unknown;
  changeRules: unknown;
  units: Record<string, unknown>;
}

/** 지원하는 평점 만점. 다른 기준이 들어오면 계산이 틀리므로 읽을 때 막는다. */
export const SUPPORTED_GPA_SCALES = [4.5] as const;

export function inYears(y: Years, year: number): boolean {
  return year >= y.from && (y.to === undefined || year <= y.to);
}

function parseFile<S extends z.ZodType>(file: string, schema: S, value: unknown): z.infer<S> {
  const r = schema.safeParse(value);
  if (!r.success) throw new Error(`교육과정 데이터 형식 오류: ${file}\n${z.prettifyError(r.error)}`);
  return r.data;
}

/**
 * A→B, B→C처럼 이어진 같은 과목(이름만 바뀐 과목)을 한 묶음으로 만든다.
 * 대체 인정 과목(sameCourse: false)은 동일교과목이 아니므로 묶지 않는다. 교양필수의 대체 인정은 common.json 묶음의 oneOf가 맡는다.
 */
function buildEquivalents(substitutions: Substitution[]): Map<string, ReadonlySet<string>> {
  const group = new Map<string, Set<string>>();
  for (const { from, to, sameCourse } of substitutions) {
    if (!sameCourse) continue;
    const merged = new Set<string>([from, to, ...(group.get(from) ?? []), ...(group.get(to) ?? [])]);
    for (const code of merged) group.set(code, merged);
  }
  return group;
}

/** 대체 인정 과목(같은 과목이 아니거나 같은 과목인지 모름): 옛 과목 → 인정하는 과목들 */
function buildRecognized(substitutions: Substitution[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const { from, to, sameCourse } of substitutions) if (sameCourse !== true) m.set(from, [...(m.get(from) ?? []), to]);
  return m;
}

/** JSON 원본을 검사해 계산에 쓰는 형태로 바꾼다. 형식이 틀리면 어느 파일인지 알려 주며 멈춘다. */
export function parseCurriculum(raw: RawCurriculum): Curriculum {
  const catalog = parseFile('catalog.json', CatalogSchema, raw.catalog);
  const common = parseFile('common.json', CommonSchema, raw.common);
  const programs = parseFile('programs.json', ProgramsSchema, raw.programs);
  const subs = parseFile('substitutions.json', SubstitutionsSchema, raw.substitutions);
  const changeRules = parseFile('change-rules.json', ChangeRulesSchema, raw.changeRules);
  const units = new Map<string, Unit>();
  for (const [file, v] of Object.entries(raw.units)) {
    const u = parseFile(`units/${file}`, UnitSchema, v);
    if (units.has(u.id)) throw new Error(`교육과정 단위 id가 겹친다: ${u.id}`);
    units.set(u.id, u);
  }
  const courseCodes = new Set(catalog.courses.map((c) => c.code));
  const liberalAreas = new Set<string>();
  for (const c of common.versions) {
    if (!SUPPORTED_GPA_SCALES.includes(c.gpaScale as (typeof SUPPORTED_GPA_SCALES)[number])) {
      throw new Error(`common.json ${c.id}: 평점 ${c.gpaScale} 만점은 아직 지원하지 않는다(evaluate.ts의 GRADE_POINT).`);
    }
    const rules = c.liberalRules;
    if (!rules) continue;
    const groups = [...rules.required, ...rules.variants.flatMap((v) => [...(v.required ?? []), ...(v.replace ?? [])])];
    for (const g of groups) {
      const missing = g.oneOf.filter((code) => !courseCodes.has(code));
      if (missing.length > 0) throw new Error(`common.json ${c.id}: 필수교양 "${g.label}"의 과목 ${missing.join(', ')}이(가) 교과목 사전에 없다.`);
    }
    for (const d of [rules.distribution, ...rules.variants.map((v) => v.distribution)]) {
      if (!d) continue;
      if (d.minAreas > d.areas.length) throw new Error(`common.json ${c.id}: 선택필수교양 분야 수(${d.areas.length})가 채워야 할 분야 수(${d.minAreas})보다 적다.`);
      for (const a of d.areas) liberalAreas.add(a);
    }
    for (const l of rules.legacyAreaCredit) {
      const missing = l.codes.filter((code) => !courseCodes.has(code));
      if (missing.length > 0) throw new Error(`common.json ${c.id}: 영역 인정 과목 ${missing.join(', ')}이(가) 교과목 사전에 없다.`);
    }
  }
  for (const course of catalog.courses) {
    if (course.liberalArea && !liberalAreas.has(course.liberalArea)) {
      throw new Error(`catalog.json ${course.code}: 선택필수교양 분야 "${course.liberalArea}"가 common.json의 분야 목록에 없다.`);
    }
    if (course.liberalArea && !course.liberalArts) throw new Error(`catalog.json ${course.code}: 선택필수교양 분야가 있으면 liberalArts가 true여야 한다.`);
  }
  return {
    updatedAt: common.updatedAt,
    catalog: new Map(catalog.courses.map((c) => [c.code, c])),
    commons: common.versions,
    programs: programs.versions,
    additions: {
      minor: programs.additions.find((a): a is MinorAddition => a.id === 'minor'),
      md: programs.additions.find((a): a is MdAddition => a.id === 'md'),
    },
    units,
    substitutions: subs.items,
    equivalents: buildEquivalents(subs.items),
    recognizedAs: buildRecognized(subs.items),
    changeRules: changeRules.versions,
  };
}

/** 저장소의 교육과정 파일. 고친 단위와 과목을 주면 그 자리만 바꿔 읽는다(운영 대시보드의 자료 관리) */
export function curriculumFrom(units: Record<string, unknown> = {}, courses: readonly { code: string }[] = []): Curriculum {
  const changed = new Map(courses.map((c) => [c.code, c]));
  const known = new Set(catalogJson.courses.map((c) => c.code));
  return parseCurriculum({
    catalog: courses.length === 0 ? catalogJson : { courses: [...catalogJson.courses.map((c) => changed.get(c.code) ?? c), ...courses.filter((c) => !known.has(c.code))] },
    common: commonJson,
    programs: programsJson,
    substitutions: substitutionsJson,
    changeRules: changeRulesJson,
    units: { ...unitFiles, ...units },
  });
}

let cached: Curriculum | null = null;
/** 교육과정 데이터. 화면과 테스트는 모두 이 함수로 읽는다. 운영 대시보드에서 적용한 과목표가 있으면 그것을 함께 읽는다 */
export function loadCurriculum(): Curriculum {
  cached ??= withCenter('curriculum', (d) => curriculumFrom(d.units, d.courses), () => curriculumFrom());
  return cached;
}

/** 같은 과목으로 보는 코드들(대체 과목 포함). 표에 없으면 자기 자신뿐이다. */
export function sameCourses(cur: Curriculum, code: string): ReadonlySet<string> {
  return cur.equivalents.get(code) ?? new Set([code]);
}

// 단위 판(version)마다 과목 코드 → 이수구분 표를 한 번만 만든다.
const categoryIndex = new WeakMap<UnitVersion, Map<string, Category>>();
function categoriesOf(version: UnitVersion): Map<string, Category> {
  let m = categoryIndex.get(version);
  if (!m) {
    m = new Map(version.courses.map((c) => [c.code, c.category]));
    categoryIndex.set(version, m);
  }
  return m;
}

/** 기록된 과목이 이 단위(판)에서 어느 과목, 어느 이수구분으로 인정되는지 찾는다. 대체 과목 표를 함께 본다. */
export function matchInVersion(cur: Curriculum, version: UnitVersion, code: string): { code: string; category: Category; viaSubstitution: boolean } | null {
  const index = categoriesOf(version);
  const direct = index.get(code);
  if (direct) return { code, category: direct, viaSubstitution: false };
  for (const other of sameCourses(cur, code)) {
    const category = index.get(other);
    if (category) return { code: other, category, viaSubstitution: true };
  }
  // 대체 인정 과목(옛 과목의 이수를 인정, 예: CTS0014 → CTS0016)도 전공 과목표의 요건으로 센다.
  for (const other of cur.recognizedAs.get(code) ?? []) {
    const category = index.get(other);
    if (category) return { code: other, category, viaSubstitution: true };
  }
  return null;
}

// ---------- 규칙 묶음 고르기 ----------
/** 학생의 설정으로는 규칙 묶음을 만들 수 없을 때 던진다. 화면은 이 오류의 message를 그대로 보여 줘도 된다. */
export class BundleError extends Error {
  override name = 'BundleError';
}

export interface BundleSlot {
  role: SlotRole;
  label: string;
  min: CategoryMin;
  unit: Unit;
  version: UnitVersion;
}
interface BundleAdditionBase {
  label: string;
  unit: Unit;
  version: UnitVersion;
}
export type BundleAddition =
  | (BundleAdditionBase & { type: 'minor'; min: CategoryMin; reducesFreeElective: boolean })
  | (BundleAdditionBase & { type: 'md'; credits: number });
/**
 * 학번에 맞는 판이 없어 가장 가까운 판으로 계산한 단위(예: 2021학번인데 과목표가 2023학번부터만 있음).
 * 계산은 멈추지 않고, 화면이 "학부(과)에 확인" 안내를 붙인다.
 */
export interface VersionNote {
  kind: 'nearest-version';
  unitId: string;
  unitName: string;
  admissionYear: number;
  /** 대신 쓴 판의 첫 학번 */
  usedYear: number;
}

export interface Bundle {
  admissionYear: number;
  /** 가장 가까운 판으로 대신 계산한 단위. 학번에 맞는 판이 모두 있으면 빈 배열 */
  versionNotes: VersionNote[];
  common: CommonVersion;
  program: ProgramVersion;
  slots: BundleSlot[];
  additions: BundleAddition[];
}

export const sumMin = (min: CategoryMin): number => min.전공기초 + min.전공필수 + min.전공선택;

/** 그 학번에 적용할 단위의 판. 없으면 null */
export function findUnitVersion(unit: Unit, year: number): UnitVersion | null {
  return unit.versions.find((x) => inYears(x.years, year)) ?? null;
}

/** 학번까지의 거리(그 판의 학번 범위 안이면 0) */
const yearDistance = (y: Years, year: number): number => (year < y.from ? y.from - year : y.to !== undefined && year > y.to ? year - y.to : 0);

/**
 * 그 학번에 맞는 판, 없으면 가장 가까운 판(거리가 같으면 뒤 학번 판). exact가 false면 대신 쓴 판이다.
 * 트랙·학과 과목표는 2023학번부터만 있어(적용 학번 가정, docs/decisions.md 22) 그 전 학번은 2023학번 판으로 계산한다.
 */
export function nearestUnitVersion(unit: Unit, year: number): { version: UnitVersion; exact: boolean } {
  const exact = findUnitVersion(unit, year);
  if (exact) return { version: exact, exact: true };
  const sorted = [...unit.versions].sort((a, b) => yearDistance(a.years, year) - yearDistance(b.years, year) || b.years.from - a.years.from);
  return { version: sorted[0], exact: false };
}

function unitVersion(unit: Unit, year: number, notes: VersionNote[]): UnitVersion {
  const { version, exact } = nearestUnitVersion(unit, year);
  if (!exact) notes.push({ kind: 'nearest-version', unitId: unit.id, unitName: unit.name, admissionYear: year, usedYear: version.years.from });
  return version;
}

function getUnit(cur: Curriculum, id: string): Unit {
  const unit = cur.units.get(id);
  if (!unit) throw new BundleError(`교육과정 단위 ${id}가 없다.`);
  return unit;
}

/** 학생의 학번, 소속, 이수 과정, 고른 트랙·학과로 적용할 규칙 묶음을 정한다. */
export function selectBundle(cur: Curriculum, s: Student): Bundle {
  const year = s.admissionYear;
  const common = cur.commons.find((c) => inYears(c.years, year));
  if (!common) throw new BundleError(`${year}학번에 적용할 학교 공통 요건이 없다(common.json).`);
  const program = cur.programs.find((p) => p.id === s.program && inYears(p.years, year));
  if (!program) throw new BundleError(`${year}학번에 적용할 이수 과정 ${s.program}이 없다(programs.json).`);

  const versionNotes: VersionNote[] = [];
  const slots: BundleSlot[] = program.slots.map((slot) => {
    const unitId = s.slots[slot.role];
    if (!unitId) throw new BundleError(`${program.name}의 ${slot.label}에 해당하는 교육과정 단위를 고르지 않았다.`);
    const unit = getUnit(cur, unitId);
    if (unit.kind === 'md') throw new BundleError(`${unit.name}은 마이크로디그리라서 ${slot.label}으로 고를 수 없다.`);
    const variant = slot.variants?.find((v) => v.when.college === s.college);
    return { role: slot.role, label: slot.label, min: variant?.min ?? slot.min, unit, version: unitVersion(unit, year, versionNotes) };
  });

  const additions: BundleAddition[] = s.additions.map((a) => {
    const unit = getUnit(cur, a.unit);
    if (a.type === 'minor') {
      const rule = cur.additions.minor;
      if (!rule || !inYears(rule.years, year)) throw new BundleError(`${year}학번에는 부전공 규칙이 없다.`);
      if (unit.kind === 'md') throw new BundleError(`${unit.name}은 마이크로디그리라서 부전공으로 더할 수 없다.`);
      return { type: 'minor', label: rule.label, unit, version: unitVersion(unit, year, versionNotes), min: rule.min, reducesFreeElective: rule.reducesFreeElective };
    }
    const rule = cur.additions.md;
    if (!rule || !inYears(rule.years, year)) throw new BundleError(`${year}학번에는 마이크로디그리 규칙이 없다.`);
    if (unit.kind !== 'md') throw new BundleError(`${unit.name}은 마이크로디그리 과정이 아니다.`);
    return { type: 'md', label: rule.label, unit, version: unitVersion(unit, year, versionNotes), credits: rule.credits };
  });

  // 같은 단위를 두 자리에 넣으면 학점을 두 번 세게 되므로 막는다.
  const used = [...slots.map((x) => x.unit), ...additions.map((x) => x.unit)];
  const twice = used.find((u, i) => used.findIndex((x) => x.id === u.id) !== i);
  if (twice) throw new BundleError(`${twice.name}을 두 번 골랐다. 서로 다른 전공을 골라야 한다.`);
  // 부전공 자리가 이미 있는 이수 과정(융합전공 II)에 부전공을 하나 더하는 조합은 아직 판정하지 않는다.
  if (additions.filter((a) => a.type === 'minor').length > 1 || (additions.some((a) => a.type === 'minor') && slots.some((x) => x.role === 'minor'))) {
    throw new BundleError('부전공을 두 개 이상 두는 조합은 아직 계산하지 못한다. 학사운영팀 안내를 확인해 달라.');
  }

  return { admissionYear: year, versionNotes, common, program, slots, additions };
}
