// 자동 배치가 먼저 넣을 목표 과목(AE-2). 목표 직무(대응표 jobs.json)의 키워드가 과목 이름에 들어 있는 지금 조합 과목 가운데 아직 듣지 않은 것.
// 모든 화면(홈·로드맵·첫 화면)이 같은 기준 계획을 쓰도록 체험 상태(features/demo)에서도 부르므로, 무거운 자료(수업 스타일 450KB·자격증·비교과)는 읽지 않는다.
// 책자 진로(book:이름, ./bookGoal)도 같은 방식으로 찾는다.
import jobsJson from '../../data/career/jobs.json';
import { BundleError, selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { passedCodes } from '../engine';
import { withCombination, type Roadmap } from '../roadmap';
import { bookGoalName, bookKeywords, wordHits } from './bookGoal';
import { topicWeight } from './topics';

interface JobKeywords {
  id: string;
  keywords: string[];
}
const JOBS: readonly JobKeywords[] = (jobsJson as { jobs: JobKeywords[] }).jobs;
/** 학생이 목표를 비웠을 때 값(lib/career/goal.ts NO_GOAL과 같다) */
const NONE = 'none';

/**
 * 목표 과목 코드(먼저 넣을 순서: 이름에 맞은 키워드의 무게가 큰 과목(좁은 낱말 3 · 넓은 낱말 1), 같으면 과목표 순서). 목표가 없거나 대응표에 없거나 조합 오류면 빈 목록.
 * jobId를 주지 않으면 로드맵의 목표(goalJobId)
 */
export function goalCourseCodes(student: Student, roadmap: Pick<Roadmap, 'slots' | 'additions' | 'program' | 'goalJobId'>, cur: Curriculum, jobId: string | undefined = roadmap.goalJobId): string[] {
  if (!jobId || jobId === NONE) return [];
  const book = bookGoalName(jobId);
  const keywords = book !== null ? bookKeywords(book) : JOBS.find((j) => j.id === jobId)?.keywords;
  if (!keywords || keywords.length === 0) return [];
  const s = withCombination(student, roadmap);
  let bundle;
  try {
    bundle = selectBundle(cur, s);
  } catch (e) {
    if (e instanceof BundleError) return [];
    throw e;
  }
  const passed = passedCodes(cur, s);
  const seen = new Set<string>();
  const hits: { code: string; n: number }[] = [];
  for (const v of [...bundle.slots.map((x) => x.version), ...bundle.additions.map((a) => a.version)]) {
    for (const c of v.courses) {
      if (seen.has(c.code) || passed.has(c.code)) continue;
      const name = cur.catalog.get(c.code)?.name;
      if (!name) continue;
      const n = wordHits(jobId, name, keywords).reduce((sum, k) => sum + topicWeight(k), 0);
      if (n === 0) continue;
      seen.add(c.code);
      hits.push({ code: c.code, n });
    }
  }
  return hits.sort((a, b) => b.n - a.n).map((h) => h.code);
}
