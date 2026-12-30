// 로드맵의 한 학기에 넣을 수 있는 과목 목록. 그 학기에 열리지 않는 과목과 이미 들은 과목은 빼고 보여 준다.
import { selectBundle, type Curriculum } from '../curriculum/load';
import { preferWithin, requireStyles, styleFit, type CourseStyles, type StudyStyle } from '../curriculum/style';
import type { Area, Category, RecentOffering, Student } from '../curriculum/schema';
import { evaluate, hasPassed, passedCodes } from '../engine/evaluate';
import { withCombination } from './check';
import type { Roadmap } from './schema';
import { isOffered, recentOfferingOf, semesterOf, unmetPrerequisites } from './terms';

export interface CourseOption {
  code: string;
  name: string;
  credits: number;
  area: Area;
  /** 전공 과목이면 이수구분 */
  category?: Category;
  /** 앞 학기에 먼저 들어야 하는 과목(학교 과목표). 비어 있으면 바로 넣을 수 있다 */
  blockedBy: string[];
  /** 수업계획서에 적힌 선수과목(권장) 가운데 앞 학기에 없는 것. 막지 않고 안내만 한다 */
  recommendedBefore: string[];
  /** 최근 학교 시간표에 열리지 않았으면 그 정보 */
  recentOffering: RecentOffering | null;
  /** 교양이면 선택필수교양 영역(지금 영역). 영역이 없는 교양은 비운다 */
  liberalArea?: string;
  /** 아직 채우지 못한 선택필수교양 영역의 과목인지(목록 위로 올린다) */
  fillsOpenArea?: boolean;
}
export interface CourseOptionGroup {
  area: Area;
  /** 전공이면 전공 이름, 아니면 '교양' / '일반선택' */
  title: string;
  options: CourseOption[];
}

export interface CourseOptionsOptions {
  /** 내 공부 스타일. 고르면 같은 요건을 채우는 선택지(전공선택, 같은 영역의 선택필수교양) 안에서 맞는 과목을 위로 올린다. 필수 과목 순서와 요건 계산은 그대로 */
  studyStyle?: StudyStyle | null;
  /** 수업 스타일 자료. studyStyle을 고르면 꼭 넘긴다 */
  styles?: CourseStyles;
  /** 계절학기: 어느 학기에 열리는 과목이든 보인다(계절학기에 여는 과목은 학사공지가 정한다) */
  season?: boolean;
  /** 이 학생이 신청할 수 있는 과목인지(주간 · 야간). 화면이 시간표 자료로 정해 넘긴다 */
  open?: (code: string, semester: 1 | 2) => boolean;
}

export function courseOptions(student: Student, roadmap: Roadmap, term: number, cur: Curriculum, opts: CourseOptionsOptions = {}): CourseOptionGroup[] {
  const s = withCombination(student, roadmap);
  const bundle = selectBundle(cur, s);
  const semester = semesterOf(s, term);
  const passed = passedCodes(cur, s);
  const versions = [...bundle.slots.map((x) => x.version), ...bundle.additions.map((x) => x.version)];
  const inPlan = new Set(roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []))));
  const earlier = new Set(roadmap.terms.filter((t) => t.term < term).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []))));
  const listed = new Set<string>();

  const option = (code: string, area: Area, category?: Category): CourseOption[] => {
    const course = cur.catalog.get(code);
    if (!course || listed.has(code) || inPlan.has(code) || hasPassed(cur, passed, code) || (!opts.season && (!isOffered(cur, code, semester) || (opts.open && !opts.open(code, semester))))) return [];
    listed.add(code);
    return [{ code, name: course.name, credits: course.credits, area, category, blockedBy: unmetPrerequisites(cur, versions, code, passed, earlier), recommendedBefore: unmetPrerequisites(cur, versions, code, passed, earlier, 'recommended'), recentOffering: recentOfferingOf(cur, code) }];
  };

  const majors: CourseOptionGroup[] = [
    ...bundle.slots.map((slot) => ({ area: slot.role as Area, title: slot.unit.name, version: slot.version })),
    ...bundle.additions.filter((a) => a.type === 'minor').map((a) => ({ area: 'minor' as Area, title: a.unit.name, version: a.version })),
  ].map(({ area, title, version }) => ({
    area,
    title,
    // 최근 시간표에 열리지 않은 과목은 목록 아래로 내린다(순서는 그대로)
    options: version.courses.flatMap((c) => option(c.code, area, c.category)).sort((a, b) => Number(!!a.recentOffering) - Number(!!b.recentOffering)),
  }));

  const others = [...cur.catalog.values()];
  // 교양: 아직 채우지 못한 선택필수교양 영역의 과목을 맨 위에, 그다음 영역이 있는 과목, 영역이 없는 과목 순으로 둔다.
  const dist = evaluate(cur, bundle, s).liberalDetail?.distribution;
  const openAreas = new Set(dist?.areas.filter((a) => !a.done).map((a) => a.name) ?? []);
  const areaNames = new Set(dist?.areas.map((a) => a.name) ?? []);
  const rank = (o: CourseOption) => (o.fillsOpenArea ? 0 : o.liberalArea ? 1 : 2);
  const liberal = others
    .filter((c) => c.liberalArts)
    .flatMap((c) => option(c.code, 'liberal').map((o) => (c.liberalArea && areaNames.has(c.liberalArea) ? { ...o, liberalArea: c.liberalArea, fillsOpenArea: openAreas.has(c.liberalArea) } : o)))
    .sort((a, b) => rank(a) - rank(b));
  const free = others.filter((c) => !c.liberalArts).flatMap((c) => option(c.code, 'free'));
  const groups = [...majors, { area: 'liberal' as Area, title: '교양', options: liberal }, { area: 'free' as Area, title: '일반선택', options: free }].filter((g) => g.options.length > 0);
  if (!opts.studyStyle || opts.studyStyle === 'any') return groups;
  const styles = requireStyles(opts.styles);
  const fit = (o: CourseOption) => styleFit(styles.byCode.get(o.code), opts.studyStyle);
  const bucket = (o: CourseOption) => (o.category === '전공선택' ? 'elective' : o.area === 'liberal' && o.liberalArea ? `area:${o.liberalArea}` : null);
  return groups.map((g) => ({ ...g, options: preferWithin(g.options, bucket, fit) }));
}
