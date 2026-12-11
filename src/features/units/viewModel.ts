// 단위(트랙·학과·부전공·MD) 고르기: 단과대학·학부별 묶음, 이름 찾기, 아직 지원하지 않는 단위 목록, "졸업요건 계산 확인 필요" 안내.
// 트랙 변경, 새 로드맵, 선배 로드맵 화면이 같이 쓴다.
import { groupUnits, needsGraduationCheck, unsupportedUnits, type Directory, type UnitChoice } from '../../lib/curriculum/directory';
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

export function buildUnitPicker(dir: Directory, choices: UnitChoice[], query = '', keep: string[] = []): UnitPickerViewModel {
  const option = (u: ReturnType<typeof groupUnits>[number]['units'][number]): UnitPickerOption => ({
    id: u.id,
    label: `${u.name}${u.kind === 'department' && !/학과$/.test(u.name) ? ko.units.department : ''}${u.graduationCheck ? ko.units.checkMark : ''}${u.notice ? ko.units.noticeMark : ''}`,
  });
  const groups = groupUnits(dir, choices, query, keep).flatMap((g): UnitPickerGroup[] => {
    if (g.college && g.affiliation) return [{ label: ko.units.group(g.college, g.affiliation), options: g.units.map(option) }];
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
  const unsupported = unsupportedUnits(dir, query).map((g) => ({
    college: g.college,
    items: g.units.map((e) => ({ name: e.name, affiliation: e.affiliation, reason: unsupportedReason(e.status), url: e.url })),
  }));
  return {
    groups,
    noMatch: query.trim() !== '' && matched === 0 ? ko.units.noMatch : null,
    unsupported,
    unsupportedCount: unsupportedUnits(dir).reduce((n, g) => n + g.units.length, 0),
    selectedNotice: keep[0] ? (dir.byUnit.get(keep[0])?.notice ?? null) : null,
  };
}

/** 고른 단위 가운데 졸업 규칙이 다를 수 있는 단위가 있으면 안내 문장. 없으면 null */
export function graduationCheckNote(dir: Directory, cur: Curriculum, unitIds: (string | undefined | null)[]): string | null {
  const names = [...new Set(unitIds)].filter((id): id is string => needsGraduationCheck(dir, id)).map((id) => cur.units.get(id)?.name ?? id);
  return names.length > 0 ? ko.units.graduationCheck(names) : null;
}
