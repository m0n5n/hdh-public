// 사용 가이드 페이지(/guide, G-2) 값: 재생 목록 카드 3장, 장 목차(본 장 체크), 다음 장. 화면(components/GuidePage.tsx)은 이 값만 그린다(tests/guide-page.test.ts).
import { ko } from '../../content/ko';
import type { Destination } from '../demo/screens';
import { featuresOfChapter } from './features';
import { stepMs } from './player/state';
import { CHAPTERS } from './scenes';
import type { GuideChapter } from './schema';

/** 맨 위 큰 카드 3장 = 재생 목록(장 id를 본 순서대로) */
export const PLAYLISTS = [
  { id: 'first', art: 'signpost', chapters: ['start', 'transcript', 'quick'] },
  { id: 'left', art: 'checklist', chapters: ['status', 'roadmap', 'activities'] },
  { id: 'change', art: 'chat', chapters: ['change', 'quick', 'consult'] },
] as const;
export type PlaylistId = (typeof PLAYLISTS)[number]['id'];

/** 장 하나를 1×로 끝까지 보는 시간(초) */
export const chapterSeconds = (c: GuideChapter): number => Math.round(c.steps.reduce((a, s) => a + stepMs(s), 0) / 1000);
/** 분으로 올림(카드의 "3분") */
const minutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));

export interface PlaylistCard {
  id: PlaylistId;
  art: (typeof PLAYLISTS)[number]['art'];
  title: string;
  /** "3장 · 2분" */
  meta: string;
  /** 장 이름들 */
  chapters: string[];
  first: string;
}

export function playlistCards(chapters: readonly GuideChapter[] = CHAPTERS): PlaylistCard[] {
  return PLAYLISTS.map((p) => {
    const list = p.chapters.map((id) => chapters.find((c) => c.id === id)!);
    return { id: p.id, art: p.art, title: ko.manual.playlists[p.id], meta: ko.manual.playlistMeta(list.length, minutes(list.reduce((a, c) => a + chapterSeconds(c), 0))), chapters: list.map((c) => c.title), first: p.chapters[0] };
  });
}

/** 다음 장: 재생 목록을 보고 있으면 그 목록의 다음, 아니면 장 순서의 다음. 마지막이면 null */
export function nextChapter(current: string, playlist: PlaylistId | null, chapters: readonly GuideChapter[] = CHAPTERS): string | null {
  const order: readonly string[] = playlist ? PLAYLISTS.find((p) => p.id === playlist)!.chapters : chapters.map((c) => c.id);
  const i = order.indexOf(current);
  return i >= 0 && i + 1 < order.length ? order[i + 1] : null;
}

export interface TocRow {
  id: string;
  /** "1장" */
  number: string;
  title: string;
  lead: string;
  /** "4단계 · 20초" */
  meta: string;
  seen: boolean;
  current: boolean;
}

export function guideToc(current: string, seen: readonly string[], chapters: readonly GuideChapter[] = CHAPTERS): { rows: TocRow[]; progress: string } {
  const rows = chapters.map((c, i) => ({ id: c.id, number: ko.manual.chapterNumber(i + 1), title: c.title, lead: c.lead, meta: ko.manual.chapterMeta(c.steps.length, chapterSeconds(c)), seen: seen.includes(c.id), current: c.id === current }));
  return { rows, progress: ko.manual.progress(rows.filter((r) => r.seen).length, rows.length) };
}

/** 그 장에 딸린 기능 가운데 바로 가 볼 화면(메뉴 기능 먼저, 3개까지) */
export function chapterLinks(chapter: string, isDept: boolean): { key: string; name: string; desc: string; screen: Destination; time: string }[] {
  return featuresOfChapter(chapter)
    .filter((f) => f.key !== 'guide')
    .slice(0, 3)
    .map((f) => ({ key: f.key, name: f.name, desc: f.desc, screen: isDept && f.deptScreen ? f.deptScreen : f.screen, time: f.time }));
}
