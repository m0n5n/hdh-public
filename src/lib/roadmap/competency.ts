// 교과 역량 지도: 이수했거나 로드맵에 계획한 과목의 수업계획서 역량 비율을 학점으로 가중 평균한다(lib/curriculum/style.ts의 competencyProfile).
// 비교과 역량(포인트)과 재는 방법이 달라 합치지 않는다. I-3(학기 결산)에서도 다시 쓴다.
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { competencyProfile, type CompetencyProfile, type CourseStyles } from '../curriculum/style';
import { passedCodes } from '../engine/evaluate';
import type { Roadmap } from './schema';

export interface CourseCompetencyOptions {
  /** 계획한 과목도 넣을지(기본 true). false면 이수한 과목만 */
  includePlanned?: boolean;
  /** 이 학기 순번까지의 계획만 넣는다(학기 결산에서 그 학기까지 보기) */
  upToTerm?: number;
  /** 수업 스타일 자료(lib/curriculum/style-data.ts). 커서 화면이 필요할 때 읽어 넘긴다 */
  styles: CourseStyles;
}

/** 이수한 과목(통과한 기록) + 로드맵에 계획한 과목(접은 것 제외)의 교과 역량 */
export function courseCompetency(student: Student, roadmap: Pick<Roadmap, 'terms'> | null, cur: Curriculum, opts: CourseCompetencyOptions): CompetencyProfile {
  const passed = passedCodes(cur, student);
  const planned = opts.includePlanned === false || !roadmap
    ? []
    : roadmap.terms
        .filter((t) => opts.upToTerm === undefined || t.term <= opts.upToTerm)
        .flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : [])));
  const codes = [...new Set([...passed, ...planned])].filter((c) => cur.catalog.has(c)).sort();
  return competencyProfile(
    codes.map((code) => ({ code, credits: cur.catalog.get(code)!.credits })),
    opts.styles,
  );
}
