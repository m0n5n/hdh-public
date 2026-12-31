// 서비스 소개(/about, W-2) 화면 값. 글은 docs/feature-plan.md·docs/architecture.md·docs/decisions.md·CLAUDE.md에 있는 사실만 옮긴 것이다(content/ko.ts about).
// "지금까지" 연표는 업데이트 노트(src/data/changes/changes.json)에서 큰 변화만 골라 오래된 것부터 놓는다. 지어내지 않는다.
import { ko } from '../../content/ko';
import raw from '../../data/changes/changes.json';

/** 연표에 올릴 큰 변화(업데이트 노트의 ref). 노트에 없는 ref는 건너뛴다 */
export const TIMELINE_REFS: readonly string[] = ['D-004~D-006', 'H-1', 'M-1', 'P-1 · D-016', 'V-3', 'AN-3', 'AN-5', 'D-078'];

export interface TimelineItem {
  ref: string;
  /** "11월 26일" */
  date: string;
  title: string;
}

export function aboutTimeline(entries: readonly { date: string; title: string; ref?: string }[] = raw.entries): TimelineItem[] {
  return TIMELINE_REFS.flatMap((ref) => {
    const e = entries.find((x) => x.ref === ref);
    return e ? [{ ref, date: ko.about.day(Number(e.date.slice(5, 7)), Number(e.date.slice(8, 10))), iso: e.date, title: e.title }] : [];
  })
    .sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0))
    .map(({ ref, date, title }) => ({ ref, date, title }));
}
