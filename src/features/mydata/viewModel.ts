// 내 데이터(/my-data, M-6) 화면 값: 저장된 항목 목록, 가져오기 미리보기 문장. 계산은 lib/backup이 한다.
import { ko } from '../../content/ko';
import { buildBackup, planImport, summarize, type ImportMode, type ParseResult } from '../../lib/backup';
import { cur } from '../demo/data';
import { MY_STORE_KEY } from '../demo/boot';
import { backupFits } from '../demo/usable';

export interface DataRow {
  kind: string;
  name: string;
  desc: string;
  count: string;
}

const rowsOf = (items: Readonly<Record<string, unknown>>): DataRow[] =>
  summarize(items).map((r) => ({ kind: r.kind, name: ko.myData.kinds[r.kind].name, desc: ko.myData.kinds[r.kind].desc, count: ko.myData.count(r.count) }));

export interface MyDataView {
  lead: string;
  rows: DataRow[];
  empty: boolean;
}

/** 저장소(키 → 문자열)로 지금 저장된 항목 목록 */
export function buildMyDataView(raw: Readonly<Record<string, string>>): MyDataView {
  const rows = rowsOf(buildBackup(raw, '').items);
  return { lead: ko.myData.lead(rows.length), rows, empty: rows.length === 0 };
}

export type ImportPreview =
  | { ok: false; error: string }
  | { ok: true; header: string; rows: DataRow[]; ignored: string | null; plan: string; next: Record<string, string> };

/** 고른 파일을 읽은 결과 + 지금 저장소 + 고른 방식 → 미리보기 */
export function buildImportPreview(parsed: ParseResult, current: Readonly<Record<string, string>>, mode: ImportMode): ImportPreview {
  if (!parsed.ok) return { ok: false, error: ko.myData.importErrors[parsed.error] };
  // 지금 교육과정에 없는 전공이 든 파일을 넣으면 모든 화면이 멈춘다. 받기 전에 막아 지금 데이터를 지킨다
  if (!backupFits(parsed.backup.items, buildBackup(current, '').items[MY_STORE_KEY], cur)) return { ok: false, error: ko.myData.importErrors['bad-shape'] };
  const p = planImport(current, parsed.backup, mode);
  return {
    ok: true,
    header: ko.myData.preview(parsed.backup.exportedAt, parsed.from),
    rows: rowsOf(parsed.backup.items),
    ignored: parsed.ignored.length > 0 ? ko.myData.ignored(parsed.ignored.length) : null,
    plan: ko.myData.planLine(p.added.length, p.changed.length, p.removed.length),
    next: p.next,
  };
}
