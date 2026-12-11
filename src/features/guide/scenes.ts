// 가이드 장(G-1): src/data/guide/scenes/*.json을 읽어 검사한다. 장 순서는 여기 한 곳.
import start from '../../data/guide/scenes/start.json';
import transcript from '../../data/guide/scenes/transcript.json';
import quick from '../../data/guide/scenes/quick.json';
import roadmap from '../../data/guide/scenes/roadmap.json';
import timetable from '../../data/guide/scenes/timetable.json';
import change from '../../data/guide/scenes/change.json';
import status from '../../data/guide/scenes/status.json';
import activities from '../../data/guide/scenes/activities.json';
import consult from '../../data/guide/scenes/consult.json';
import { ChapterSchema, type GuideChapter } from './schema';

const RAW: readonly unknown[] = [start, transcript, quick, roadmap, timetable, change, status, activities, consult];

export function loadChapters(data: readonly unknown[] = RAW): GuideChapter[] {
  return data.map((d) => ChapterSchema.parse(d));
}

export const CHAPTERS = loadChapters();
export const chapterOf = (id: string | null | undefined): GuideChapter => CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];

/** 장면이 가리키는 data-guide 이름 전부(장·단계별). e2e가 실제 화면에 있는지 확인한다 */
export function targetsOf(chapter: GuideChapter): { step: string; target: string }[] {
  return chapter.steps.flatMap((s) => [...s.actions.map((a) => a.target), ...(s.coach ? [s.coach.target] : [])].map((target) => ({ step: s.id, target })));
}
