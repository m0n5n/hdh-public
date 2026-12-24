// 단위(트랙·학과·부전공·MD) 고르기: 단과대학·학부별 묶음, 이름 찾기, 아직 지원하지 않는 단위 목록, "졸업요건 계산 확인 필요" 안내.
// 트랙 변경, 새 로드맵, 선배 로드맵 화면이 같이 쓴다.
import { addedUnits, affiliationReform, collegeReform, groupUnits, needsGraduationCheck, unitReform, unsupportedUnits, type Directory, type DirectoryEntry, type Reform, type UnitChoice } from '../../lib/curriculum/directory';
import type { Curriculum } from '../../lib/curriculum/load';
import { ko } from '../../content/ko';

export interface UnitPickerOption {
  id: string;
  label: string;
}
export interface UnitPickerGroup {
  label: string;
  options: UnitPickerOption[];
}
export interface UnsupportedItem {
  name: string;
  affiliation: string;
  reason: string;
  url: string;
}
export interface UnitPickerViewModel {
  groups: UnitPickerGroup[];
  /** 찾는 이름에 맞는 단위가 하나도 없을 때의 안내. 있으면 null */
  noMatch: string | null;
  unsupported: { college: string; items: UnsupportedItem[] }[];
  unsupportedCount: number;
  /** 고른 단위(keep의 첫 단위)에 붙은 학교 목록 안내(예: 시간표에 전공으로 나오지 않음). 없으면 null */
  selectedNotice: string | null;
}

/** 마이크로디그리 유형 묶음 순서(학교 안내 순서) */
export const MD_FORM_ORDER = ['융합형', '현장연계형', '대학공동형', '현장심화형'];

/** 학교 목록의 상태 칸 → 짧은 이유 */
export function unsupportedReason(status: string): string {
  if (status.includes('신설 학과')) return ko.units.reason.newDept;
  if (status.includes('개편 전')) return ko.units.reason.oldTrack;
  if (status.includes('시간표에 개설 과목 없음')) return ko.units.reason.notOffered;
  if (status.includes('찾지 못함')) return ko.units.reason.partlyCoded;
  if (status.includes('시간표에 전공으로 나오지 않음')) return ko.units.reason.notInTimetable;
  if (status.includes('전공선택만') || status.includes('전공기초가 없고')) return ko.units.reason.categories;
  if (status.includes('모듈형')) return ko.units.reason.module;
  if (status.includes('이미지')) return ko.units.reason.image;
  if (status.includes('게시물 없음') || status.includes('내용 없음')) return ko.units.reason.empty;
  return ko.units.reason.uncoded;
}

/** 이름 뒤에 새 이름을 붙인다. 예: "디자인대학 · 글로벌패션산업학부 → AI디자인대학 · AI패션학부 (2027학년도부터)" */
const withNext = (label: string, ...next: (Reform | null)[]): string => {
  const known = next.filter((r): r is Reform => r !== null);
  return known.length > 0 ? ko.units.renamed(label, known[0].when, known.map((r) => r.to)) : label;
};
const unitName = (dir: Directory, e: DirectoryEntry | null, label: string): string => withNext(label, unitReform(dir, e));

export function buildUnitPicker(dir: Directory, choices: UnitChoice[], query = '', keep: string[] = []): UnitPickerViewModel {
  const option = (u: ReturnType<typeof groupUnits>[number]['units'][number]): UnitPickerOption => ({
    id: u.id,
    label: unitName(dir, dir.byUnit.get(u.id) ?? null, `${u.name}${u.kind === 'department' && !/학과$/.test(u.name) ? ko.units.department : ''}${u.graduationCheck ? ko.units.checkMark : ''}${u.notice ? ko.units.noticeMark : ''}`),
  });
  const groups = groupUnits(dir, choices, query, keep).flatMap((g): UnitPickerGroup[] => {
    if (g.college && g.affiliation) return [{ label: withNext(ko.units.group(g.college, g.affiliation), collegeReform(dir, g.college), affiliationReform(dir, g.college, g.affiliation)), options: g.units.map(option) }];
    // 학교 목록에 없는 단위(마이크로디그리)는 유형별로 묶는다(유형1 융합형 → 현장연계형 → 대학공동형 → 유형2 현장심화형)
    const forms = [...MD_FORM_ORDER, null];
    return forms.flatMap((form) => {
      const units = g.units.filter((u) => (u.md?.form ?? null) === form);
      if (units.length === 0) return [];
      const md = units[0].md;
      return [{ label: form && md ? ko.units.mdGroup(md.type, form) : ko.units.otherGroup, options: units.map(option) }];
    });
  });
  const matched = groups.reduce((n, g) => n + g.options.filter((o) => !keep.includes(o.id)).length, 0);
  const added = addedUnits(dir, query).map((r) => ({ college: r.college, item: { name: r.to, affiliation: r.from, reason: ko.units.reason.added(r.when), url: r.source } }));
  const missing = unsupportedUnits(dir, query).map((g) => ({
    college: g.college,
    items: g.units.map((e): UnsupportedItem => ({ name: unitName(dir, e, e.name), affiliation: e.affiliation, reason: unsupportedReason(e.status), url: e.url })),
  }));
  // 새 학과는 그 단과대학 묶음의 끝에 둔다. 묶음이 없으면(다른 미지원 단위가 없는 단과대학) 새로 만든다
  for (const a of added) {
    const g = missing.find((x) => x.college === a.college);
    if (g) g.items.push(a.item);
    else missing.push({ college: a.college, items: [a.item] });
  }
  const unsupported = missing.map((g) => ({ ...g, college: withNext(g.college, collegeReform(dir, g.college)) }));
  return {
    groups,
    noMatch: query.trim() !== '' && matched === 0 ? ko.units.noMatch : null,
    unsupported,
    unsupportedCount: unsupportedUnits(dir).reduce((n, g) => n + g.units.length, 0) + addedUnits(dir).length,
    selectedNotice: keep[0] ? (dir.byUnit.get(keep[0])?.notice ?? null) : null,
  };
}

/** 고른 단위 가운데 졸업 규칙이 다를 수 있는 단위가 있으면 안내 문장. 없으면 null */
export function graduationCheckNote(dir: Directory, cur: Curriculum, unitIds: (string | undefined | null)[]): string | null {
  const names = [...new Set(unitIds)].filter((id): id is string => needsGraduationCheck(dir, id)).map((id) => cur.units.get(id)?.name ?? id);
  return names.length > 0 ? ko.units.graduationCheck(names) : null;
}
