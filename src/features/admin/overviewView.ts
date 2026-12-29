// 운영 대시보드 "한눈에" 네 칸 · 목표 진로 · 트랙 조합의 화면 값과 CSV(D-059). 숫자는 lib/demand/overview.ts가 센 것(src/data/dummy/overview.json).
import { adminText as t } from '../../content/admin';
import { ko } from '../../content/ko';
import type { Curriculum } from '../../lib/curriculum/load';
import type { SafeCount } from '../../lib/demand';
import type { FieldRow, Overview } from '../../lib/demand/overview';
import type { DemandFile } from '../../lib/demand/sample';
import { csvOf } from './csv';

const count = (c: SafeCount) => (c.hidden ? t.under : t.people(c.value));

export type TileId = 'onTime' | 'noProgram' | 'alone' | 'busy';
export interface Tile {
  id: TileId;
  label: string;
  value: string;
  sub: string;
  /** 누르면 내려갈 구역(없으면 누를 수 없는 칸) */
  to: 'admin-field' | 'admin-combo' | 'admin-demand' | null;
}
export interface ComboView {
  label: string;
  students: number;
  text: string;
  inBook: boolean;
}
export interface OverviewView {
  basis: string;
  tiles: Tile[];
  field: { lead: string; rows: FieldRow[]; hidden: string | null; csv: string };
  combo: { lead: string; rows: ComboView[]; inBook: string; hidden: string | null; csv: string };
  seasonal: { lead: string; sub: string; rows: SeasonalView[]; more: string | null; hidden: string | null; csv: string };
}
export interface SeasonalView {
  code: string;
  name: string;
  semester: string;
  students: string;
  urgent: string;
  /** 개설 기준을 채우는지 */
  enough: boolean;
  open: string;
}
/** 화면에 보이는 계절학기 과목 수. 나머지는 CSV에 있다 */
export const SEASONAL_ROWS = 8;

export function buildOverviewView(o: Overview, demand: DemandFile, cur: Curriculum): OverviewView {
  const name = (id: string) => cur.units.get(id)?.name ?? id;
  const busy = demand.groups[0].result.courses.filter((c) => c.perSection !== null).sort((a, b) => b.perSection! - a.perSection! || b.planned - a.planned)[0];
  const f = t.field.columns;
  const c = t.combo.columns;
  const rows = o.combos.rows.map((r): ComboView => ({ label: r.units.map(name).join(' + '), students: r.students, text: t.people(r.students), inBook: r.inBook }));
  const g = t.seasonal;
  const min = o.seasonal.minStudents;
  const seasonal = o.seasonal.rows.map((r): SeasonalView => ({
    code: r.code,
    name: cur.catalog.get(r.code)?.name ?? r.code,
    semester: g.semester(r.semester),
    students: t.people(r.students),
    urgent: count(r.urgent),
    enough: r.students >= min,
    open: r.students >= min ? g.enough : g.short(min - r.students),
  }));
  const empty = o.goals.fields.find((x) => x.programs === 0);
  return {
    basis: t.basis(o.count),
    tiles: [
      { id: 'onTime', label: t.tiles.onTime, value: count(o.outlook.onTime), sub: t.tiles.onTimeSub(count(o.outlook.oneLate), count(o.outlook.moreLate)), to: null },
      { id: 'noProgram', label: t.tiles.noProgram, value: count(o.goals.noProgram), sub: t.tiles.noProgramSub, to: 'admin-field' },
      { id: 'alone', label: t.tiles.alone, value: count(o.combos.alone), sub: t.tiles.aloneSub, to: 'admin-combo' },
      {
        id: 'busy',
        label: t.tiles.busy,
        value: busy ? (cur.catalog.get(busy.code)?.name ?? busy.code) : t.tiles.none,
        sub: busy ? t.tiles.busySub(t.people(busy.planned), ko.adminDemand.sections(busy.sections!)) : '',
        to: 'admin-demand',
      },
    ],
    field: {
      lead: empty ? t.field.lead(empty.word) : t.field.leadOk,
      rows: o.goals.fields,
      hidden: o.goals.hiddenFields > 0 ? t.field.hidden(o.goals.hiddenFields) : null,
      csv: csvOf([[t.csvNote(o.count)], [f.word, f.students, f.courses, f.programs, f.certs], ...o.goals.fields.map((r) => [r.word, r.students, r.courses, r.programs, r.certs])]),
    },
    combo: {
      lead: t.combo.lead(o.combos.kinds, o.combos.aloneKinds),
      rows,
      inBook: t.combo.inBook(count(o.combos.inBook)),
      hidden: o.combos.aloneKinds > 0 ? t.combo.hidden(o.combos.aloneKinds) : null,
      csv: csvOf([[t.csvNote(o.count)], [c.units, c.students, c.inBook], ...rows.map((r) => [r.label, r.students, r.inBook ? t.combo.yes : t.combo.no])]),
    },
    seasonal: {
      lead: g.lead(o.seasonal.enough, min),
      sub: g.sub(count(o.seasonal.waiting)),
      rows: seasonal.slice(0, SEASONAL_ROWS),
      more: seasonal.length > SEASONAL_ROWS ? g.more(seasonal.length - SEASONAL_ROWS) : null,
      hidden: o.seasonal.hidden > 0 ? g.hidden(o.seasonal.hidden) : null,
      csv: csvOf([[t.csvNote(o.count)], [g.columns.name, g.columns.semester, g.columns.students, g.columns.urgent, g.columns.open(min)], ...seasonal.map((r) => [r.name, r.semester, r.students, r.urgent, r.open])]),
    },
  };
}
