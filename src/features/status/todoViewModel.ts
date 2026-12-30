// 할 일 화면(/todo)의 목록 하나(AO-2): 홈 "지금 할 일"의 전체. 시기별 할 일 → 날짜가 있는 것(마감이 가까운 순) → 나머지 할 일(급한 것 먼저).
// 같은 일은 한 번만: 이름이나 날짜가 아니라 id(일정 · 모집 번호 · 상담 기록)로 맞춘다. 시기별 할 일 · 할 일이 이미 말하는 일정은 그 줄에 남은 날과 읽음을 합친다.
// 이번 학기 체크는 목록 아래 접힌 칸에 있어 넣지 않는다.
import { MOMENT_ROW, RECRUIT_ROW, soonRows, weeklyDestination, type HomeTodo, type InboxRow, type InboxView, type NowRecruit } from '../home/viewModel';
import type { MomentCardView } from '../home/moment';
import type { CalendarItemView } from '../calendar/viewModel';
import type { Destination } from '../demo/screens';
import { INBOX_PER_KIND, inboxDayDiff } from '../../lib/inbox';
import type { ConsultTodo } from '../../lib/consult';
import { ko } from '../../content/ko';

export interface TodoRow {
  id: string;
  kind: 'moment' | 'due' | 'todo';
  title: string;
  /** 할 일의 까닭 한 줄. 마감 줄은 없다 */
  sub: string | null;
  /** "마감까지 3일", "시작까지 19일". 날짜가 없으면 null */
  when: string | null;
  /** 놓치면 안 되는 한 줄(시기별 할 일만) */
  warn: string | null;
  urgent: boolean;
  /** 누르면 가는 곳. 시기별 할 일은 홈과 같은 시트를 열어 null */
  go: Destination | null;
  /** 누르면 읽음으로 할 알림 */
  readIds: string[];
}

export interface TodoListInput {
  today: string;
  inbox: InboxView;
  /** 홈의 할 일 전체(목표 준비 줄까지) */
  todos: readonly HomeTodo[];
  /** 학생에게 해당하는 학사일정(학사일정 탭과 같은 값). 이 가운데 곧 마감인 신청 일정이 빠짐없이 목록에 나온다 */
  calendar: readonly CalendarItemView[];
  /** 상담에서 정한 할 일(todos에도 있다). 마감일과 알림을 잇는 데만 쓴다 */
  consult: readonly Pick<ConsultTodo, 'noteId' | 'decisionId' | 'due'>[];
  /** 홈이 고른 내게 맞는 모집과 그 번호 */
  recruit: (NowRecruit & { id: string }) | null;
  /** 홈의 시기별 할 일과 그 근거 일정의 id. 비교과 모집은 recruit로 받는다 */
  moment: { view: Pick<MomentCardView, 'kind' | 'row' | 'warn'>; eventId: string } | null;
}

/** 트랙 고르기 할 일의 id(home/viewModel.ts freshmanTodos) */
const TRACK_SELECT_TODO = 'cond';
/** 할 일의 마감이 이 날 안이면(지난 것도) 마감 순에 넣는다. 더 먼 것(반년 뒤 K-MOOC 제출 등)은 목록의 다른 마감보다 늦지 않을 때만 넣고(같은 날이면 나란히), 아니면 날짜 없는 할 일과 함께 원래 순서대로 */
const DATED_DAYS = 30;

export function buildTodoRows({ today, inbox, todos, calendar, consult, recruit, moment }: TodoListInput): TodoRow[] {
  const events = calendar.filter((x) => x.soon && !x.info);
  const left = (date: string) => inboxDayDiff(today, date);
  const inboxIds = new Set(inbox.rows.map((r) => r.id));
  const known = (id: string) => (inboxIds.has(id) ? [id] : []);
  const readIds = (x: CalendarItemView | undefined) => (x ? known(`calendar-deadline|${x.id}`) : []);
  /** 할 일이 말하는 학사일정: 바꾸기 계획의 트랙변경 신청(plannedChangeTodo의 id), 1학년의 트랙 고르기 */
  const eventOf = (t: HomeTodo) => events.find((x) => t.id === `planned-change|${x.id}` || (t.id === TRACK_SELECT_TODO && x.kind === 'track-select'));

  const said = new Set<string>();
  const todoRows = todos.map((t) => {
    const event = eventOf(t);
    if (event) said.add(event.id);
    // 상담 할 일의 id(consult/viewModel.ts consultTodoViews)
    const note = consult.find((c) => t.id === `consult-${c.noteId}-${c.decisionId}`);
    const due = event?.end ?? note?.due ?? t.due;
    const row: TodoRow = {
      id: `todo:${t.id}`,
      kind: 'todo',
      title: t.title,
      sub: t.reason,
      when: event?.left ?? t.when ?? null,
      warn: null,
      urgent: t.urgent || !!event?.urgent,
      // 이 화면으로 오는 할 일(다음 학기 전공필수 고르기)은 고르는 곳인 로드맵으로
      go: t.to === 'todo' ? 'roadmap' : t.to,
      readIds: note ? known(`consult-due|${note.noteId}|${note.decisionId}`) : readIds(event),
    };
    return { days: due ? left(due) : null, row };
  });

  // 같은 일정의 할 일이 목록에 있으면 시기별 줄은 넣지 않는다(홈은 그 할 일 안에 합친다)
  const lead: TodoRow[] = [];
  if (moment && !said.has(moment.eventId)) {
    // 수강신청 줄은 2주 전부터 나와, 아직 곧 마감이 아닌 일정에서도 찾는다
    const event = calendar.find((x) => x.id === moment.eventId);
    if (event) said.add(event.id);
    const { view } = moment;
    // 수강신청 줄의 제목은 담을 과목 수라 일정 이름을 함께 적는다
    const when = event ? (view.kind === 'registration' ? ko.todoScreen.eventWhen(event.title, event.left) : event.left) : null;
    lead.push({ id: MOMENT_ROW, kind: 'moment', title: view.row, sub: null, when, warn: view.warn, urgent: !!event?.urgent, go: null, readIds: readIds(event) });
  }

  const due = (days: number, row: Pick<TodoRow, 'id' | 'title' | 'when' | 'urgent' | 'go' | 'readIds'>) => ({ days, row: { ...row, kind: 'due', sub: null, warn: null } satisfies TodoRow });
  const calendarRows = events
    .filter((x) => !said.has(x.id))
    .map((x) => due(left(x.end), { id: `due:${x.id}`, title: x.title, when: x.left, urgent: x.urgent, go: weeklyDestination('calendar-deadline'), readIds: readIds(x) }));
  // 내게 맞는 모집은 이름이 보이게 따로 한 줄. 같은 날 마감을 묶은 "외 n건"에는 넣지 않는다.
  // 알림함에 없으면 알리지 않기로 한 모집(입학 전 학생)이라 넣지 않는다. 다만 알림함이 종류마다 5개에서 잘린 때는 넣는다
  const recruitDue = inbox.rows.filter((r) => r.kind === 'recruit-deadline');
  const told = recruit && recruitDue.find((r) => r.id === `recruit-deadline|${recruit.id}`);
  const recruitRows = recruit && (told || recruitDue.length >= INBOX_PER_KIND) ? [due(recruit.daysLeft, { id: RECRUIT_ROW, title: recruit.name, when: ko.hub.dday(null, recruit.daysLeft), urgent: recruit.daysLeft <= 2, go: 'activities', readIds: told ? [told.id] : [] })] : [];
  // 자격증 접수 · 비교과 모집(알림함과 같은 7일 안). 같은 날 마감은 한 줄로 묶되, 이미 열린 것과 아직 안 열린 것은 묶지 않는다
  const byStart = new Map<number | null, InboxRow[]>();
  for (const r of inbox.rows) if (r.kind !== 'calendar-deadline' && r !== told) byStart.set(r.daysToStart, [...(byStart.get(r.daysToStart) ?? []), r]);
  const otherRows = [...byStart.values()].flatMap((rows) =>
    soonRows({ ...inbox, rows }, Number.POSITIVE_INFINITY).map((r) => due(r.daysLeft ?? 0, { id: `due:${r.id}`, title: r.title, when: r.dday, urgent: r.urgent, go: r.go, readIds: r.ids })),
  );

  const deadlines = [...calendarRows, ...recruitRows, ...otherRows];
  const until = Math.max(DATED_DAYS, ...deadlines.map((x) => x.days));
  const near = (x: { days: number | null }) => x.days !== null && x.days <= until;
  const all: { days: number | null; row: TodoRow }[] = [...deadlines, ...todoRows];
  const dated = all.filter(near).sort((a, b) => a.days! - b.days!);
  const rest = all.filter((x) => !near(x)).sort((a, b) => Number(b.row.urgent) - Number(a.row.urgent));
  return [...lead, ...[...dated, ...rest].map((x) => x.row)];
}
