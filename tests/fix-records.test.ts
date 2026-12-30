// 들은 과목 고치기와 선택필수교양 한 줄(결정 78, D-068). 성적표는 만들어 낸 가상 자료다(이름 · 학번 없음, tests/transcript/two-terms.txt).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blankRoadmap, buildInitialRoadmap, cur, termEnded, withKmoocTodos } from '../src/features/demo/data';
import type { MyInfo } from '../src/features/demo/appContext';
import { buildTranscriptView, claimable, settleAreas } from '../src/features/entry/viewModel';
import { buildLiberalLine, needBars, recordDoubts } from '../src/features/roadmap/board';
import { applyRecordFix, claimMajors, finishTerm, recordKey } from '../src/features/roadmap/recordFix';
import { basisAssessment } from '../src/features/status/basis';
import type { CourseRecord, Grade } from '../src/lib/curriculum/schema';
import { assess } from '../src/lib/engine';
import { buildStudent } from '../src/lib/entry/build-student';
import { rebuildStudent, semesterKeys } from '../src/lib/entry/edit-records';
import { holdOpenTerm, parseTranscript } from '../src/lib/entry/parse-transcript';
import { calendarLabel, calendarOf, checkRoadmap, newKmoocItem, type InProgressCourse } from '../src/lib/roadmap';

const TEXT = readFileSync(new URL('./transcript/two-terms.txt', import.meta.url), 'utf8');
const PROFILE = { displayName: '나', admissionYear: 2022, affiliation: '사회과학부', college: null, program: 'convergence-1', slots: { primary: 'track-sclscn-5330', secondary: 'track-bigdata' } };
const codesOf = (text: string, key: string) => parseTranscript(text).terms.find((t) => t.key === key)!.courses.map((c) => c.code);
const FIRST = codesOf(TEXT, '2026-1');
const SECOND = codesOf(TEXT, '2026-2');

describe('성적표의 학기 이름', () => {
  it('여러 모양으로 적혀도 읽는다', () => {
    for (const head of ['2026 학년도 1 학기', '2026학년도 제1학기', '2026년 1학기', '2026-1학기', '2026 1학기']) expect(codesOf(TEXT.replace('2026 학년도 1 학기', head), '2026-1'), head).toEqual(FIRST);
  });
  it('첫 과목과 한 줄에 붙어 있어도 앞 학기에 합치지 않는다', () => {
    const glued = TEXT.replace('2026 학년도 1 학기\n', '2026 학년도 1 학기 ');
    expect(codesOf(glued, '2026-1')).toEqual(FIRST);
    expect(codesOf(glued, '2024-2')).toHaveLength(6);
  });
  it('성적이 일부만 나온 학기는 통째로 수강 중으로 둔다. 다 나온 학기는 그대로다', () => {
    const p = parseTranscript(TEXT);
    expect(holdOpenTerm(p).held).toEqual([]);
    const { parse, held } = holdOpenTerm(p, [SECOND[0]]);
    expect(held.map((c) => c.code)).toEqual(SECOND);
    expect(buildStudent(parse, PROFILE).completedTerms).toBe(5);
    // 앞 학기의 과목을 다시 듣는 것은 재수강이라 건드리지 않는다
    expect(holdOpenTerm(p, [FIRST[0]]).held).toEqual([]);
  });
});

const rowsOf = (s: { records: CourseRecord[] }) => s.records.filter((r) => r.term === '2026-2').map(recordKey);

/** 1학기 이름을 놓쳐 두 학기가 합쳐지고, 2학기 과목이 수강 중에도 있는 학생 */
const broken = () => {
  const p = parseTranscript(TEXT);
  const merged = { ...p, courses: p.courses.map((c) => (c.term === '2026-1' ? { ...c, term: '2026-2' } : c)), terms: p.terms.flatMap((t) => (t.key === '2026-1' ? [] : t.key === '2026-2' ? [{ ...t, courses: p.courses.filter((c) => c.term.startsWith('2026')) }] : [t])) };
  const student = buildStudent(merged, PROFILE);
  const enrolled: InProgressCourse[] = SECOND.map((code) => ({ code, area: 'primary' }));
  const me: MyInfo = { student, enrolled, goals: { interests: [] }, readCourses: 0 };
  return { merged, student, me, roadmap: buildInitialRoadmap('me', student, enrolled) };
};

describe('들은 과목 고치기', () => {
  it('두 학기가 합쳐진 것을 알아챈다. 성적표 화면에서도 말한다', () => {
    const { merged, student, roadmap } = broken();
    expect(student.completedTerms).toBe(5);
    expect(recordDoubts(student, roadmap, cur)).toEqual([{ term: 5, text: '3학년 1학기에 30학점이 들어 있어요. 두 학기가 합쳐졌는지 봐 주세요' }]);
    expect(buildTranscriptView(merged, () => true).heavy).toContain('2026학년도 2학기');
    expect(buildTranscriptView(parseTranscript(TEXT), () => true).heavy).toBeNull();
  });
  it('1학기 과목은 1학기로, 2학기 과목은 수강 중으로 옮기면 학점 · 휴학 · 이수 학점이 모두 맞다', () => {
    const { student, me, roadmap } = broken();
    const chosen = { ...roadmap, chosen: true };
    const moves = Object.fromEntries([...FIRST.map((c) => [c, '2026-1']), ...SECOND.map((c) => [c, 'now'])]);
    const r = applyRecordFix(me, student, chosen, cur, { rows: rowsOf(student), moves, added: [] })!;
    expect(r.info.student.completedTerms).toBe(5);
    expect(r.info.student.pastLeaves?.map((l) => [l.from, l.terms])).toEqual([['2023-2', 2], ['2025-1', 2]]);
    expect(calendarLabel(calendarOf(r.info.student, 5))).toBe('2026-1');
    expect(assess(r.info.student, cur).report.total.earned).toBe(assess(student, cur).report.total.earned - 18);
    expect(recordDoubts(r.info.student, r.roadmap, cur)).toEqual([]);
    const now = r.roadmap.terms.find((t) => t.term === 6)!.items.flatMap((i) => (i.kind === 'course' && i.status === 'enrolled' ? [i.code] : []));
    expect([...now].sort()).toEqual([...SECOND].sort());
    // 다닌 학기 수가 그대로라 학생이 짠 앞으로의 학기는 지킨다
    expect(r.refilled).toBe(false);
    expect(r.roadmap.terms.filter((t) => t.term > 6)).toEqual(chosen.terms.filter((t) => t.term > 6));
    expect(checkRoadmap(r.info.student, r.roadmap, cur).combinationError).toBeNull();
  });
  it('빼고 · 넣고, 다닌 학기 수가 달라지면 남은 학기를 다시 채운다', () => {
    const { student, me, roadmap } = broken();
    const cut = applyRecordFix(me, student, { ...roadmap, chosen: true }, cur, { rows: rowsOf(student), moves: { [FIRST[0]]: 'drop' }, added: [{ code: 'GEN0924', grade: 'B+', to: '2026-2' }] })!;
    const codes = cut.info.student.records.filter((x) => x.term === '2026-2').map((x) => x.code);
    expect(codes).not.toContain(FIRST[0]);
    expect(cut.info.student.records.find((x) => x.code === 'GEN0924')).toMatchObject({ term: '2026-2', grade: 'B+', area: 'liberal' });
    const split = applyRecordFix(me, student, { ...roadmap, chosen: true }, cur, { rows: rowsOf(student), moves: Object.fromEntries(FIRST.map((c) => [c, '2026-1'])), added: [] })!;
    expect(split.info.student.completedTerms).toBe(6);
    expect(split.refilled).toBe(true);
  });
  it('고를 수 있는 학기는 입학부터 지금까지고, 군 휴학은 종류를 지킨다', () => {
    const { student } = broken();
    const keys = semesterKeys(student, '2026-2');
    expect([keys[0], keys.at(-1), keys.length]).toEqual(['2022-1', '2026-2', 10]);
    const army = { ...student, pastLeaves: [{ from: '2023-2', terms: 2, kind: 'military' as const }, { from: '2025-1', terms: 3, kind: 'general' as const }] };
    expect(rebuildStudent(army, army.records).pastLeaves?.[0].kind).toBe('military');
  });
});

describe('선택필수교양 한 줄', () => {
  const line = (text: string) => {
    const student = buildStudent(parseTranscript(text), PROFILE);
    const legacy = new Set(cur.commons.flatMap((c) => c.liberalRules?.legacyAreaCredit.flatMap((l) => l.codes) ?? []));
    const empty = { ...buildInitialRoadmap('me', student), terms: [] };
    return buildLiberalLine(assess(student, cur).report, checkRoadmap(student, empty, cur), cur, legacy)!;
  };
  it('영역마다 들은 과목이 보이고, 채웠는지 말한다', () => {
    const v = line(TEXT);
    expect(v.areas.map((a) => [a.short, a.state])).toEqual([['인문', 'done'], ['사회', 'empty'], ['자연', 'empty'], ['예체', 'done'], ['융합', 'done']]);
    expect(v.areas[0].courses).toEqual(['삶과 꿈']);
    expect(v).toMatchObject({ done: true, counts: ['3/3개 영역'], note: '다 채웠어요' });
    expect(v.legacy).not.toBeNull();
    expect(v.others).toContain('디지털 전환과 미래사회');
  });
  it('덜 채웠으면 몇 개 영역이 남았는지 말한다', () => {
    const v = line(TEXT.split('\n').filter((l) => !/GEN0649|GEN072[68]/.test(l)).join('\n'));
    expect(v).toMatchObject({ done: false, counts: ['1/3개 영역'], note: '2개 영역을 더 들어야 해요', areasLeft: true, brief: '선필교 1/3 · 사회·자연·예체·융합 중 2개 더' });
  });
});

describe('넘친 교양(결정 87)', () => {
  it('교양이 28학점을 넘고 일반선택이 모자라면 막대에 까닭을 적는다', () => {
    const base = buildStudent(parseTranscript(TEXT), PROFILE);
    const more = ['GCH0001', 'GCH0002', 'GCH0003', 'GCH0004', 'GCH0005', 'GCH0006'].map((code) => ({ code, term: '2023-1', grade: 'A0' as const, area: 'liberal' as const }));
    const student = { ...base, records: [...base.records, ...more] };
    const empty = { ...buildInitialRoadmap('me', student), terms: [] };
    const over = assess(student, cur).report.liberal.earned - 28;
    expect(over).toBeGreaterThan(0);
    const free = needBars(student, empty, cur, checkRoadmap(student, empty, cur), {}).find((x) => x.id === 'free')!;
    expect(free.note).toContain(`넘친 교양 ${over}학점은 빼고 셌어요`);
    expect(free.aria).toContain(free.note);
  });
});

describe('계절학기와 끝난 학기', () => {
  const four = () => {
    const student = buildStudent(holdOpenTerm(parseTranscript(TEXT), [SECOND[0]]).parse, PROFILE);
    const enrolled: InProgressCourse[] = SECOND.map((code) => ({ code, area: 'primary' }));
    const me: MyInfo = { student, enrolled, goals: { interests: [] }, readCourses: 0 };
    return { student, me, roadmap: { ...buildInitialRoadmap('me', student, enrolled), chosen: true } };
  };
  const withSeason = (r: ReturnType<typeof four>['roadmap'], term: number, code: string) => ({ ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, { kind: 'course' as const, code, area: 'liberal' as const, status: 'planned' as const, season: 'winter' as const }] } : t)) });
  it('계절학기 과목은 학기 학점이 아니라 계절학기 학점으로 세고, 졸업 학점에는 들어간다', () => {
    const { student, roadmap } = four();
    const before = checkRoadmap(student, roadmap, cur);
    const after = checkRoadmap(student, withSeason(roadmap, 6, 'GCH0001'), cur);
    const at = (c: typeof before) => c.terms.find((t) => t.term === 6)!;
    expect(at(after).credits).toBe(at(before).credits);
    expect(at(after).seasonalCredits).toBe(3);
    expect(after.projected!.report.total.earned).toBe(before.projected!.report.total.earned + 3);
    // 여는 학기를 몰라도 "그 학기에 안 열려요"라고 하지 않는다
    expect(at(after).problems.filter((p) => p.kind === 'not-offered' && p.code === 'GCH0001')).toEqual([]);
  });
  it('들은 과목을 계절학기로 옮기면 그 학기 학점에서 빠지고, 휴학 중 계절학기는 다닌 학기로 세지 않는다', () => {
    const { student, me, roadmap } = four();
    const rows = student.records.filter((r) => r.term === '2024-2').map(recordKey);
    const code = student.records.find((r) => r.term === '2024-2')!.code;
    const r = applyRecordFix(me, student, roadmap, cur, { rows, moves: { [code]: '2025-1:s' }, added: [] })!;
    expect(r.info.student.records.find((x) => x.code === code)).toMatchObject({ term: '2025-1', season: 'summer' });
    expect(r.info.student.completedTerms).toBe(5);
    expect(r.info.student.pastLeaves?.map((l) => l.from)).toEqual(['2023-2', '2025-1']);
    // 앞에 다닌 2024-2(4번째 학기) 아래에 보인다
    expect(r.roadmap.terms.find((t) => t.term === 4)!.items).toContainEqual(expect.objectContaining({ code, season: 'summer' }));
    expect(assess(r.info.student, cur).report.total.earned).toBe(assess(student, cur).report.total.earned);
  });
  it('마친 학기에 넣은 K-MOOC: 로드맵대로에는 예상 학점, 직전 학기까지에는 인정된 뒤에만. 고치고 마쳐도 남고, 마감까지 할 일이다(결정 81)', () => {
    const { student, me, roadmap } = four();
    const done = finishTerm(me, student, roadmap, '2026-2', Object.fromEntries(SECOND.map((c) => [c, 'A0' as const])))!;
    const s = done.info.student;
    const add = (step: 'certified' | 'recognized') => {
      const item = { ...newKmoocItem(done.roadmap, 6, { name: '가상 강좌', credits: 1 }), status: 'done' as const, kmoocStep: step };
      return { ...done.roadmap, terms: done.roadmap.terms.map((t) => (t.term === 6 ? { ...t, items: [...t.items, item] } : t)) };
    };
    const total = (r: typeof done.roadmap) => checkRoadmap(s, r, cur).projected!.report.total.earned;
    expect(s.completedTerms).toBe(6);
    expect(total(add('certified'))).toBe(total(done.roadmap) + 1);
    const now = (r: typeof done.roadmap) => basisAssessment(s, r, cur, 'now').assessment.report.total.earned;
    expect(now(add('certified'))).toBe(now(done.roadmap));
    expect(now(add('recognized'))).toBe(now(done.roadmap) + 1);
    // 학기 학점(수강신청)은 그대로
    expect(checkRoadmap(s, add('certified'), cur).terms.find((t) => t.term === 6)!.outsideCapCredits).toBe(1);
    const again = claimMajors(done.info, s, add('certified'), cur, true);
    expect(again.roadmap.terms.find((t) => t.term === 6)!.items.filter((i) => i.kind === 'custom')).toHaveLength(1);
    const todo = (today: string) => withKmoocTodos([], s, today, add('certified'));
    expect(todo('2026-12-17')).toHaveLength(1);
    expect(todo('2026-12-17')[0].due).toBe('2026-12-18');
    expect(todo('2026-12-30')).toHaveLength(0);
  });
  it('막 마친 학기 뒤의 계절학기 과목: 못 들은 과목이 아니라 들을 과목으로 세고, 기록을 고쳐도 남는다(결정 85)', () => {
    const { student, me, roadmap } = four();
    const done = finishTerm(me, student, roadmap, '2026-2', Object.fromEntries(SECOND.map((c) => [c, 'A0' as const])))!;
    const s = done.info.student;
    const put = { ...done.roadmap, terms: done.roadmap.terms.map((t) => (t.term === 6 ? { ...t, items: [...t.items, { kind: 'course' as const, code: 'GCH0001', area: 'liberal' as const, status: 'enrolled' as const, season: 'winter' as const }] } : t)) };
    const a = checkRoadmap(s, done.roadmap, cur);
    const b = checkRoadmap(s, put, cur);
    expect(b.projected!.report.total.earned).toBe(a.projected!.report.total.earned + 3);
    expect(b.terms.find((t) => t.term === 6)!.seasonalCredits).toBe(3);
    expect(b.problems.filter((p) => p.term === 6 && p.kind === 'missed')).toEqual([]);
    expect(claimMajors(done.info, s, put, cur, true).roadmap.terms.find((t) => t.term === 6)!.items).toContainEqual(expect.objectContaining({ code: 'GCH0001', season: 'winter' }));
  });
  it('성적표의 계절학기 과목에 표시가 남는다', () => {
    const s = buildStudent(parseTranscript(`${TEXT}\n2024 학년도 여름 계절학기\n선필교\t북미 사회와 문화의 이해\tGCH0001\t3\tA0\n`), PROFILE);
    expect(s.records.find((r) => r.code === 'GCH0001')).toMatchObject({ term: '2024-1', season: 'summer' });
  });
  it('성적을 모두 넣으면 학기를 마치고, 앞으로의 학기는 그대로 둔다', () => {
    const { student, me, roadmap } = four();
    const grades = Object.fromEntries(SECOND.map((c) => [c, 'A0' as Grade]));
    expect(finishTerm(me, student, roadmap, '2026-2', { [SECOND[0]]: 'A0' })).toBeNull();
    const r = finishTerm(me, student, roadmap, '2026-2', grades)!;
    expect(r.info.student.completedTerms).toBe(6);
    expect(r.info.enrolled).toEqual([]);
    expect(r.roadmap.terms.filter((t) => t.term > 6)).toEqual(roadmap.terms.filter((t) => t.term > 6));
    expect(assess(r.info.student, cur).report.total.earned).toBe(assess(student, cur).report.total.earned + 18);
  });
  it('종강한 학기를 안다', () => {
    expect(termEnded({ year: 2026, semester: 2 }, '2026-12-30')).toBe(true);
    expect(termEnded({ year: 2026, semester: 2 }, '2026-12-01')).toBe(false);
    expect(termEnded({ year: 2027, semester: 1 }, '2026-12-30')).toBe(false);
  });
});

describe('아직 짜는 중인 로드맵(D-079): 기록을 고쳐도 남은 학기를 대신 채우지 않는다', () => {
  const ahead = (r: { terms: { term: number; items: { kind: string }[] }[] }, from: number) => r.terms.filter((t) => t.term >= from).flatMap((t) => t.items.filter((i) => i.kind === 'course' || i.kind === 'credits'));
  it('전공으로 세기: 전공 학점은 바뀌고, 비어 있는 학기는 그대로 비어 있다', () => {
    const free = parseTranscript(TEXT.replaceAll('전선\t', '일선\t'));
    const student = settleAreas(cur, buildStudent(free, PROFILE), free);
    const me: MyInfo = { student, enrolled: [], goals: { interests: [] }, readCourses: 0 };
    const blank = blankRoadmap(student, buildInitialRoadmap('me', student, []));
    const r = claimMajors(me, student, blank, cur, true);
    expect(assess(r.info.student, cur).report.slots[0].earned).toBeGreaterThan(assess(student, cur).report.slots[0].earned);
    expect(r.refilled).toBe(false);
    expect(r.roadmap.chosen).toBe(true);
    expect(ahead(r.roadmap, student.completedTerms + 1)).toEqual([]);
  });
  it('학기를 나눠 다닌 학기 수가 달라져도 비어 있고, 마친 학기만 새로 놓인다', () => {
    const { student, me, roadmap } = broken();
    const blank = blankRoadmap(student, roadmap);
    const r = applyRecordFix(me, student, blank, cur, { rows: rowsOf(student), moves: Object.fromEntries(FIRST.map((c) => [c, '2026-1'])), added: [] })!;
    expect(r.info.student.completedTerms).toBeGreaterThan(student.completedTerms);
    expect(r.refilled).toBe(false);
    expect(r.roadmap.terms.find((t) => t.term === r.info.student.completedTerms)!.items.length).toBeGreaterThan(0);
    expect(ahead(r.roadmap, r.info.student.completedTerms + 1).filter((i) => (i as { status?: string }).status === 'planned' || i.kind === 'credits')).toEqual([]);
  });
});

describe('일반선택으로 적힌 내 전공 과목', () => {
  const free = TEXT.replaceAll('전선\t', '일선\t');
  it('성적표에 일반선택으로 적힌 전공 과목을 찾아, 누르면 전공으로 세고 되돌릴 수 있다', () => {
    const student = settleAreas(cur, buildStudent(parseTranscript(free), PROFILE), parseTranscript(free));
    const me: MyInfo = { student, enrolled: [], goals: { interests: [] }, readCourses: 0 };
    const roadmap = buildInitialRoadmap('me', student, []);
    const found = claimable(cur, student).map((c) => c.code);
    expect(found).toEqual(expect.arrayContaining([...FIRST, 'R019007', 'R019003']));
    const major = (s: typeof student) => assess(s, cur).report.slots.map((x) => x.earned);
    const r = claimMajors(me, student, roadmap, cur, true);
    expect(claimable(cur, r.info.student)).toEqual([]);
    expect(major(r.info.student)[0]).toBeGreaterThan(major(student)[0]);
    expect(major(r.info.student)[1]).toBeGreaterThanOrEqual(12);
    // 총 이수 학점은 같고, 이미 들은 전공 과목을 다시 계획하지 않는다
    expect(assess(r.info.student, cur).report.total.earned).toBe(assess(student, cur).report.total.earned);
    const planned = r.roadmap.terms.filter((t) => t.term > 6).flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
    expect(planned.filter((c) => found.includes(c))).toEqual([]);
    const back = claimMajors(r.info, r.info.student, r.roadmap, cur, false);
    expect(major(back.info.student)).toEqual(major(student));
  });
  it('구분 칸이 없는 성적표는 고른 전공의 과목표로 자리를 정한다', () => {
    const bare = parseTranscript(TEXT.replace(/^(전선|선필교)\t/gm, ''));
    const s = settleAreas(cur, buildStudent(bare, PROFILE), bare);
    const area = (code: string) => s.records.find((r) => r.code === code)?.area;
    expect(area('R019007')).toBe('primary');
    expect(area(FIRST[0])).toBe('secondary');
    expect(area('GEN0926')).toBe('liberal');
  });
});
