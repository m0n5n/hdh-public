// 다시 찾아오게 하기(V-3): 시기별 할 일 카드 화면 값, 이번 학기 과목 한 번에 표시, 지난 방문 뒤 바뀐 것, 맞는 비교과 모집,
// 캘린더 파일 미리 알림(VALARM), 방문 기록, 관리자 재방문 통계, 이번 주 할 일이 가는 곳.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { alarmTrigger, buildIcs, DEADLINE_ALARMS, loadCalendar } from '../src/lib/calendar';
import { changesSince } from '../src/lib/inbox';
import { contextOf, loadExCatalog, matchRecruits } from '../src/lib/extracurricular';
import { buildCalendarViewModel, calendarFile, myRecruits, recruitIcsItems } from '../src/features/calendar/viewModel';
import { buildMomentCard, markTermCourses, termCourses } from '../src/features/home/moment';
import { COME_BACK_EVENTS, comeBackTaps, NO_VISITS, returnRates, schoolDataUpdates, showInstallHint, sinceDate, sinceLine, visitOn } from '../src/features/home/comeBack';
import { weeklyDestination } from '../src/features/home/viewModel';
import type { Roadmap } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, song } from './fixtures';
import { sameData } from './baseline';

const cal = loadCalendar();
const catalog = loadExCatalog();
// 6학기(2026-2) 수강 중 3과목, 7학기 계획 2과목(코드는 각 학생 과목표의 실제 과목)
const terms = (codes6: string[], codes7: string[]): Roadmap['terms'] => [
  { term: 6, items: codes6.map((code) => ({ kind: 'course' as const, code, area: 'primary' as const, status: 'enrolled' as const })) },
  { term: 7, items: [...codes7.map((code) => ({ kind: 'course' as const, code, area: 'primary' as const, status: 'planned' as const })), { kind: 'course' as const, code: codes7[0], area: 'primary' as const, status: 'dropped' as const }] },
];
const someCodes = [...cur.catalog.keys()].filter((c) => !c.startsWith('GE') && !c.startsWith('FR')).slice(0, 5);
const roadmap = roadmapFor(kim, terms(someCodes.slice(0, 3), someCodes.slice(3, 5)));
const card = (s: typeof kim, today: string, r: Pick<Roadmap, 'terms'> = roadmap) => buildMomentCard({ student: s, roadmap: r, cur, cal, catalog, today });

describe('시기별 할 일 카드 문장과 근거', () => {
  it.runIf(sameData)('수강신청 주간(2027.2.10, 김상상): 다음 학기 과목 개수 · 과목명·코드·학점 · 복사할 글 · 근거(학사일정 날짜)', () => {
    const v = card(kim, '2027-02-10')!.view;
    expect(v.kind).toBe('registration');
    expect(v.title).toBe('다음 학기에 넣을 과목 2개 정해 뒀어요');
    expect(v.lines).toEqual(['4학년 수강신청 2027.2.16 · 시작까지 6일']);
    expect(v.courses.map((c) => c.code)).toEqual(someCodes.slice(3, 5));
    expect(v.copyText!.split('\n')).toHaveLength(2);
    expect(v.copyText!.split('\n')[0]).toBe(`${cur.catalog.get(someCodes[3])!.name} · ${someCodes[3]} · ${cur.catalog.get(someCodes[3])!.credits}학점`);
    expect(v.action).toEqual({ label: '로드맵에서 고치기', to: 'roadmap' });
    expect(v.basis).toBe('근거: 학부 학사일정 2026~2027학년도 「4학년 수강신청」 2027.2.16');
  });
  it('다음 학기 계획이 없으면 로드맵으로(AN-4: "질문 3개로 계획"을 내려 로드맵의 자동 배치가 대신한다)', () => {
    const v = card(kim, '2027-02-10', { terms: [] })!.view;
    expect(v).toMatchObject({ title: '다음 학기 계획이 아직 없어요', action: { label: '로드맵에서 고치기', to: 'roadmap' }, courses: [], copyText: null });
  });
  it.runIf(sameData)('성적 발표 뒤(2026.12.22, 김상상): 이번 학기 3과목 표시 흐름 + 성적표 붙여넣기, 근거에 "성적 공개일은 학사일정에 없어요"', () => {
    const v = card(kim, '2026-12-22')!.view;
    expect(v).toMatchObject({ kind: 'grades', title: ko.comeBack.moment.grades, lines: ['3학년 2학기 계획 과목 3개를 들었는지 한 번에 표시해요'], action: { to: 'grades-sheet' }, secondary: { to: 'input' }, gradesTerm: 6 });
    expect(v.basis).toBe('근거: 학부 학사일정 2026~2027학년도 「종강」 2026.12.19 · 성적 공개일은 학사일정에 없어 종강 뒤로 봤어요(확인 필요)');
  });
  it('트랙변경 기간(송바름, 2027.1.19): 융합보안학과로 바꾸려면 …(6학기 뒤 1월이라 마지막 기회는 아님, 마지막은 4-1 끝난 7월)', () => {
    const v = card(song, '2027-01-19', roadmapFor(song, terms(someCodes.slice(0, 3), someCodes.slice(3, 5))))!.view;
    expect(v.kind).toBe('track-change');
    expect(v.title).toBe('융합보안학과로 바꾸려면 2027.1.18~1.22에 트랙변경 신청을 해요');
    expect(v.lines).toEqual(['마감까지 3일']);
    expect(v.warn ?? null).toBeNull();
    expect(v.action).toEqual({ label: '트랙 바꾸면? 보기', to: 'change' });
    // AL-5: 맨 위 "지금 할 일" 카드에 합쳐 보일 때의 한 줄(날짜는 할 일 제목에 있어 되풀이하지 않는다)
    expect(v.merged).toBe('융합보안학과로 바꾸는 신청 · 마감까지 3일');
  });
  it('김상상은 같은 날 트랙변경 카드가 아니다(계획 없음)', () => {
    expect(card(kim, '2027-01-19')?.view.kind).not.toBe('track-change');
  });
  it('학기 끝(2026.12.10): 카드 없음(AN-4: 학기 돌아보기를 내림), 학기 시작(2026.9.1): 이번 학기 목표', () => {
    expect(card(kim, '2026-12-10')).toBeNull();
    expect(card(kim, '2026-09-01')!.view).toMatchObject({ kind: 'term-start', title: '이번 학기 목표: 계획한 3과목 끝까지 듣기', lines: ['수강 포기는 2026.9.10까지예요. 그 전에 계획을 다시 봐요'] });
  });
  it.runIf(sameData)('방학·학기 중에 맞는 비교과 모집이 있으면 비교과 카드(김상상: 부족한 역량 글로벌소통·글로벌시민), 근거는 모집 목록 기준일', () => {
    const v = card(kim, '2026-11-30')!.view;
    expect(v.kind).toBe('recruit');
    expect(v.title).toBe('내게 맞는 비교과 모집이 있어요');
    expect(v.action.to).toBe('activities');
    expect(v.basis).toMatch(/^근거: 스마트자기관리시스템 모집 목록\(2026\.11\.26 기준\) 신청 /);
    expect(v.lines[1]).toMatch(/^부족한 역량\(.+\)을 채워요$/);
  });
});

describe('이번 학기 과목 들었어요 / 못 들었어요', () => {
  it('못 들었어요는 접고, 나머지는 수강 중. 다른 학기·이미 접은 과목은 그대로', () => {
    const next = markTermCourses(roadmap, 6, new Set([someCodes[1]]));
    expect(next.terms[0].items.map((i) => (i.kind === 'course' ? i.status : null))).toEqual(['enrolled', 'dropped', 'enrolled']);
    expect(next.terms[1]).toBe(roadmap.terms[1]);
    expect(termCourses(next, 6, cur).map((c) => c.code)).toEqual([someCodes[0], someCodes[2]]);
    // 원래 로드맵은 바뀌지 않는다
    expect(termCourses(roadmap, 6, cur)).toHaveLength(3);
  });
  it('접은 과목은 계획 과목 수에 세지 않는다(7학기: 2과목)', () => {
    expect(termCourses(roadmap, 7, cur)).toHaveLength(2);
  });
});

describe('지난 방문 뒤 바뀐 것', () => {
  const periods = [
    { id: 'track', start: '2027-01-18', end: '2027-01-22' },
    { id: 'reg', start: '2027-02-16', end: '2027-02-16' },
  ];
  const recruits = [
    { id: 'a', start: '2027-01-10', end: '2027-01-30' },
    { id: 'b', start: '2026-12-01', end: '2027-01-12' },
  ];
  it('새로 열린 신청 기간, 7일 안으로 들어온 마감, 갱신된 학교 자료, 새 모집을 센다', () => {
    const c = changesSince({ since: '2027-01-08', today: '2027-01-19', periods, recruits, updates: [{ date: '2027-01-15' }, { date: '2026-12-01' }] });
    expect(c).toEqual({ since: '2027-01-08', opened: 1, closing: 1, updates: 1, recruits: 1 });
    expect(sinceLine(c)).toBe('지난 방문(2027.1.8) 뒤 신청 기간 1개가 열렸어요, 마감이 7일 안으로 다가온 일정 1개, 학교 자료 갱신 1건, 새 비교과 모집 1개');
  });
  it('처음 방문·같은 날·바뀐 게 없으면 null(줄이 보이지 않는다)', () => {
    expect(changesSince({ since: null, today: '2027-01-19', periods, recruits, updates: [] })).toBeNull();
    expect(changesSince({ since: '2027-01-19', today: '2027-01-19', periods, recruits, updates: [] })).toBeNull();
    expect(changesSince({ since: '2027-03-01', today: '2027-03-02', periods, recruits, updates: [] })).toBeNull();
    expect(sinceLine(null)).toBeNull();
  });
  it('업데이트 노트에서 학교 자료(data) 줄의 날짜만', () => {
    expect(schoolDataUpdates({ entries: [{ date: '2026-11-30', kind: 'feature' }, { date: '2026-11-28', kind: 'data' }] })).toEqual([{ date: '2026-11-28' }]);
    expect(schoolDataUpdates().length).toBeGreaterThan(0);
  });
});

describe('방문 기록과 홈 화면에 추가 안내', () => {
  it('다른 날 오면 방문 수를 더하고 앞 방문 날을 기억한다. 같은 날은 그대로', () => {
    const one = visitOn(NO_VISITS, '2026-11-20');
    expect(one).toEqual({ visits: 1, last: '2026-11-20', prev: null, dismissed: null });
    expect(visitOn(one, '2026-11-20')).toBe(one);
    const two = visitOn(one, '2026-11-30');
    expect(two).toEqual({ visits: 2, last: '2026-11-30', prev: '2026-11-20', dismissed: null });
    expect(sinceDate(one)).toBeNull();
    expect(sinceDate(two)).toBe('2026-11-20');
    expect(sinceDate({ ...two, dismissed: '2026-11-20' })).toBeNull();
  });
  it('홈 화면에 추가 안내는 두 번째 방문부터', () => {
    expect(showInstallHint({ visits: 1 })).toBe(false);
    expect(showInstallHint({ visits: 2 })).toBe(true);
  });
  it('홈 화면에 추가 안내를 닫으면 30일 동안 안 보이고, 30일째부터 다시(AF-4)', () => {
    expect(showInstallHint({ visits: 3 }, '2026-12-01', '2026-12-30')).toBe(false);
    expect(showInstallHint({ visits: 3 }, '2026-12-01', '2026-12-31')).toBe(true);
    expect(showInstallHint({ visits: 1 }, '2026-10-01', '2026-12-31')).toBe(false);
    // 예전 저장값 '1'은 닫은 날을 몰라 닫힌 채
    expect(showInstallHint({ visits: 5 }, '1', '2027-06-01')).toBe(false);
  });
});

describe('맞는 비교과 모집', () => {
  it.runIf(sameData)('내 단위와 이어졌거나 부족한 역량을 채우는 모집만, 단위 → 부족 역량 수 → 마감 순', () => {
    const ctx = contextOf(kim, cur, catalog);
    const list = matchRecruits(catalog, ctx, '2026-11-30');
    expect(list.length).toBeGreaterThan(0);
    for (const r of list) expect(r.unit !== null || r.weak.length > 0).toBe(true);
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      const key = (x: typeof a) => [x.unit ? 1 : 0, x.weak.length];
      expect(key(a)[0] > key(b)[0] || (key(a)[0] === key(b)[0] && (key(a)[1] > key(b)[1] || (key(a)[1] === key(b)[1] && a.daysLeft <= b.daysLeft)))).toBe(true);
    }
    // 외국인 유학생 대상은 빠진다
    expect(list.some((r) => /유학생/.test(r.item.name))).toBe(false);
  });
  it('모집 목록 밖 날짜에는 없다', () => {
    expect(myRecruits(kim, cur, catalog, '2027-06-01')).toEqual([]);
  });
});

describe('캘린더 파일 미리 알림(VALARM)', () => {
  it('마감 3일 전·당일 한국 시각 오전 9시 = UTC 0시', () => {
    expect(alarmTrigger('2027-01-22', DEADLINE_ALARMS[0])).toBe('20270119T000000Z');
    expect(alarmTrigger('2027-01-22', DEADLINE_ALARMS[1])).toBe('20270122T000000Z');
    expect(alarmTrigger('2027-03-01', { daysBefore: 0, hour: 7 })).toBe('20270228T220000Z');
  });
  it('알림을 단 일정에만 VALARM 두 개', () => {
    const text = buildIcs(
      [
        { uid: 'a@hdh', start: '2027-01-18', end: '2027-01-22', summary: '트랙변경 신청', alarms: DEADLINE_ALARMS },
        { uid: 'b@hdh', start: '2027-01-12', end: '2027-01-12', summary: '계절학기 종강' },
      ],
      { name: 'HDH', stamp: '2026-11-30' },
    );
    expect(text.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(text).toContain('BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:트랙변경 신청\r\nTRIGGER;VALUE=DATE-TIME:20270119T000000Z\r\nEND:VALARM');
    expect(text.indexOf('END:VALARM')).toBeLessThan(text.indexOf('UID:b@hdh'));
  });
  it('송바름 파일: 트랙변경·수강신청·다전공 신청과 비교과 마감에만 알림, 휴학·복학 같은 일정에는 없음', () => {
    const vm = buildCalendarViewModel({ student: song, cur, cal, today: '2026-11-30' });
    const recruits = recruitIcsItems(myRecruits(song, cur, catalog, '2026-11-30'));
    const all = new Set([...vm.items.map((i) => i.id), ...recruits.map((r) => r.id)]);
    const file = calendarFile(vm, all, '2026-11-30', [], recruits);
    const alarmed = vm.items.filter((i) => ['track-change', 'registration', 'freshman-registration', 'extra-unit'].includes(i.kind)).length + recruits.length;
    expect(file.alarms).toBe(alarmed);
    expect(file.text.match(/BEGIN:VALARM/g)).toHaveLength(alarmed * 2);
    expect(recruits.length).toBeLessThanOrEqual(3);
    expect(recruits.every((r) => r.title.startsWith('[비교과 마감] '))).toBe(true);
    const leave = vm.items.find((i) => i.kind === 'leave-return')!;
    const one = calendarFile(vm, new Set([leave.id]), '2026-11-30');
    expect(one.text).not.toContain('VALARM');
  });
});

describe('관리자 재방문 통계(체험 사용 기록)', () => {
  const at = (d: string) => Date.parse(`${d}T03:00:00Z`);
  const ev = (screen: string, d: string) => ({ name: 'screen_view', screen, at: at(d) });
  it('연 날 뒤 1~7일 안에 같은 화면을 다시 연 날의 비율. 하루만 쓴 화면은 뺀다', () => {
    const rates = returnRates([ev('home', '2026-11-01'), ev('home', '2026-11-01'), ev('home', '2026-11-05'), ev('home', '2026-11-20'), ev('roadmap', '2026-11-01'), ev('roadmap', '2026-11-03'), ev('status', '2026-11-02'), { name: 'search', screen: 'home', at: at('2026-11-02') }]);
    expect(rates).toEqual([
      { screen: 'roadmap', days: 2, returned: 1, percent: 50 },
      { screen: 'home', days: 3, returned: 1, percent: 33 },
    ]);
  });
  it('시기별 카드 종류별·이번 주 할 일·바뀐 것 누른 수', () => {
    const taps = comeBackTaps([
      { name: COME_BACK_EVENTS.moment, screen: 'home', props: { moment: 'registration', action: 'go' }, at: 0 },
      { name: COME_BACK_EVENTS.moment, screen: 'home', props: { moment: 'registration', action: 'copy' }, at: 0 },
      { name: COME_BACK_EVENTS.moment, screen: 'home', props: { moment: 'grades', action: 'go' }, at: 0 },
      { name: COME_BACK_EVENTS.weekly, screen: 'home', props: { kind: 'all' }, at: 0 },
      { name: COME_BACK_EVENTS.since, screen: 'home', props: { action: 'dismiss' }, at: 0 },
      { name: 'screen_view', screen: 'home', at: 0 },
    ]);
    expect(taps).toEqual([
      { kind: 'registration', count: 2 },
      { kind: 'grades', count: 1 },
      { kind: 'since', count: 1 },
      { kind: 'weekly', count: 1 },
    ]);
  });
  it('이벤트 이름은 소문자·밑줄(usage_events 이름 검사와 같은 꼴)', () => {
    for (const n of Object.values(COME_BACK_EVENTS)) expect(n).toMatch(/^[a-z_]+$/);
  });
});

describe('이번 주 할 일을 누르면 가는 곳', () => {
  it('학사일정·자격증은 할 일 › 학사일정 탭, 비교과는 비교과 모집, 나머지는 할 일', () => {
    expect(weeklyDestination('calendar-deadline')).toBe('calendar');
    expect(weeklyDestination('cert-deadline')).toBe('calendar');
    expect(weeklyDestination('recruit-deadline')).toBe('activities');
    expect(weeklyDestination('consult-due')).toBe('todo');
  });
});
