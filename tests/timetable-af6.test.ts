// AF-6(2026-12-04): 시간표 짜 보기의 계산. 학교 강의시간 표(월 · 수 · 목 75분, 화 · 금 50분, 2026-1 수강신청 안내 p.10)와
// 2026-1 · 2026-2 학교 시간표(요일 · 교시)로 겹침 · 좌표 → 칸 · 분반 고르기 · 요약 · 판 비교 · 로드맵 반영과 되돌리기를 본다.
// 분반 시간은 학교 자료에 없어 아래 가상 분반(V로 시작하는 가상 과목)으로만 시험한다.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { fillView, previewView, summaryView, type TimetableCard } from '../src/features/timetable/viewModel';
import { demoStudents } from '../src/lib/school';
import {
  EVENING_FROM,
  FIRST_START,
  alternativeSections,
  comparePlans,
  conflictsOf,
  conflictsWith,
  fillPlan,
  freeSlotNear,
  lanes,
  moveMeeting,
  nearestSection,
  overlaps,
  periodAt,
  place,
  pointToTime,
  removeMeeting,
  slotAt,
  slotsOf,
  summarize,
  timedShare,
  timetableData,
  type Meeting,
  type PlanEntry,
  type TimetablePlan,
  type TimetableCourse,
} from '../src/lib/timetable';
import { reflectPlan } from '../src/lib/timetable/reflect';
import { basisView } from '../src/features/timetable/viewModel';

const hm = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const M = (day: 0 | 1 | 2 | 3 | 4, s: string, e: string): Meeting => ({ day, start: hm(s), end: hm(e) });

/** 가상 과목: 주 2회(월 · 수 09:00~10:15) 분반 01, (화 · 목) 분반 02 */
const V1: TimetableCourse = {
  code: 'V000001',
  name: '가상 자료구조',
  category: '전필',
  credits: 3,
  year: 2,
  dayNight: '주',
  mode: '대면수업',
  sectionCount: 2,
  sections: [
    { id: '01', meetings: [M(0, '09:00', '10:15'), M(2, '09:00', '10:15')] },
    { id: '02', meetings: [M(1, '11:00', '11:50'), M(3, '10:30', '11:45')] },
  ],
};
const V2: TimetableCourse = { ...V1, code: 'V000002', name: '가상 운영체제', sections: [{ id: '01', meetings: [M(0, '09:00', '10:15'), M(2, '10:30', '11:45')] }] };

describe('학교 강의시간 표', () => {
  it('월 · 수 · 목 75분 9칸, 화 · 금 50분 14교시, 토요일 칸 없음', () => {
    expect(slotsOf(0)).toHaveLength(9);
    expect(slotsOf(1)).toHaveLength(14);
    expect(slotsOf(5)).toEqual([]);
    expect(slotsOf(0).every((s) => s.end - s.start === 75)).toBe(true);
    expect(slotsOf(4).every((s) => s.end - s.start === 50)).toBe(true);
    expect([periodAt(1, hm('11:00')), periodAt(0, hm('10:30'))]).toEqual([3, null]);
    expect([FIRST_START, EVENING_FROM]).toEqual([540, 1080]);
  });
});

describe('겹침', () => {
  it('경계: 09:50에 끝나고 09:50에 시작하면 겹치지 않는다, 1분이라도 겹치면 겹친다, 다른 요일은 안 겹친다', () => {
    expect(overlaps(M(1, '09:00', '09:50'), M(1, '09:50', '10:40'))).toBe(false);
    expect(overlaps(M(1, '09:00', '09:51'), M(1, '09:50', '10:40'))).toBe(true);
    expect(overlaps(M(0, '09:00', '10:15'), M(2, '09:00', '10:15'))).toBe(false);
  });
  it('주 2회 수업: 한 번만 겹쳐도 겹침 하나, 겹친 구간을 돌려준다', () => {
    const a = place([], V1, { section: V1.sections[0] });
    const b = place(a, V2, { section: V2.sections[0] });
    expect(conflictsOf(b)).toEqual([{ a: 'V000001', b: 'V000002', day: 0, start: 540, end: 615 }]);
    expect(conflictsWith(a, 'V000002', V2.sections[0].meetings)).toHaveLength(1);
  });
  it('반씩 나눠 그리기: 겹치는 두 수업은 두 열, 안 겹치는 수업은 한 열', () => {
    const l = lanes([
      { key: 'a', meeting: M(0, '09:00', '10:15') },
      { key: 'b', meeting: M(0, '09:30', '10:45') },
      { key: 'c', meeting: M(0, '12:00', '13:15') },
    ]);
    expect([l.get('a'), l.get('b'), l.get('c')]).toEqual([
      { col: 0, cols: 2 },
      { col: 1, cols: 2 },
      { col: 0, cols: 1 },
    ]);
  });
});

describe('좌표 → 칸 · 분반', () => {
  const g = { left: 100, top: 50, dayWidth: 120, pxPerMin: 1, startMin: 540, days: [0, 1, 2, 3, 4] as const };
  it('격자 좌표 → 요일 · 시각, 격자 밖은 null', () => {
    expect(pointToTime(100 + 120 + 5, 50 + 125, g)).toEqual({ day: 1, minute: 665 });
    expect(pointToTime(90, 60, g)).toBeNull();
    expect(pointToTime(100 + 5 * 120 + 1, 60, g)).toBeNull();
    expect(pointToTime(150, 40, g)).toBeNull();
  });
  it('시각 → 가장 가까운 학교 칸: 화 11:20은 3교시, 월 10:20(쉬는 시간)은 앞 칸 09:00~10:15', () => {
    expect(slotAt(1, hm('11:20'))).toMatchObject({ period: 3, start: hm('11:00') });
    expect(slotAt(0, hm('10:20'))).toMatchObject({ start: hm('09:00'), end: hm('10:15') });
    expect(slotAt(5, 600)).toBeNull();
  });
  it('가장 가까운 분반: 목 11:00 → 분반 02, 금은 분반이 없어 null, 분반 없는 과목은 null', () => {
    expect(nearestSection(V1, { day: 3, minute: 660 })?.id).toBe('02');
    expect(nearestSection(V1, { day: 4, minute: 660 })).toBeNull();
    expect(nearestSection({ sections: [] }, { day: 0, minute: 600 })).toBeNull();
  });
  it('다른 분반 권하기: V2가 월 09:00에 있으면 V1은 겹치지 않는 분반 02', () => {
    const e = place([], V2, { section: V2.sections[0] });
    expect(alternativeSections(V1, e).map((s) => s.id)).toEqual(['02']);
    expect(alternativeSections(V1, e, '02')).toEqual([]);
  });
  it('시간 정보 없는 과목: 같은 요일에서 겹치지 않는 가장 가까운 칸', () => {
    const e = place([], V2, { section: V2.sections[0] });
    expect(freeSlotNear(e, 'X', { day: 0, minute: 560 })).toMatchObject({ day: 0, start: hm('10:30') });
  });
});

describe('놓기 · 옮기기 · 빼기', () => {
  it('시간 정보 없는 과목은 칸을 하나씩 더하고, 옮기고, 하나씩 뺀다(다 빼면 과목째)', () => {
    const c = { code: 'Y1', credits: 3 };
    let e = place([], c, { slot: slotAt(1, 660)! });
    e = place(e, c, { slot: slotAt(4, 660)! });
    expect(e[0].meetings.map((m) => [m.day, m.start])).toEqual([
      [1, 660],
      [4, 660],
    ]);
    e = moveMeeting(e, 'Y1', 1, slotAt(4, 780)!);
    expect(e[0].meetings[1]).toEqual({ day: 4, start: 780, end: 830 });
    e = removeMeeting(e, 'Y1', 0);
    expect(e[0].meetings).toHaveLength(1);
    expect(removeMeeting(e, 'Y1', 0)).toEqual([]);
  });
  it('분반으로 놓은 과목은 다른 분반으로 바꾸면 통째로 바뀌고, 빼면 과목째', () => {
    let e = place([], V1, { section: V1.sections[0] });
    e = place(e, V1, { section: V1.sections[1] });
    expect(e).toHaveLength(1);
    expect(e[0].sectionId).toBe('02');
    expect(removeMeeting(e, 'V000001', 0)).toEqual([]);
  });
});

describe('요약 · 판 비교', () => {
  const kmooc: PlanEntry = { code: 'KMOOC', credits: 3, sectionId: null, meetings: [], outsideCap: true };
  it('18학점 한도: K-MOOC 3학점은 세지 않는다(밖 학점으로만)', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ code: `C${i}`, credits: 3, sectionId: null, meetings: [] }) as PlanEntry);
    const s = summarize([...six, kmooc], 18);
    expect([s.credits, s.limit, s.over, s.outsideCredits, s.unplaced]).toEqual([18, 18, 0, 3, 6]);
    expect(summarize([...six, { ...six[0], code: 'C9' }], 18).over).toBe(3);
    expect(summarize([...six, { ...six[0], code: 'C9' }, kmooc], 21).over).toBe(0);
  });
  it('공강 요일 · 가장 긴 연강 · 1교시 · 저녁 수업', () => {
    const e: PlanEntry[] = [
      { code: 'A', credits: 3, sectionId: null, meetings: [M(1, '09:00', '09:50'), M(1, '10:00', '10:50'), M(1, '11:00', '11:50')] },
      { code: 'B', credits: 3, sectionId: null, meetings: [M(1, '13:00', '13:50'), M(4, '18:00', '18:50')] },
    ];
    const s = summarize(e, 18);
    expect(s.daysOff).toEqual([0, 2, 3]);
    expect(s.longestRun).toEqual({ count: 3, day: 1 });
    expect([s.firstPeriod, s.evening, s.conflicts]).toEqual([1, 1, 0]);
  });
  it('빈 시간표: 평일 다섯 날 모두 공강, 연강 없음', () => {
    expect(summarize([], 18)).toMatchObject({ credits: 0, daysOff: [0, 1, 2, 3, 4], longestRun: null });
  });
  it('판 A · B 비교: 판마다 요약과 그 판에만 있는 과목', () => {
    const a = place([], V1, { section: V1.sections[0] });
    const b = place(place([], V1, { section: V1.sections[1] }), V2, { section: V2.sections[0] });
    const rows = comparePlans(
      [
        { id: 'A', entries: a },
        { id: 'B', entries: b },
      ],
      18,
    );
    expect(rows.map((r) => [r.id, r.summary.credits, r.summary.daysOff.length, r.only])).toEqual([
      ['A', 3, 3, []],
      ['B', 6, 1, ['V000002']],
    ]);
  });
});

describe('학교 시간표 자료(2026-1 · 2026-2, 지난해 같은 학기 기준 예상)', () => {
  it('1학기 계획은 2026-1, 2학기 계획은 2026-2 시간표. 교수 이름 · 강의실 칸은 없다', () => {
    const one = timetableData(1);
    const two = timetableData(2);
    expect([one.term, one.collected, one.courses.length]).toEqual(['2026-1', '2026-12-04', 744]);
    expect([two.term, two.collected, two.courses.length]).toEqual(['2026-2', '2026-12-04', 778]);
    expect(timetableData().term).toBe('2026-1');
    expect(Object.keys(one.courses[0]).sort()).toEqual(['category', 'code', 'credits', 'dayNight', 'mode', 'name', 'sectionCount', 'sections', 'year']);
    for (const c of [...one.courses, ...two.courses]) for (const s of c.sections) for (const m of s.meetings) expect(Object.keys(m).sort()).toEqual(['day', 'end', 'start']);
  });

  it('시간 정보가 있는 과목: 2026-1 681 / 744(92%), 2026-2 681 / 778(88%). 온라인 · 사이버만 있는 과목은 시간 없음', () => {
    expect(Math.round(timedShare(timetableData(1).courses) * 100)).toBe(92);
    expect(Math.round(timedShare(timetableData(2).courses) * 100)).toBe(88);
  });

  it('분반은 bunban으로 겹치지 않게 모은다: AI 활용 영어학(P012021) 2026-1은 주간 A 금 13:00~15:50, 야간 N 금 17:00~19:45', () => {
    const c = timetableData(1).courses.find((x) => x.code === 'P012021')!;
    expect(c.sectionCount).toBe(2);
    expect(c.sections).toEqual([
      { id: 'A', meetings: [{ day: 4, start: 780, end: 950 }] },
      { id: 'N', meetings: [{ day: 4, start: 1020, end: 1185 }] },
    ]);
    expect(c.dayNight).toBe('주/야');
  });

  it('머리 기준 줄: 기준 학기 · 받은 날 · 학교 시간표 조회 링크', () => {
    const v = basisView(timetableData(1), '2027-1');
    expect(v.line).toBe('기준: 2026-1 · 받은 날 2026-12-04');
    expect(v.detail).toContain('2027-1은 아직 시간표가 없어 지난해 같은 학기 시간으로 예상해요');
    expect(v.detail).toContain('92%');
    expect(v.link).toEqual({ label: '학교 시간표 조회', href: 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp' });
  });
});

describe('로드맵에 반영 · 되돌리기', () => {
  const song = demoStudents().song;
  const base = buildInitialRoadmap('song', song);
  const next = song.completedTerms + 2;
  const codesIn = (r: typeof base, t: number) => r.terms.find((x) => x.term === t)?.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : [])) ?? [];
  it('없던 과목은 넣고, 뒤 학기에 계획한 과목은 옮기고, 있던 과목은 그대로, K-MOOC는 건드리지 않는다. 원본은 그대로(되돌리기 = 원본)', () => {
    const later = base.terms.find((t) => t.term > next && t.items.some((i) => i.kind === 'course' && i.status === 'planned'))!;
    const laterCode = (later.items.find((i) => i.kind === 'course' && i.status === 'planned') as { code: string }).code;
    const here = codesIn(base, next)[0];
    const entries: PlanEntry[] = [
      { code: 'V000001', credits: 3, sectionId: null, meetings: [] },
      { code: laterCode, credits: 3, sectionId: null, meetings: [] },
      ...(here ? [{ code: here, credits: 3, sectionId: null, meetings: [] }] : []),
      { code: 'KMOOC', credits: 1, sectionId: null, meetings: [], outsideCap: true },
    ];
    const before = JSON.stringify(base);
    const r = reflectPlan(base, next, entries, () => 'free');
    expect(r.added).toEqual(['V000001']);
    expect(r.moved).toEqual([laterCode]);
    expect(r.kept).toEqual(here ? [here] : []);
    expect(codesIn(r.roadmap, next)).toEqual(expect.arrayContaining(['V000001', laterCode]));
    expect(codesIn(r.roadmap, later.term)).not.toContain(laterCode);
    expect(codesIn(r.roadmap, next)).not.toContain('KMOOC');
    expect(JSON.stringify(base)).toBe(before);
  });
});

describe('캘린더 파일(.ics)', async () => {
  const { loadCalendar } = await import('../src/lib/calendar');
  const { semesterRange, timetableIcs } = await import('../src/lib/timetable/ics');
  const cal = loadCalendar();
  it('학사일정에 있는 학기만 기간을 돌려준다: 2026-2(08-31 ~ 12-19)는 있고, 2027-1은 아직 없어 null(만들지 않음)', () => {
    expect(semesterRange(cal, 2026, 2)).toEqual({ start: '2026-08-31', end: '2026-12-19' });
    expect(semesterRange(cal, 2026, 1)).toEqual({ start: '2026-03-03', end: '2026-06-22' });
    expect(semesterRange(cal, 2027, 1)).toBeNull();
  });
  it('놓은 수업마다 매주 반복 일정, 첫 날은 개강 뒤 그 요일, 학생 이름 · 학번 없음', () => {
    const e: PlanEntry[] = [{ code: 'V000001', credits: 3, sectionId: null, meetings: [M(1, '11:00', '11:50')] }];
    const ics = timetableIcs(e, () => '가상 자료구조', { start: '2026-08-31', end: '2026-12-19' }, { name: '2026-2 시간표', stamp: '2026-12-04' });
    expect(ics).toContain('DTSTART;TZID=Asia/Seoul:20260901T110000');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;UNTIL=20261219T145959Z');
    expect(ics).toContain('SUMMARY:가상 자료구조');
    expect(ics).toBe(timetableIcs(e, () => '가상 자료구조', { start: '2026-08-31', end: '2026-12-19' }, { name: '2026-2 시간표', stamp: '2026-12-04' }));
  });
});

describe('처음 여는 시간표(AL-5)', () => {
  const kim = demoStudents().kim;
  const student = { ...kim };
  const roadmap = buildInitialRoadmap('kim', student);
  const items = roadmap.terms.find((x) => x.term === 7)!.items;
  const data = new Map(timetableData(1).courses.map((c) => [c.code, c]));
  const cards = items.flatMap((i): TimetableCard[] => {
    const course = i.kind === 'course' ? data.get(i.code) : undefined;
    return course ? [{ code: course.code, credits: course.credits, badges: [], outsideCap: false, placed: 0, timed: true, course } as unknown as TimetableCard] : [];
  });
  const empty = [{ id: 'A', entries: [] }] as unknown as TimetablePlan[];

  it('빈 판이면 추천을 미리보기로만 돌려준다: 채우기와 같은 답이고 판은 그대로 비어 있다', () => {
    const p = previewView(empty, cards, 18)!;
    expect(p.entries).toEqual(fillView([], cards, 18).entries);
    expect(p.text).toBe(`추천 시간표 미리보기 · ${p.entries.length}과목 ${p.entries.reduce((n, e) => n + e.credits, 0)}학점`);
    expect(empty[0].entries).toEqual([]);
  });

  it('판 하나라도 놓은 과목이 있거나 놓을 과목이 없으면 미리보기가 없다', () => {
    const mine: PlanEntry = { code: 'VA', credits: 3, sectionId: null, meetings: [M(0, '09:00', '10:15')] };
    expect(previewView([...empty, { id: 'B', entries: [mine] } as unknown as TimetablePlan], cards, 18)).toBeNull();
    expect(previewView(empty, [], 18)).toBeNull();
  });

  it('빈 시간표에는 공강 요일을 적지 않고, 하나라도 놓으면 적는다', () => {
    const mine: PlanEntry = { code: 'VA', credits: 3, sectionId: null, meetings: [M(0, '09:00', '10:15')] };
    expect(JSON.stringify(summaryView([], 18))).not.toContain('공강');
    expect(JSON.stringify(summaryView([mine], 18))).toContain('공강');
  });
});

describe('추천 시간표로 채우기(D-037)', () => {
  const A = { code: 'VA', credits: 3, must: false, sections: [{ id: '01', meetings: [M(0, '09:00', '10:15')] }] };
  const B = { code: 'VB', credits: 3, must: true, sections: [{ id: '01', meetings: [M(0, '09:00', '10:15')] }] };
  const C = { code: 'VC', credits: 3, must: false, sections: [{ id: 'N', meetings: [M(1, '18:00', '18:50')] }, { id: '01', meetings: [M(1, '11:00', '11:50')] }, { id: '02', meetings: [M(0, '10:30', '11:45')] }] };

  it('겹치면 먼저 놓을 과목(전공필수)을 놓고, 저녁보다 낮 · 공강이 많은 분반을 고른다', () => {
    // A와 B는 같은 시간이라 B만. C는 저녁(N) 대신 낮, 화요일(01) 대신 이미 수업 있는 월요일(02) → 공강 화~금
    const r = fillPlan([], [A, B, C], 18);
    expect(r.map((e) => [e.code, e.sectionId])).toEqual([['VB', '01'], ['VC', '02']]);
    expect(conflictsOf(r)).toEqual([]);
    expect(summarize(r, 18).daysOff).toEqual([1, 2, 3, 4]);
  });

  it('놓은 과목은 그대로 두고, 학점 한도를 넘기지 않으며, 원본을 바꾸지 않는다', () => {
    const mine: PlanEntry[] = [{ code: 'VA', credits: 3, sectionId: '01', meetings: [M(0, '09:00', '10:15')] }];
    expect(fillPlan(mine, [A, B, C], 18).map((e) => e.code)).toEqual(['VA', 'VC']);
    expect(fillPlan(mine, [A, B, C], 5)).toEqual(mine);
    expect(mine).toHaveLength(1);
  });

  it('앞 분반을 고르면 막히는 경우에도 둘 다 놓는 답을 찾는다', () => {
    const wide = { code: 'VD', credits: 3, must: true, sections: [{ id: '01', meetings: [M(0, '09:00', '10:15')] }, { id: '02', meetings: [M(2, '09:00', '10:15')] }] };
    expect(fillPlan([], [wide, B], 18).map((e) => e.sectionId)).toEqual(['02', '01']);
  });

  it('체험 학생의 다음 학기: 겹침 없이 한도 안에서 채우고, 늘 같은 답이다', () => {
    const kim = demoStudents().kim;
    const items = buildInitialRoadmap('kim', kim).terms.find((x) => x.term === 7)!.items;
    const data = new Map(timetableData(1).courses.map((c) => [c.code, c]));
    const courses = items.flatMap((i) => (i.kind === 'course' && data.get(i.code) ? [{ code: i.code, credits: data.get(i.code)!.credits, must: false, sections: data.get(i.code)!.sections }] : []));
    const r = fillPlan([], courses, 18);
    const s = summarize(r, 18);
    expect(r.length).toBeGreaterThan(2);
    expect(s.conflicts).toBe(0);
    expect(s.over).toBe(0);
    expect(fillPlan([], courses, 18)).toEqual(r);
  });
});
