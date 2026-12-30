// 할 일 화면의 목록 하나(AO-2, features/status/todoViewModel.ts): 홈 "지금 할 일"의 전체.
// 앞은 만든 값으로 규칙 하나씩, 뒤는 실제 학사일정으로 날짜를 하루씩 돌려 예전 "곧 마감" 카드의 일정이 빠지거나 두 번 나오지 않는지 본다.
import { describe, expect, it } from 'vitest';
import { buildTodoRows, type TodoListInput, type TodoRow } from '../src/features/status/todoViewModel';
import { buildInboxView, freshmanTodos, type HomeTodo, type InboxRow } from '../src/features/home/viewModel';
import { buildCalendarViewModel, myRecruits, plannedChangeTodo, recruitsToTell, type CalendarItemView } from '../src/features/calendar/viewModel';
import { buildMomentCard } from '../src/features/home/moment';
import { loadExCatalog } from '../src/lib/extracurricular';
import { loadCalendar, nextPeriod } from '../src/lib/calendar';
import { draftPlan } from '../src/lib/roadmap';
import type { Student } from '../src/lib/curriculum/schema';
import { cur, kim, lee, oh, roadmapFor, song } from './fixtures';

const event = (id: string, kind: CalendarItemView['kind'], title: string, start: string, end: string, left: string, more: Partial<CalendarItemView> = {}): CalendarItemView => ({ id, kind, title, period: '', left, ongoing: false, soon: true, urgent: false, info: false, month: '', mine: { text: '', to: 'change', topic: null, cta: '', courses: [] }, source: '', start, end, planned: false, ...more });
const change = event('2027-01-18|트랙변경 신청', 'track-change', '트랙변경 신청', '2027-01-18', '2027-01-22', '시작까지 19일', { planned: true });
const extra = event('2027-01-18|다전공 신청', 'extra-unit', '다전공 신청', '2027-01-18', '2027-01-22', '시작까지 19일');
const inboxRow = (id: string, kind: InboxRow['kind'], title: string, date: string, daysLeft: number): InboxRow => ({ id, kind, kindLabel: '', title, when: '', date, to: 'activities', unread: true, urgent: daysLeft <= 2, deadline: true, daysLeft, daysToStart: null });
const inbox = (...rows: InboxRow[]): TodoListInput['inbox'] => ({ ...buildInboxView({ today: '2026-12-30', calendar: [], certs: [], recruits: [], consult: [], notices: [], navWarnings: [], phase: null }, []), rows });
const todo = (id: string, to: HomeTodo['to'], more: Partial<HomeTodo> = {}): HomeTodo => ({ id, title: id, reason: `${id} 까닭`, to, urgent: false, ...more });
const rowsOf = (more: Partial<TodoListInput>): TodoRow[] => buildTodoRows({ today: '2026-12-30', inbox: inbox(), todos: [], calendar: [], consult: [], recruit: null, moment: null, ...more });
const planned = todo(`planned-change|${change.id}`, 'change', { due: change.end });

describe('할 일 목록의 규칙', () => {
  it('바꾸기 계획의 할 일에 그 일정의 남은 날과 읽음을 합친다. 날짜 없는 할 일보다 앞', () => {
    const rows = rowsOf({ calendar: [change], inbox: inbox(inboxRow(`calendar-deadline|${change.id}`, 'calendar-deadline', change.title, change.end, 23)), todos: [todo('slots', 'roadmap'), planned] });
    expect(rows.map((r) => [r.id, r.when, r.go, r.readIds])).toEqual([
      [`todo:${planned.id}`, '시작까지 19일', 'change', [`calendar-deadline|${change.id}`]],
      ['todo:slots', null, 'roadmap', []],
    ]);
  });
  it('같은 날 끝나고 같은 화면으로 가도 다른 일정이면 지우지 않는다(트랙변경 · 다전공)', () => {
    expect(rowsOf({ calendar: [change, extra], todos: [planned] }).map((r) => r.title)).toEqual(['다전공 신청', planned.title]);
    const moment = { view: { kind: 'track-change' as const, row: '트랙변경 줄', warn: null }, eventId: change.id };
    expect(rowsOf({ calendar: [change, extra], moment }).map((r) => r.title)).toEqual(['트랙변경 줄', '다전공 신청']);
    // 같은 일정의 할 일이 있으면 시기별 줄은 넣지 않는다
    expect(rowsOf({ calendar: [change], todos: [planned], moment }).map((r) => r.id)).toEqual([`todo:${planned.id}`]);
  });
  it('날짜가 있는 것은 종류와 상관없이 마감이 가까운 순: 오늘 마감인 할 일이 사흘 뒤 접수보다 먼저', () => {
    const rows = rowsOf({
      today: '2027-01-22',
      calendar: [{ ...change, left: '오늘 마감', urgent: true }],
      inbox: inbox(inboxRow('cert-deadline|a', 'cert-deadline', '자격증 접수', '2027-01-29', 7)),
      todos: [todo('one-year', 'navigate', { urgent: true }), todo('kmooc', 'roadmap', { due: '2027-01-24', urgent: true }), todo('slots', 'roadmap'), planned],
    });
    expect(rows.map((r) => r.title)).toEqual([planned.title, 'kmooc', '자격증 접수', 'one-year', 'slots']);
    expect(rows[0]).toMatchObject({ when: '오늘 마감', urgent: true });
  });
  it('내게 맞는 모집은 이름이 보이는 한 줄. 같은 날 마감을 묶은 "외 n건"에는 넣지 않는다', () => {
    const rows = rowsOf({
      inbox: inbox(inboxRow('recruit-deadline|1', 'recruit-deadline', '북리뷰', '2026-12-31', 1), inboxRow('recruit-deadline|2', 'recruit-deadline', 'ESG 캠페인', '2026-12-31', 1)),
      recruit: { id: '2', name: 'ESG 캠페인', daysLeft: 1 },
    });
    expect(rows.map((r) => [r.title, r.go, r.readIds])).toEqual([
      ['ESG 캠페인', 'activities', ['recruit-deadline|2']],
      ['북리뷰', 'activities', ['recruit-deadline|1']],
    ]);
  });
  it('이름이 같은 모집도 번호로 가른다', () => {
    const rows = rowsOf({
      inbox: inbox(inboxRow('recruit-deadline|1', 'recruit-deadline', '독서클럽', '2026-12-30', 0), inboxRow('recruit-deadline|2', 'recruit-deadline', '독서클럽', '2026-12-31', 1)),
      recruit: { id: '2', name: '독서클럽', daysLeft: 1 },
    });
    expect(rows.map((r) => r.readIds)).toEqual([['recruit-deadline|1'], ['recruit-deadline|2']]);
  });
  it('알림함에 없는 모집(입학 전 학생)은 넣지 않는다. 알림함이 5개에서 잘린 때는 넣는다', () => {
    const recruit = { id: '9', name: '서포터즈', daysLeft: 12 };
    expect(rowsOf({ recruit })).toEqual([]);
    const five = [1, 2, 3, 4, 5].map((n) => inboxRow(`recruit-deadline|${n}`, 'recruit-deadline', `모집 ${n}`, `2027-01-0${n}`, n + 1));
    expect(rowsOf({ recruit, inbox: inbox(...five) }).map((r) => r.title)).toEqual(['모집 1', '모집 2', '모집 3', '모집 4', '모집 5', '서포터즈']);
  });
  it('같은 날 마감이어도 이미 열린 접수와 아직 안 열린 접수는 묶지 않는다', () => {
    const cert = (id: string, title: string, daysToStart: number | null): InboxRow => ({ ...inboxRow(`cert-deadline|${id}`, 'cert-deadline', title, '2027-01-04', 5), daysToStart });
    const rows = rowsOf({ inbox: inbox(cert('a', '보험중개사', 1), cert('b', '투자자산운용사', null), cert('c', '재무설계사', null)) });
    expect(rows.map((r) => [r.title, r.readIds.length])).toEqual([
      ['보험중개사', 1],
      ['투자자산운용사 외 1건', 2],
    ]);
    expect(rows[0].when).not.toBe(rows[1].when);
  });
  it('마감이 30일 안인 할 일은 급하지 않아도 마감 순(K-MOOC 제출이 다음 달 트랙변경보다 먼저), 더 먼 마감은 원래 순서', () => {
    const rows = rowsOf({ today: '2026-12-22', calendar: [change], todos: [planned, todo('slots', 'roadmap'), todo('kmooc', 'roadmap', { due: '2026-12-31' }), todo('kmooc-far', 'roadmap', { due: '2027-06-30' })] });
    expect(rows.map((r) => r.title)).toEqual(['kmooc', planned.title, 'slots', 'kmooc-far']);
  });
  it('30일보다 먼 할 일도 더 늦은 마감 줄보다는 먼저 나온다(31일 남은 상담 할 일, 40일 남은 접수)', () => {
    const consult = [{ noteId: 'n', decisionId: 'd', due: '2027-01-30' }];
    const cert = inboxRow('cert-deadline|a', 'cert-deadline', '자격증 접수', '2027-02-08', 40);
    const at = (today: string) => rowsOf({ today, consult, inbox: inbox(cert), todos: [todo('slots', 'roadmap'), todo('consult-n-d', 'roadmap')] }).map((r) => r.title);
    expect(at('2026-12-30')).toEqual(['consult-n-d', '자격증 접수', 'slots']);
    expect(at('2026-12-31')).toEqual(['consult-n-d', '자격증 접수', 'slots']);
  });
  it('상담에서 정한 할 일도 마감 순이고 누르면 그 알림을 읽음으로. 지난 것은 맨 앞에 남는다', () => {
    const consult = [{ noteId: 'n1', decisionId: 'd1', due: '2027-01-19' }, { noteId: 'n1', decisionId: 'd2', due: '2027-01-10' }, { noteId: 'n1', decisionId: 'd3', due: null }];
    const rows = rowsOf({ today: '2027-01-19', calendar: [{ ...change, planned: false }], consult, todos: [todo('consult-n1-d3', 'roadmap'), todo('consult-n1-d1', 'roadmap', { urgent: true }), todo('consult-n1-d2', 'roadmap', { urgent: true })], inbox: inbox(inboxRow('consult-due|n1|d1', 'consult-due', '서류 제출', '2027-01-19', 0)) });
    expect(rows.map((r) => [r.title, r.readIds])).toEqual([
      ['consult-n1-d2', []],
      ['consult-n1-d1', ['consult-due|n1|d1']],
      ['트랙변경 신청', []],
      ['consult-n1-d3', []],
    ]);
  });
  it('이 화면으로 다시 오는 할 일(다음 학기 전공필수 고르기)은 로드맵으로 보낸다. 까닭을 함께 보인다', () => {
    const [row] = rowsOf({ todos: [todo('req', 'todo')] });
    expect([row.go, row.sub]).toEqual(['roadmap', 'req 까닭']);
  });
  it('할 일이 없으면 빈 목록', () => expect(rowsOf({})).toEqual([]));
});

describe('실제 학사일정(haksa-2026-2027.json)', () => {
  const cal = loadCalendar();
  const catalog = loadExCatalog();
  /** 화면(Status.tsx TodoDetail)과 같은 방법으로 값을 모은다. 할 일은 학사일정과 이어진 것만 */
  const at = (student: Student, today: string) => {
    const roadmap = roadmapFor(student, draftPlan(student, cur).terms);
    const calendar = buildCalendarViewModel({ student, cur, cal, today, roadmap }).items;
    const card = buildMomentCard({ student, roadmap, cur, cal, catalog, today });
    const recruits = recruitsToTell(myRecruits(student, cur, catalog, today));
    const recruit = card?.moment.kind === 'recruit' ? { id: recruits[0].item.no, name: recruits[0].item.name, daysLeft: card.moment.daysToEnd } : null;
    const plan = plannedChangeTodo(student, cur, cal, today);
    const todos = freshmanTodos({ completedTerms: student.completedTerms, trackSelect: nextPeriod(cal, 'track-select', today), today, todos: plan ? [todo(plan.id, 'change', { title: plan.title, due: plan.due })] : [] });
    const box = buildInboxView({ today, calendar: calendar.filter((i) => !i.info).map((i) => ({ id: i.id, title: i.title, start: i.start, end: i.end, to: i.mine.to })), certs: [], recruits: recruits.map(({ item }) => ({ id: item.no, title: item.name, start: item.applyPeriod.from, end: item.applyPeriod.to })), consult: [], notices: [], navWarnings: [], phase: null }, []);
    const moment = card && card.moment.kind !== 'recruit' ? { view: card.view, eventId: `${card.moment.basis.start}|${card.moment.basis.name}` } : null;
    return { rows: buildTodoRows({ today, inbox: box, todos, calendar, consult: [], recruit, moment }), inbox: box, soon: calendar.filter((i) => i.soon && !i.info) };
  };
  it('김상상 2027.2.16(4학년 수강신청 날): 맨 앞 한 줄에 일정 이름과 남은 날, 누르면 읽음', () => {
    const [row] = at(kim, '2027-02-16').rows;
    expect(row).toMatchObject({ kind: 'moment', when: '4학년 수강신청 · 오늘 마감', urgent: true, go: null, readIds: ['calendar-deadline|2027-02-16|4학년 수강신청'] });
    // 2주 전(곧 마감 전)에도 언제인지 적는다
    expect(at(kim, '2027-02-02').rows[0].when).toBe('4학년 수강신청 · 시작까지 14일');
  });
  it('이새로이 2026.11.16: 트랙선택 마감은 트랙 고르기 할 일 한 줄에만', () => {
    const rows = at(lee, '2026-11-16').rows.filter((r) => /트랙 ?선택/.test(r.title));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'todo:cond', when: '마감까지 4일' });
    expect(rows[0].readIds).toHaveLength(1);
  });
  it('2026.9.1 ~ 2027.8.31 하루씩: 곧 마감인 신청 일정과 비교과 모집이 모두 정확히 한 줄에 있고, 일정은 남은 날이 보인다', () => {
    let seen = 0;
    let recruitSeen = 0;
    for (const student of [kim, lee, oh, song])
      for (let d = Date.UTC(2026, 8, 1); d <= Date.UTC(2027, 7, 31); d += 86_400_000) {
        const today = new Date(d).toISOString().slice(0, 10);
        const { rows, soon, inbox: box } = at(student, today);
        expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
        for (const x of soon) {
          const id = `calendar-deadline|${x.id}`;
          // 알림함에 있으면 읽음 id로, 아직 없으면(바꾸기 계획의 30일 전) 남은 날로 찾는다
          const hit = box.rows.some((r) => r.id === id) ? rows.filter((r) => r.readIds.includes(id)) : rows.filter((r) => r.id === `due:${x.id}` || r.id === `todo:planned-change|${x.id}`);
          expect(hit, `${student.name} ${today} ${x.title}`).toHaveLength(1);
          expect(hit[0].when, `${student.name} ${today} ${x.title}`).toContain(x.left);
          seen += 1;
        }
        // 비교과 모집 마감도 묶인 것까지 정확히 한 줄에
        for (const r of box.rows.filter((x) => x.kind === 'recruit-deadline')) {
          expect(rows.filter((x) => x.readIds.includes(r.id)), `${student.name} ${today} ${r.title}`).toHaveLength(1);
          recruitSeen += 1;
        }
      }
    expect(seen).toBeGreaterThan(100);
    expect(recruitSeen).toBeGreaterThan(20);
  });
});
