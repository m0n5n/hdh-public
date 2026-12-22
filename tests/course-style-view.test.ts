// 수업 스타일 화면 값과 로드맵 연결: 과목 자세히 보기, 필터, 학기 균형, 공부 스타일 정렬(요건은 그대로), 교과 역량 지도.
import { describe, expect, it } from 'vitest';
import { styleFit } from '../src/lib/curriculum/style';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { checkRoadmap, courseCompetency, courseOptions, draftPlan } from '../src/lib/roadmap';
import { competencyMapView, courseStyleView, filterByStyle, styleChips, termExamView } from '../src/features/courseStyle/viewModel';
import { buildRoadmapViewModel } from '../src/features/roadmap/viewModel';
import { choi, cur, han, kim, park, roadmapFor } from './fixtures';

const styles = loadCourseStyles();
const anyCode = (pred: (c: ReturnType<typeof styles.byCode.get> & object) => boolean) => [...styles.byCode.values()].find(pred)!.code;

describe('과목 자세히 보기의 수업 스타일', () => {
  it('분반마다 다른 평가 비율은 "중간 25~30%"처럼 범위로, 같으면 하나로 보여 주고 주의 문구와 시간표 조회 링크를 붙인다', () => {
    const code = anyCode((c) => !!c.grading.midterm && c.grading.midterm.min !== c.grading.midterm.max);
    const g = styles.byCode.get(code)!.grading.midterm!;
    const v = courseStyleView(code, styles);
    expect(v.missing).toBe(false);
    expect(v.parts.find((p) => p.id === 'midterm')!.text).toBe(`중간 ${g.min}~${g.max}%`);
    expect(v.caution).toBe('수업계획서(2026) 기준 · 분반마다 달라요');
    expect(v.link.url).toBe('https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp');
    const same = anyCode((c) => !!c.grading.final && c.grading.final.min === c.grading.final.max && c.grading.final.max > 0);
    const f = styles.byCode.get(same)!.grading.final!;
    expect(courseStyleView(same, styles).parts.find((p) => p.id === 'final')!.text).toBe(`기말 ${f.max}%`);
  });
  it('자료가 없는 과목은 "수업계획서 자료 없음"(값을 지어내지 않는다)', () => {
    const missing = [...cur.catalog.keys()].find((c) => !styles.byCode.has(c))!;
    const v = courseStyleView(missing, styles);
    expect(v.missing).toBe(true);
    expect(v.missingText).toBe('수업계획서 자료 없음');
    expect(v.parts).toEqual([]);
    expect(styleChips(missing, styles)).toEqual([{ text: '수업계획서 자료 없음', tone: 'gray' }]);
  });
  it('AI 활용·영어 강의 분반 수와 역량 비율(0은 빼고)을 보여 준다', () => {
    const code = anyCode((c) => c.sectionsWith.ai > 0 && !!c.competencies);
    const st = styles.byCode.get(code)!;
    const v = courseStyleView(code, styles);
    expect(v.flags).toContain(`AI 활용 ${st.sectionsWith.ai}/${st.sections}분반`);
    expect(v.competencies.every((c) => c.value > 0)).toBe(true);
    expect(v.competencies.length).toBe(Object.values(st.competencies!).filter((x) => x > 0).length);
  });
});

describe('과목 고르기 필터·정렬', () => {
  it('필터에 맞는 과목만 남기고 "시험 비중 낮은 순"으로 정렬한다', () => {
    const items = [...styles.byCode.keys()].slice(0, 60).map((code) => ({ code }));
    const r = filterByStyle(items, styles, ['exam-low'], 'exam-low');
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.items.every((o) => styles.byCode.get(o.code)!.examShare <= 50)).toBe(true);
    const shares = r.items.map((o) => styles.byCode.get(o.code)!.examShare);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(r.count).toBe(`60과목 가운데 ${r.items.length}과목`);
    expect(filterByStyle(items, styles, [], 'default').items).toEqual(items);
  });
});

describe('학기 균형', () => {
  const heavy = [...styles.byCode.values()].filter((c) => c.tags.includes('exam-heavy')).map((c) => c.code);
  it('시험 중심 과목이 4개 이상이면 "시험이 몰린 학기예요"(막지 않고 안내만)', () => {
    expect(termExamView(heavy.slice(0, 3), styles)!.crowded).toBeNull();
    const v = termExamView(heavy.slice(0, 4), styles)!;
    expect(v.crowded).toBe('시험이 몰린 학기예요');
    expect(v.text).toMatch(/^시험 비중 평균 \d+%$/);
    expect(termExamView(['NOPE001'], styles)).toBeNull();
  });
  it('로드맵 학기 칸에 그 학기 과목의 시험 비중을 보이고, 점검(요건)은 그대로다', () => {
    const terms = [{ term: 6, items: heavy.slice(0, 4).map((code) => ({ kind: 'course' as const, code, area: 'free' as const, status: 'planned' as const })) }];
    const r = roadmapFor(kim, terms);
    const check = checkRoadmap(kim, r, cur);
    const vm = buildRoadmapViewModel(check, r, cur, styles);
    expect(vm.terms.find((t) => t.term === 6)!.exam!.crowded).toBe('시험이 몰린 학기예요');
    expect(check.problems.some((p) => (p as { kind: string }).kind === 'exam-crowded')).toBe(false);
  });
});

describe('내 공부 스타일(같은 요건 안에서만 위로)', () => {
  it('목록에 든 과목은 그대로이고, 필수 과목 자리는 바뀌지 않으며, 전공선택은 맞는 순서다', () => {
    for (const s of [kim, park, han, choi]) {
      const base = courseOptions(s, roadmapFor(s), s.completedTerms + 1, cur);
      const mine = courseOptions(s, roadmapFor(s), s.completedTerms + 1, cur, { studyStyle: 'exam', styles });
      expect(mine.map((g) => g.options.map((o) => o.code).sort())).toEqual(base.map((g) => g.options.map((o) => o.code).sort()));
      base.forEach((g, gi) =>
        g.options.forEach((o, i) => {
          if (o.category && o.category !== '전공선택') expect(mine[gi].options[i].code).toBe(o.code);
        }),
      );
      for (const g of mine) {
        const fits = g.options.filter((o) => o.category === '전공선택').map((o) => styleFit(styles.byCode.get(o.code), 'exam'));
        expect(fits).toEqual([...fits].sort((a, b) => b - a));
      }
    }
  });
  it('상관없어요는 기본 순서 그대로', () => {
    const base = courseOptions(kim, roadmapFor(kim), 6, cur);
    expect(courseOptions(kim, roadmapFor(kim), 6, cur, { studyStyle: 'any' })).toEqual(base);
  });
  it('초안 자동 채우기: 공부 스타일은 정렬 점수로만 쓰여, 넣지 못한 과목 수·학기 수·요건 충족은 같다', () => {
    for (const s of [kim, park, han, choi]) {
      const a = draftPlan(s, cur);
      const b = draftPlan(s, cur, { studyStyle: 'work', styles });
      expect(b.unplaced.length).toBe(a.unplaced.length);
      expect(b.graduationTerm).toBe(a.graduationTerm);
      const credits = (d: typeof a) => d.terms.flatMap((t) => t.items).reduce((x, i) => x + (i.kind === 'course' ? cur.catalog.get(i.code)!.credits : i.kind === 'credits' ? i.credits : 0), 0);
      expect(credits(b)).toBe(credits(a));
      const done = (d: typeof a) => checkRoadmap(s, roadmapFor(s, d.terms), cur).complete;
      expect(done(b)).toBe(done(a));
      expect(draftPlan(s, cur, { studyStyle: 'any' })).toEqual(a);
    }
  });
});

describe('교과 역량 지도', () => {
  it('이수한 과목과 계획한 과목을 학점으로 가중 평균하고, 접은 과목은 빼며, 비율 합은 100 근처다', () => {
    const passedOnly = courseCompetency(kim, null, cur, { styles });
    expect(passedOnly.coveredCourses).toBeGreaterThan(0);
    const sum = Object.values(passedOnly.byId).reduce((a, x) => a + x, 0);
    expect(Math.abs(sum - 100)).toBeLessThan(2);
    const extra = [...styles.byCode.values()].find((c) => c.competencies && c.competencies['global-citizenship'] === 100 && cur.catalog.has(c.code))?.code;
    if (extra) {
      const planned = roadmapFor(kim, [{ term: 6, items: [{ kind: 'course', code: extra, area: 'free', status: 'planned' }] }]);
      const dropped = roadmapFor(kim, [{ term: 6, items: [{ kind: 'course', code: extra, area: 'free', status: 'dropped' }] }]);
      expect(courseCompetency(kim, planned, cur, { styles }).byId['global-citizenship']).toBeGreaterThan(passedOnly.byId['global-citizenship']);
      expect(courseCompetency(kim, dropped, cur, { styles })).toEqual(passedOnly);
    }
    const vm = competencyMapView(passedOnly, styles);
    expect(vm.rows.map((r) => r.name)).toEqual(['창의력', '융합능력', '자기관리능력', '대인관계능력', '글로벌 소통능력', '글로벌 시민의식']);
    expect(vm.caution).toBe('수업계획서 기준(2026), 분반마다 다를 수 있어요');
  });
});
