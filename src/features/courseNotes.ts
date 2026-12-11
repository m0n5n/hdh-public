// 과목 하나에 붙는 안내 문장: 최근 시간표 개설 여부, 선수과목(학교 과목표·수업계획서 권장), 수업계획서 선수과목 원문.
// 이수 현황판의 과목 칩, 로드맵 과목 고르기, 로드맵 점검 문장이 같이 쓴다. 계산은 lib(catalog의 recentOffering, 단위의 prerequisites)가 한다.
import { ko } from '../content/ko';
import type { Curriculum } from '../lib/curriculum/load';
import type { RecentOffering, UnitVersion } from '../lib/curriculum/schema';
import { courseName } from './names';

/** 최근 시간표에 열리지 않은 과목의 안내. 열렸으면 null */
export function offeringNote(offering: RecentOffering | null | undefined): string | null {
  if (!offering) return null;
  switch (offering.status) {
    case 'not-latest-year':
      return ko.offering.notLatestYear(offering.years.to, offering.lastTerm ?? null);
    case 'not-in-timetable':
      return ko.offering.notInTimetable(offering.years.to - offering.years.from + 1);
    case 'seasonal-only':
      return ko.offering.seasonalOnly(offering.lastTerm ?? null);
  }
}

export interface CourseNotes {
  /** 최근 시간표 개설 안내 */
  offering: string | null;
  /** 학교 과목표의 선수과목 */
  official: string | null;
  /** 수업계획서에 적힌 선수과목(권장) */
  recommended: string | null;
  /** 수업계획서 선수과목 칸 원문(과목코드로 다 바꾸지 못한 것) */
  syllabusText: string | null;
}

/** 과목 자세히 보기에 보일 안내. versions는 학생 조합의 단위 판(선수과목을 찾는다) */
export function courseNotes(cur: Curriculum, versions: UnitVersion[], code: string): CourseNotes {
  const course = cur.catalog.get(code);
  const rules = versions.flatMap((v) => v.prerequisites.filter((p) => p.course === code));
  const names = (source: boolean) => [...new Set(rules.filter((p) => !!p.source === source).flatMap((p) => p.requires))].map((c) => courseName(cur, c));
  const official = names(false);
  const recommended = names(true);
  const raw = course?.syllabusPrerequisite;
  return {
    offering: offeringNote(course?.recentOffering),
    official: official.length > 0 ? ko.prerequisite.official(official) : null,
    recommended: recommended.length > 0 ? ko.prerequisite.recommended(recommended) : null,
    syllabusText: raw ? ko.prerequisite.syllabusText(raw.text, raw.term) : null,
  };
}
