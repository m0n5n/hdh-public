// 한성 Wrapped(학기 결산): 진행률 변화, 그 학기 교과 역량 가중 평균, 공유 이미지 데이터의 개인정보, 학기 기록이 없는 학생.
// 김상상(가상 학생) 2026-1학기(5번째 학기)는 성적 기록 5과목 15학점(R01F003, GEN0651, GEN0702, GEN0793, GEN0871, 모두 3학점)이다.
// 학기 전 70학점(85 − 15), 학기 후 85학점(시나리오 _note의 85학점), 졸업 130학점 → 53%(70/130 = 53.8) → 65%(85/130 = 65.3), 소수 버림.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { loadCalendar } from '../src/lib/calendar';
import type { CourseStyle, CourseStyles } from '../src/lib/curriculum/style';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { draftPlan, recordedTermNumbers, studentThrough, termWrapped, type Roadmap } from '../src/lib/roadmap';
import { shareSvg, wrapText } from '../src/features/wrapped/share';
import { buildWrappedViewModel, shareCards, wrappedSeason, type WrappedCardId } from '../src/features/wrapped/viewModel';
import { cur, kim, lee, park, roadmapFor, withStudent } from './fixtures';

const styles = loadCourseStyles();
const cal = loadCalendar();
const roadmapOf = (s: typeof kim): Roadmap => roadmapFor(s, draftPlan(s, cur).terms);
const ALL: WrappedCardId[] = ['term', 'competency', 'style', 'points', 'bingo', 'nav', 'todo'];

describe('학기 결산 숫자(termWrapped)', () => {
  it('김상상 2026-1학기: 5과목 15학점, 졸업까지 53% → 65%', () => {
    const w = termWrapped(kim, null, cur, 5, styles)!;
    expect(w.calendar).toEqual({ year: 2026, semester: 1 });
    expect(w.codes).toEqual(['GEN0651', 'GEN0702', 'GEN0793', 'GEN0871', 'R01F003']);
    expect(w.credits).toBe(15);
    expect(w.before).toEqual({ earned: 70, required: 130, percent: 53 });
    expect(w.after).toEqual({ earned: 85, required: 130, percent: 65 });
  });
  it('성적이 있는 학기 순번과 그 학기까지 자른 학생', () => {
    expect(recordedTermNumbers(kim)).toEqual([1, 2, 3, 4, 5]);
    const s = studentThrough(kim, 2);
    expect(s.completedTerms).toBe(2);
    expect([...new Set(s.records.map((r) => r.term))]).toEqual(['2024-1', '2024-2']);
  });
  it('교과 역량은 그 학기 과목만 학점으로 가중 평균한다', () => {
    const base = styles.byCode.values().next().value as CourseStyle;
    const comp = (v: Partial<Record<string, number>>) => ({ creativity: 0, convergence: 0, 'self-management': 0, interpersonal: 0, 'global-communication': 0, 'global-citizenship': 0, ...v });
    // R01F003(3학점) 창의력 100, GEN0651(3학점) 창의력 40·융합 60, 나머지 세 과목은 자료 없음 → 창의력 70, 융합 30
    const fake: CourseStyles = {
      ...styles,
      byCode: new Map([
        ['R01F003', { ...base, code: 'R01F003', competencies: comp({ creativity: 100 }), tags: ['hands-on'] }],
        ['GEN0651', { ...base, code: 'GEN0651', competencies: comp({ creativity: 40, convergence: 60 }), tags: ['exam-heavy'] }],
      ]),
    };
    const w = termWrapped(kim, null, cur, 5, fake)!;
    expect(w.courseCompetency.byId.creativity).toBe(70);
    expect(w.courseCompetency.byId.convergence).toBe(30);
    expect(w.courseCompetency.coveredCredits).toBe(6);
    expect(w.topCourseCompetency).toBe('creativity');
    // 자료가 있는 2과목 가운데 실습형 1(절반) → 실습 학기
    expect(w.style).toEqual({ counts: { 'exam-heavy': 1, 'hands-on': 1, 'work-heavy': 0, discussion: 0, 'pbl-tbl': 0 }, covered: 2, total: 5, mood: 'hands-on' });
  });
  it('로드맵 그 학기에 마친 비교과가 있을 때만 학기 포인트를 센다', () => {
    expect(termWrapped(kim, null, cur, 5, styles)!.activityPoints).toBeNull();
    const r = roadmapFor(kim, [{ term: 5, items: [{ kind: 'activity', name: '가상 활동', points: 30, status: 'done' }, { kind: 'activity', name: '계획', points: 50, status: 'planned' }] }]);
    expect(termWrapped(kim, r, cur, 5, styles)!.activityPoints).toBe(30);
  });
  it('학기 기록이 없는 학생·학기는 null', () => {
    const fresh = withStudent(lee, { completedTerms: 0, records: [] });
    expect(recordedTermNumbers(fresh)).toEqual([]);
    expect(termWrapped(fresh, null, cur, 1, styles)).toBeNull();
    expect(termWrapped(kim, null, cur, 6, styles)).toBeNull();
  });
});

describe('Wrapped 화면 값', () => {
  const vm = buildWrappedViewModel({ student: kim, roadmap: roadmapOf(kim), cur, today: '2026-11-27', cal, todos: [{ title: '가상 할 일 하나' }, { title: '가상 할 일 둘' }] });
  it('카드 6~8장', () => {
    expect(vm.cards.length).toBeGreaterThanOrEqual(6);
    expect(vm.cards.length).toBeLessThanOrEqual(8);
    expect(vm.cards.map((c) => c.id)).toEqual(ALL);
    expect(vm.termLabel).toBe('2026-1학기');
    expect(vm.cards[0].lines[0]).toBe(ko.wrapped.card.term.progress(53, 65));
  });
  it('남과 비교하는 문구가 없다', () => {
    const text = JSON.stringify(vm.cards);
    expect(text).not.toMatch(/상위|하위|평균보다|남들|다른 학생/);
  });
  it('평점은 켤 때만 화면 값에 있고, 공유 이미지 데이터에는 켜도 없다', () => {
    expect(vm.gpa).toBeNull();
    const on = buildWrappedViewModel({ student: kim, roadmap: roadmapOf(kim), cur, today: '2026-11-27', cal, todos: [], showGpa: true });
    expect(on.gpa).toMatch(/^평점 \d\.\d\d$/);
    const gpaNumber = on.gpa!.replace('평점 ', '');
    for (const s of [park, kim]) {
      const v = buildWrappedViewModel({ student: s, roadmap: roadmapOf(s), cur, today: '2026-11-27', cal, todos: [], showGpa: true });
      const data = JSON.stringify(shareCards(v, ALL));
      const { svg } = shareSvg(shareCards(v, ALL), { heading: ko.wrapped.share.summaryTitle(v.termLabel), footer: ko.wrapped.share.footer });
      for (const out of [data, svg]) {
        expect(out).not.toContain(s.name);
        expect(out).not.toContain(s.id);
        expect(out).not.toContain('평점');
        expect(out).not.toContain(v.gpa!.replace('평점 ', ''));
      }
    }
    expect(JSON.stringify(shareCards(on, ALL))).not.toContain(gpaNumber);
  });
  it('공유 데이터는 고른 카드만', () => {
    expect(shareCards(vm, ['style', 'nav']).map((c) => c.id)).toEqual(['style', 'nav']);
    expect(Object.keys(shareCards(vm, ['term'])[0]).sort()).toEqual(['headline', 'id', 'lines', 'title']);
  });
  it('다음 학기 할 일은 3개까지(상담 할 일 먼저)', () => {
    const todo = vm.cards.find((c) => c.id === 'todo')!;
    expect([todo.headline, ...todo.lines].length).toBeLessThanOrEqual(3);
    expect(todo.headline).toBe('가상 할 일 하나');
  });
  it('학기 기록이 없는 학생: 빈 화면 안내', () => {
    const fresh = withStudent(lee, { completedTerms: 0, records: [] });
    const v = buildWrappedViewModel({ student: fresh, roadmap: roadmapFor(fresh), cur, today: '2026-11-27', cal, todos: [] });
    expect(v.empty).toBe(ko.wrapped.empty);
    expect(v.cards).toEqual([]);
  });
});

describe('학기 결산 시기와 공유 이미지', () => {
  it('종강 날부터 2주 동안만 연다(2026-12-19 종강)', () => {
    expect(wrappedSeason(cal, '2026-12-18').open).toBe(false);
    expect(wrappedSeason(cal, '2026-12-19')).toEqual({ open: true, endDate: '2026-12-19' });
    expect(wrappedSeason(cal, '2027-01-02').open).toBe(true);
    expect(wrappedSeason(cal, '2027-01-03').open).toBe(false);
  });
  it('종강 주에 보면 지금 학기 성적 전이라 지난 학기 결산이라고 알린다', () => {
    const v = buildWrappedViewModel({ student: kim, roadmap: roadmapOf(kim), cur, today: '2026-12-20', cal, todos: [] });
    expect(v.pending).toBe(ko.wrapped.pendingNow('2026-2학기', '2026-1학기'));
  });
  it('SVG: 글자를 이스케이프하고 줄을 나눈다', () => {
    const { svg, width, height } = shareSvg([{ id: 'term', title: '<제목>', headline: 'A & B', lines: [] }], { heading: 'h', footer: 'f' });
    expect(svg).toContain('&lt;제목&gt;');
    expect(svg).toContain('A &amp; B');
    expect(width).toBe(1080);
    expect(height).toBeGreaterThanOrEqual(1080);
    expect(wrapText('가나다 라마바 사아자', 5)).toEqual(['가나다', '라마바', '사아자']);
  });
});
