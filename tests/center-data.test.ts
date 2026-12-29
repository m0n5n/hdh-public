// 자료 관리(D-060): 붙여 넣은 표 읽기, 고칠 곳, 바뀐 점, 적용한 자료 읽기, 저장소에 올릴 파일, 계절학기에 열 만한 과목과 희망강좌조사 할 일.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import overviewJson from '../src/data/dummy/overview.json';
import { adminText } from '../src/content/admin';
import { calendarFile, calendarTable, curriculumTable, previewCalendar, previewCurriculum, previewRecruiting, recruiting, recruitTable, tsvOf, UNIT_OPTIONS, unitFile, type ImpactInput } from '../src/features/admin/dataView';
import { seasonalWishView } from '../src/features/creditSources/seasonalView';
import { buildInitialRoadmap, courseName, cur, withWishTodo } from '../src/features/demo/data';
import { parseCalendar } from '../src/lib/calendar';
import { dateOf } from '../src/lib/calendar/table';
import { seasonalWishTime } from '../src/lib/calendar/seasonal';
import { parseTable } from '../src/lib/center/csv';
import { CENTER_DATA_KEY, type CenterData } from '../src/lib/center/override';
import { curriculumFrom } from '../src/lib/curriculum/load';
import { MIN_GROUP } from '../src/lib/demand';
import type { OverviewFile } from '../src/lib/demand/sample';
import { seasonalWishes } from '../src/lib/roadmap';
import { demoStudents } from '../src/lib/school';
import { sameData } from './baseline';

const today = '2027-01-11';
const t = adminText.data;
const students = Object.values(demoStudents()).map((student) => ({ name: student.name, student }));
const impact: ImpactInput = { students, planned: new Map([['R010110', 12]]) };
const file = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const calText = tsvOf(calendarTable(calendarFile({})));

describe('표 읽기', () => {
  it('엑셀에서 복사한 표(탭)와 CSV(쉼표)를 모두 읽는다', () => {
    expect(parseTable('가\t나\n1,000\t"둘\n째"')).toEqual([['가', '나'], ['1,000', '둘\n째']]);
    expect(parseTable('가,나\n1,"둘,셋"')).toEqual([['가', '나'], ['1', '둘,셋']]);
  });
  it('날짜는 여러 적는 법을 받고, 없는 날짜는 받지 않는다', () => {
    expect(['2027.3.2', '2027-03-02', '2027/3/2', '2027년 3월 2일', '2027.03.02(화)'].map(dateOf)).toEqual(Array(5).fill('2027-03-02'));
    expect(['2027-02-30', '3월 2일', ''].map(dateOf)).toEqual([null, null, null]);
  });
});

describe('학사일정', () => {
  it('지금 표를 그대로 넣으면 바뀐 것이 없다', () => {
    const p = previewCalendar(calText, {}, today);
    expect(p).toMatchObject({ errors: [], added: [], changed: [], removed: [], data: null, files: [] });
  });
  it.runIf(sameData)('날짜가 바뀐 일정과 새 해의 일정을 나누어 보이고, 학생 화면의 신청 기간이 어떻게 바뀌는지 알린다', () => {
    const p = previewCalendar(`${calText.replace('2027-01-18\t2027-01-22\t트랙변경 신청', '2027-01-25\t2027-01-29\t트랙변경 신청')}\n2028-01-17\t2028-01-21\t트랙변경 신청`, {}, today);
    expect(p.changed).toEqual([{ name: '트랙변경 신청', from: '2027-01-18 ~ 2027-01-22', to: '2027-01-25 ~ 2027-01-29' }]);
    expect(p.added).toEqual(['2028-01-17 ~ 2028-01-21 트랙변경 신청']);
    expect(p.removed).toEqual([]);
    expect(p.effects[0]).toBe('다음 트랙변경 신청 2027-01-18 ~ 2027-01-22 → 2027-01-25 ~ 2027-01-29');
  });
  it.runIf(sameData)('다음 해 표만 넣으면 올해 일정은 그대로 남고, 파일은 저장소 모양(한 일정 한 줄)이다', () => {
    const p = previewCalendar('시작일,끝일,일정\n2028.3.2,,개강\n2028.6.1,2028.6.5,트랙선택 신청', {}, today);
    expect(p.removed).toEqual([]);
    const next = JSON.parse(p.files[0].text) as { years: { from: number; to: number }; events: { start: string; kind?: string }[] };
    expect(next.years).toEqual({ from: 2026, to: 2028 });
    expect(next.events).toHaveLength(calendarFile({}).events.length + 2);
    expect(next.events.at(-1)).toMatchObject({ start: '2028-06-01', kind: 'track-select' });
    expect(p.files[0].text.split('\n').filter((l) => l.startsWith('    {"start"'))).toHaveLength(next.events.length);
    expect(() => parseCalendar([p.data])).not.toThrow();
  });
  it('틀린 줄은 줄 번호와 함께 모두 알리고 적용하지 않는다', () => {
    const p = previewCalendar('시작일\t끝일\t일정\n2028-13-01\t2028-01-21\t가\n2028-02-10\t2028-02-01\t나\n2028-02-10\t2028-02-11\t', {}, today);
    expect(p.errors).toEqual(['2번째 줄: 시작일은 2027-03-02처럼 적어요("2028-13-01").', '3번째 줄: 끝일이 시작일보다 앞서요.', '4번째 줄: 일정 칸이 비었어요.']);
    expect(p.data).toBeNull();
    expect(previewCalendar('날짜\t내용\n1\t2', {}, today).errors).toEqual(['머리글이 빠졌어요: 시작일, 끝일, 일정']);
  });
  it('그 해의 일정이 절반 넘게 빠지면 다시 확인하라고 알린다', () => {
    expect(previewCalendar('시작일\t끝일\t일정\n2027-03-02\t2027-03-02\t개강', {}, today).warnings[0]).toContain('빠져요');
  });
});

describe('모집 중 비교과', () => {
  const now = recruiting({});
  it('지금 목록을 그대로 넣고 받은 날도 같으면 바뀐 것이 없다', () => {
    expect(previewRecruiting(tsvOf(recruitTable(now.items)), {}, today, now.asOf, cur)).toMatchObject({ errors: [], data: null });
  });
  it('오늘 신청할 수 있는 비교과가 몇 개에서 몇 개가 되는지 센다', () => {
    const [a, b] = now.items;
    const p = previewRecruiting(tsvOf(recruitTable([{ ...a, applyPeriod: { from: '2027-01-04', to: '2027-01-29' } }, b])), {}, today, today, cur);
    expect(p.effects[0]).toMatch(/→ 1개$/);
    expect(p.removed).toHaveLength(now.items.length - 2);
    expect(p.changed.map((c) => c.name)).toEqual([a.name]);
    const next = JSON.parse(p.files[0].text) as { recruiting: { asOf: string; items: unknown[] }; programs: { id: string; asOf?: string }[] };
    expect(next.recruiting).toMatchObject({ asOf: today });
    expect(next.recruiting.items).toHaveLength(2);
    // 지난 모집에만 있던 신청 기간은 연간 목록에서 지운다
    expect(next.programs.filter((x) => x.asOf).every((x) => x.asOf === today)).toBe(true);
  });
  it('모르는 핵심역량, 기간이 거꾸로인 줄, 같은 번호를 알린다', () => {
    const table = recruitTable(now.items.slice(0, 3));
    table[1][7] = '리더십';
    table[2][5] = '2027.02.02 ~ 2027.02.01';
    table[3][0] = table[2][0];
    const p = previewRecruiting(tsvOf(table), {}, today, today, cur);
    expect(p.errors).toHaveLength(3);
    expect(p.errors[0]).toContain('모르는 핵심역량이에요');
    expect(p.errors[1]).toContain('기간의 끝이 시작보다 앞서요');
    expect(p.errors[2]).toContain('프로그램번호가 같아요');
  });
});

describe('교육과정표', () => {
  const id = 'track-econ-fin';
  const text = (from = 2023) => tsvOf(curriculumTable({}, id, from));
  it('모든 단위는 지금 표를 그대로 넣으면 바뀐 것이 없다', () => {
    for (const u of UNIT_OPTIONS)
      for (const v of unitFile({}, u.id).versions) {
        // 과목코드를 찾지 못해 과목이 비어 있는 마이크로디그리는 넣을 표가 없다
        if (v.courses.length === 0) continue;
        const p = previewCurriculum(tsvOf(curriculumTable({}, u.id, v.years.from)), {}, u.id, v.years.from, { students: [], planned: new Map() });
        expect([u.id, v.years.from, p.errors, p.data]).toEqual([u.id, v.years.from, [], null]);
      }
  });
  it('과목의 이수구분을 바꾸면 체험 학생 누구의 남은 학점이 바뀌는지 알린다', () => {
    const p = previewCurriculum(text().replaceAll('전공필수', '전공선택'), {}, id, 2023, impact);
    expect(p.errors).toEqual([]);
    expect(p.changed.length).toBeGreaterThan(3);
    // 바뀐 칸만 보인다
    expect(p.changed[0]).toMatchObject({ from: '전공필수', to: '전공선택' });
    expect(p.effects.join()).toMatch(/김상상: .*남은 필수 과목 \d+개 → \d+개/);
    expect(p.files.map((f) => f.path)).toEqual([`src/data/curriculum/units/${id}.json`]);
  });
  it('빠진 과목에 다음 학기 계획한 학생이 있으면 알린다', () => {
    const p = previewCurriculum(text().split('\n').filter((l) => !l.startsWith('R010110')).join('\n'), {}, id, 2023, impact);
    expect(p.removed).toEqual([courseName('R010110')]);
    expect(p.effects.at(-1)).toContain('계획한 학생 12명');
  });
  it.runIf(sameData)('새 학번부터의 과목표를 더하면 앞 판을 닫고, 지금 학생의 계산은 그대로다', () => {
    const p = previewCurriculum(`${text()}\nR019999\t새 금융 과목\t3\t전공선택\t1·2\t`, {}, id, 2027, impact);
    expect(p.errors).toEqual([]);
    expect(p.effects).toEqual([t.curriculum.fresh(2027), t.curriculum.same(8)]);
    const unit = JSON.parse(p.files[0].text) as { versions: { years: object }[]; _note: string };
    expect(unit.versions.map((v) => v.years)).toEqual([{ from: 2023, to: 2026 }, { from: 2027 }]);
    expect(unit._note).toBe(unitFile({}, id)._note);
    expect(p.files[1].path).toBe('src/data/curriculum/catalog.json');
    const data = p.data as { units: Record<string, unknown>; courses: { code: string }[] };
    expect(data.courses.map((c) => c.code)).toEqual(['R019999']);
    expect(curriculumFrom(data.units, data.courses).catalog.get('R019999')?.name).toBe('새 금융 과목');
    // 이어서 다른 단위를 고쳐도 앞서 적용한 것이 남는다
    const applied: CenterData = { curriculum: { at: today, data } };
    const q = previewCurriculum(tsvOf(curriculumTable(applied, 'track-biz-econ', 2023)).replace('전공선택', '전공필수'), applied, 'track-biz-econ', 2023, { students: [], planned: new Map() });
    expect(Object.keys((q.data as typeof data).units)).toHaveLength(2);
  });
  it('틀린 칸은 줄 번호와 함께 알린다', () => {
    const p = previewCurriculum('과목코드\t과목명\t학점\t이수구분\t개설학기\nR010110\t가\t9\t전공선택\t1\nr01\t나\t3\t교양\t3', {}, id, 2023, impact);
    expect(p.errors.map((e) => e.slice(0, 5))).toEqual(['2번째 줄', '3번째 줄', '3번째 줄', '3번째 줄']);
    expect(p.data).toBeNull();
  });
  it('파일은 저장소의 파일과 같은 모양이라 바뀐 줄만 차이가 난다', () => {
    const p = previewCurriculum(text().replace('전공선택', '전공필수'), {}, id, 2023, impact);
    const before = file(p.files[0].path).split('\n');
    const after = p.files[0].text.split('\n');
    expect(after).toHaveLength(before.length);
    expect(after.filter((l, i) => l !== before[i])).toHaveLength(1);
  });
});

describe('적용한 자료 읽기', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const open = async (data: unknown) => {
    vi.resetModules();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => (k === CENTER_DATA_KEY ? (typeof data === 'string' ? data : JSON.stringify(data)) : null) } });
    return { cal: await import('../src/lib/calendar'), over: await import('../src/lib/center/override') };
  };
  const events = [{ start: '2028-03-02', end: '2028-03-02', name: '개강' }];
  it('적용한 학사일정을 모든 화면이 읽는 함수가 돌려준다', async () => {
    const m = await open({ calendar: { at: today, data: { years: { from: 2028, to: 2028 }, events } } });
    expect(m.cal.loadCalendar().events).toEqual(events);
  });
  it('형식이 틀린 값이나 깨진 글이면 저장소의 자료를 쓰고 알린다', async () => {
    const m = await open({ calendar: { at: today, data: { events: 'x' } } });
    expect(m.cal.loadCalendar().events.length).toBe(calendarFile({}).events.length);
    expect([...m.over.brokenCenterData()]).toEqual(['calendar']);
    const n = await open('{깨짐');
    expect(n.cal.loadCalendar().events.length).toBe(calendarFile({}).events.length);
  });
});

describe('계절학기에 열 만한 과목', () => {
  const o = (overviewJson as unknown as OverviewFile).overview.seasonal;
  it('5명 미만인 과목은 이름도 내보내지 않고, 개설 기준은 학교 폐강 기준(전공 10명)이다', () => {
    expect(o.minStudents).toBe(10);
    expect(o.rows.every((r) => r.students >= MIN_GROUP)).toBe(true);
    expect(o.enough).toBe(o.rows.filter((r) => r.students >= 10).length);
  });
  it('한 학기에만 열리는 필수 과목만 담고, 듣고 있는 과목은 뺀다. 급한 것이 먼저다', () => {
    for (const { student } of students) {
      const roadmap = buildInitialRoadmap(student.id as never, student, undefined, today);
      const wishes = seasonalWishes(student, roadmap, cur);
      expect(wishes.every((w) => cur.catalog.get(w.code)!.offered.length === 1)).toBe(true);
      const taking = roadmap.terms.find((x) => x.term === student.completedTerms + 1)?.items.flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' ? [i.code] : [])) ?? [];
      expect(wishes.some((w) => taking.includes(w.code))).toBe(false);
      expect(wishes.map((w) => w.urgent)).toEqual([...wishes.map((w) => w.urgent)].sort((a, b) => Number(b) - Number(a)));
    }
  });
  it('조사하는 달(4월 · 10월)에만 할 일로 알리고, 그 밖에는 다음 조사 달을 보인다', () => {
    expect(seasonalWishTime('2027-04-02')).toEqual({ open: 'summer', nextMonth: 4 });
    expect(seasonalWishTime('2027-01-11')).toEqual({ open: null, nextMonth: 4 });
    expect(seasonalWishTime('2027-07-01')).toEqual({ open: null, nextMonth: 10 });
    expect(seasonalWishTime('2027-11-01')).toEqual({ open: null, nextMonth: 4 });
    const kim = demoStudents().kim;
    const roadmap = buildInitialRoadmap('kim', kim, undefined, today);
    const base = [{ id: 'a', title: 'a', reason: '', to: 'roadmap' as const }];
    expect(withWishTodo(base, kim, today, roadmap)).toEqual(base);
    const april = withWishTodo(base, kim, '2027-04-05', roadmap);
    expect(april[1]).toMatchObject({ id: 'seasonal-wish', to: 'requirements' });
    expect(seasonalWishView([], courseName, today)).toBeNull();
    expect(seasonalWishView(seasonalWishes(kim, roadmap, cur), courseName, today)?.when).toContain('4월');
  });
});
