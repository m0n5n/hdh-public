// 업데이트 노트(/changes, M-6) 화면 값: 데이터 파일(src/data/changes/changes.json)을 날짜별로 묶는다(새것이 위).
import { ko } from '../../content/ko';
import raw from '../../data/changes/changes.json';

export interface ChangeEntry {
  date: string;
  kind: 'feature' | 'data' | 'design' | 'fix';
  title: string;
  body: string;
  ref: string;
}
export const CHANGES: readonly ChangeEntry[] = raw.entries as ChangeEntry[];

export interface ChangesView {
  lead: string;
  days: { date: string; label: string; items: (ChangeEntry & { kindLabel: string })[] }[];
}

export function buildChangesView(entries: readonly ChangeEntry[] = CHANGES): ChangesView {
  const sorted = entries.map((e, i) => ({ e, i })).sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date < b.e.date ? 1 : -1));
  const days: ChangesView['days'] = [];
  for (const { e } of sorted) {
    let day = days[days.length - 1];
    if (!day || day.date !== e.date) {
      day = { date: e.date, label: ko.changes.date(e.date), items: [] };
      days.push(day);
    }
    day.items.push({ ...e, kindLabel: ko.changes.kind[e.kind] });
  }
  return { lead: entries.length > 0 ? ko.changes.lead(entries.length, days[0].label) : '', days };
}
