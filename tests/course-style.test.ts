// 수업 스타일(공개 수업계획서 요약): 변환 도구, 데이터 검사, 시험 비중·필터·공부 스타일 정렬·학기 균형·교과 역량 계산.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import styleJson from '../src/data/curriculum/course-style.json';
import { loadCurriculum } from '../src/lib/curriculum/load';
import { byExamShare, competencyProfile, examBalance, examLevel, gradingSum, matchesFilters, parseCourseStyles, preferWithin, styleFit, type CourseStyle } from '../src/lib/curriculum/style';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { buildStyles, compact, readStyleCsv, styleText, DEFAULT_CSV } from '../scripts/course-style.mjs';

const HEAD =
  '과목코드,과목명,이수구분,학점,조사한분반수,학기,출석_최소,출석_최대,출석_평균,중간_최소,중간_최대,중간_평균,기말_최소,기말_최대,기말_평균,과제_최소,과제_최대,과제_평균,발표_최소,발표_최대,발표_평균,태도_최소,태도_최대,태도_평균,시험비중_평균,과제발표비중_평균,수업방식,교수법,운영방식,AI활용_분반,영어강의_분반,캡스톤_분반,산업체연계_분반,팀티칭_분반,역량_창의력,역량_융합능력,역량_자기관리능력,역량_대인관계능력,역량_글로벌소통능력,역량_글로벌시민의식,수강대상,스타일태그,분반마다다름';
// 가상 과목(실제 과목표에 없는 코드)
const ROW_A = 'ZZA0001,가상 과목 A,전공선택,3,2,20261·20262,10,10,10,20,30,25,30,40,35,20,20,20,10,10,10,0,0,0,60,30,강의·실습,강의식·PBL(문제해결형),오프라인,1,0,0,0,0,40,60,0,0,0,0,3학년,PBL·TBL|실습형|AI 활용,Y';
const ROW_B = 'ZZB0002,가상 과목 B,전공선택,3,1,20262,10,10,10,20,20,20,30,30,30,40,40,40,,,,,,,50,40,강의,강의식,오프라인,0,0,0,0,0,,,,,,,2학년,과제 중심,';
const csv = (...lines: string[]) => [HEAD, ...lines].join('\r\n');

describe('수업 스타일 변환 도구(scripts/course-style.mts)', () => {
  it('CSV 값을 그대로 옮기고, 빈 칸은 지어내지 않고 null로 둔다', () => {
    const [a, b] = readStyleCsv(csv(ROW_A, ROW_B));
    expect(a.grading.final).toEqual([30, 40, 35]);
    expect(a.terms).toEqual(['2026-1', '2026-2']);
    expect(a.methods).toEqual(['lecture', 'practice']);
    expect(a.pedagogy).toEqual(['lecture', 'pbl-problem']);
    expect(a.tags).toEqual(['pbl-tbl', 'hands-on', 'ai']);
    expect(a.varies).toBe(true);
    expect(a.sectionsWith.ai).toBe(1);
    expect(b.grading.presentation).toBeNull();
    expect(b.competencies).toBeNull();
    expect(b.tags).toEqual(['work-heavy']);
  });

  it('README에 없는 태그·수업 방식은 멈춘다', () => {
    expect(() => readStyleCsv(csv(ROW_A.replace('AI 활용', '팀 과제 있음')))).toThrow(/팀 과제 있음/);
  });

  it('교과목 사전에 있는 과목만 넣고, 평가 비율 합이 100이 아니면 값은 그대로 두고 경고 목록에 적는다', () => {
    const rows = readStyleCsv(csv(ROW_A, ROW_B));
    const b = buildStyles(rows, new Set(['ZZA0001', 'ZZB0002']));
    expect(b.courses.map((c) => c.code)).toEqual(['ZZA0001', 'ZZB0002']);
    expect(b.warnings).toEqual([]);
    const odd = buildStyles(readStyleCsv(csv(ROW_A.replace('10,10,10,20,30,25', '10,10,11,20,30,25'))), new Set(['ZZA0001']));
    expect(odd.warnings).toEqual([{ code: 'ZZA0001', sum: 101 }]);
    expect(odd.courses[0].grading.attendance).toEqual([10, 10, 11]);
    expect(buildStyles(rows, new Set(['ZZA0001'])).skipped).toBe(1);
  });

  it('과목코드가 두 번 나오면 멈춘다', () => {
    expect(() => buildStyles(readStyleCsv(csv(ROW_A, ROW_A)), new Set(['ZZA0001']))).toThrow(/두 번/);
  });

  it('만든 글을 다시 읽으면 같은 값이 나온다', () => {
    const b = buildStyles(readStyleCsv(csv(ROW_A, ROW_B)), new Set(['ZZA0001', 'ZZB0002']));
    const parsed = parseCourseStyles(JSON.parse(styleText(b, 'x.csv', '2026-11-27')));
    expect(parsed.byCode.get('ZZA0001')!.grading.midterm).toEqual({ min: 20, max: 30, avg: 25 });
    expect(parsed.byCode.get('ZZB0002')!.competencies).toBeNull();
    expect(parsed.year).toBe(2026);
    expect(compact(b.courses[0]).competencies).toEqual([40, 60, 0, 0, 0, 0]);
  });

  it('저장소의 course-style.json은 원자료 CSV를 도구로 돌린 결과와 같다(손으로 고치지 않았다)', () => {
    const root = join(__dirname, '..');
    const catalog = JSON.parse(readFileSync(join(root, 'src/data/curriculum/catalog.json'), 'utf8')) as { courses: { code: string }[] };
    const built = buildStyles(readStyleCsv(readFileSync(join(root, DEFAULT_CSV), 'utf8')), new Set(catalog.courses.map((c) => c.code)));
    expect(readFileSync(join(root, 'src/data/curriculum/course-style.json'), 'utf8')).toBe(styleText(built, DEFAULT_CSV, '2026-11-27'));
  });
});

describe('수업 스타일 데이터(course-style.json)', () => {
  const styles = loadCourseStyles();
  const cur = loadCurriculum();
  it('형식이 맞고 과목코드가 겹치지 않으며 모두 교과목 사전에 있다', () => {
    const codes = (styleJson as { courses: { code: string }[] }).courses.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((c) => cur.catalog.has(c))).toBe(true);
    expect(styles.byCode.size).toBeGreaterThan(800);
    expect(styles.source).toBe('https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp');
  });
  it('평가 비율 합이 100이 아닌 과목은 경고 목록에 모두 있고, 값은 원자료 그대로다', () => {
    const odd = [...styles.byCode.values()].filter((s) => gradingSum(s) !== 100).map((s) => s.code).sort();
    expect(styles.warnings.map((w) => w.code).sort()).toEqual(odd);
    expect(odd.length).toBeGreaterThan(0);
  });
  it('시험 중심 태그는 시험 비중 70% 이상과 같다(README 기준 그대로)', () => {
    for (const s of styles.byCode.values()) expect(s.tags.includes('exam-heavy')).toBe(s.examShare >= 70);
  });
});

const fake = (over: Partial<CourseStyle>): CourseStyle => ({
  code: 'ZZ0001',
  sections: 1,
  terms: ['2026-1'],
  grading: { attendance: null, midterm: null, final: null, assignment: null, presentation: null, attitude: null },
  examShare: 60,
  workShare: 20,
  methods: [],
  pedagogy: [],
  delivery: ['offline'],
  sectionsWith: { ai: 0, english: 0, capstone: 0, industry: 0, teamTeaching: 0 },
  competencies: null,
  tags: [],
  varies: false,
  ...over,
});

describe('시험 비중·필터·정렬', () => {
  it('시험 비중: 50% 이하 낮음, 70% 이상 높음, 그 사이 보통', () => {
    expect(examLevel({ examShare: 50 })).toBe('low');
    expect(examLevel({ examShare: 51 })).toBe('mid');
    expect(examLevel({ examShare: 69 })).toBe('mid');
    expect(examLevel({ examShare: 70 })).toBe('high');
  });
  it('필터: 시험 비중 칸끼리는 하나만 맞으면 되고, 나머지는 모두 맞아야 한다. 자료가 없으면 뺀다', () => {
    const s = fake({ examShare: 40, tags: ['hands-on', 'ai'] });
    expect(matchesFilters(s, [])).toBe(true);
    expect(matchesFilters(s, ['exam-low', 'exam-high'])).toBe(true);
    expect(matchesFilters(s, ['exam-mid'])).toBe(false);
    expect(matchesFilters(s, ['hands-on', 'ai'])).toBe(true);
    expect(matchesFilters(s, ['hands-on', 'english'])).toBe(false);
    expect(matchesFilters(null, ['ai'])).toBe(false);
    expect(matchesFilters(null, [])).toBe(true);
  });
  it('시험 비중 낮은 순: 자료가 없는 과목은 뒤로, 같으면 원래 순서', () => {
    const m = new Map([
      ['a', fake({ examShare: 60 })],
      ['b', fake({ examShare: 30 })],
      ['c', null],
      ['d', fake({ examShare: 30 })],
    ]);
    expect(byExamShare(['a', 'b', 'c', 'd'], (x) => m.get(x))).toEqual(['b', 'd', 'a', 'c']);
  });
  it('공부 스타일 점수: 시험·과제·실습. 상관없어요와 자료 없음은 0', () => {
    const s = fake({ examShare: 80, workShare: 10, tags: ['hands-on'] });
    expect(styleFit(s, 'exam')).toBe(0.8);
    expect(styleFit(s, 'work')).toBe(0.1);
    expect(styleFit(s, 'hands-on')).toBe(1);
    expect(styleFit(s, 'any')).toBe(0);
    expect(styleFit(null, 'exam')).toBe(0);
  });
  it('같은 요건을 채우는 묶음 안에서만 자리를 바꾸고, 필수 과목(묶음 없음)은 그대로 둔다', () => {
    const items = [
      { id: 'req1', b: null, f: 0 },
      { id: 'e1', b: 'el', f: 0.1 },
      { id: 'h1', b: '인문학', f: 0.2 },
      { id: 'e2', b: 'el', f: 0.9 },
      { id: 'req2', b: null, f: 1 },
      { id: 'h2', b: '인문학', f: 0.8 },
    ];
    expect(preferWithin(items, (x) => x.b, (x) => x.f).map((x) => x.id)).toEqual(['req1', 'e2', 'h2', 'e1', 'req2', 'h1']);
  });
});

describe('학기 균형·교과 역량', () => {
  const styles = {
    source: '',
    collected: '',
    terms: [],
    year: 2026,
    warnings: [],
    byCode: new Map<string, CourseStyle>([
      ['A', fake({ code: 'A', examShare: 80, tags: ['exam-heavy'], competencies: { creativity: 100, convergence: 0, 'self-management': 0, interpersonal: 0, 'global-communication': 0, 'global-citizenship': 0 } })],
      ['B', fake({ code: 'B', examShare: 70, tags: ['exam-heavy'], competencies: { creativity: 0, convergence: 100, 'self-management': 0, interpersonal: 0, 'global-communication': 0, 'global-citizenship': 0 } })],
      ['C', fake({ code: 'C', examShare: 90, tags: ['exam-heavy'] })],
      ['D', fake({ code: 'D', examShare: 75, tags: ['exam-heavy'] })],
      ['E', fake({ code: 'E', examShare: 20 })],
    ]),
  };
  it('시험 중심 과목이 4개 이상이면 몰린 학기. 평균은 자료가 있는 과목만', () => {
    expect(examBalance(['A', 'B', 'C'], styles)).toMatchObject({ examHeavy: 3, crowded: false, average: 80 });
    expect(examBalance(['A', 'B', 'C', 'D', 'X'], styles)).toMatchObject({ examHeavy: 4, crowded: true, covered: 4, total: 5, average: 79 });
    expect(examBalance(['X'], styles).average).toBeNull();
  });
  it('역량은 학점으로 가중 평균하고, 역량 자료가 없는 과목은 빼고, 같은 과목은 한 번만 센다', () => {
    const p = competencyProfile(
      [
        { code: 'A', credits: 3 },
        { code: 'B', credits: 1 },
        { code: 'C', credits: 3 },
        { code: 'A', credits: 3 },
      ],
      styles,
    );
    expect(p.byId.creativity).toBe(75);
    expect(p.byId.convergence).toBe(25);
    expect(p.coveredCredits).toBe(4);
    expect(p.totalCredits).toBe(7);
    expect(p.coveredCourses).toBe(2);
  });
});
