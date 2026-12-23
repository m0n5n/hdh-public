// 공지 모아 보기: 분류 규칙(scripts/notices/import-csv.mts), 마감 해석·정렬(lib/notices), 화면 값(features/notices/viewModel).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { build, classifyNotice, decode, noticesText, type NoticeInput } from '../scripts/notices/import-csv.mjs';
import { arrangeNotices, daysBetween, deadlineOf, loadNotices, recentNotices, viewNotice, type Notice } from '../src/lib/notices';
import { buildNoticeSummary, buildNoticesViewModel, relatedTerms } from '../src/features/notices/viewModel';
import { ko } from '../src/content/ko';
import { cur, kim, park } from './fixtures';

const DIR = join(__dirname, '../data-sources/school/공지사항');
const CSV = join(DIR, '공지_현장실습_IPP_추천채용_교환학생_2026-11-26.csv');
const RAW = ['hdh_hansung_notices_20261126.json', 'hdh_career_recommend_20261126.json'].flatMap((f) => JSON.parse(readFileSync(join(DIR, '원자료', f), 'utf8')));

const input = (title: string, boardCategory: string | null, board = '한성대 공지사항(한성공지)', department = ''): NoticeInput => ({ title, boardCategory, board, department });

describe('분류 규칙(data-sources/school/공지사항/README.md)', () => {
  it('README의 규칙 순서대로 분류한다', () => {
    expect(classifyNotice(input('[지원추천] 에스팀 8주 인턴(~11/29)', null, '대학일자리플러스센터 교내 추천채용'))).toBe('추천채용');
    expect(classifyNotice(input('11월 4주 강소 및 교내 추천 채용 리스트', '강소기업채용'))).toBe('추천채용');
    expect(classifyNotice(input('2026 일학습병행 참여 학습근로자 모집', '한성공지'))).toBe('IPP');
    // 현장실습 분류여도 제목에 일학습병행이 있으면 IPP
    expect(classifyNotice(input('일학습병행 현장실습 설명회', '현장실습'))).toBe('IPP');
    expect(classifyNotice(input('2027년 <비상교육> 현장실습 모집(~11/15)', '현장실습'))).toBe('현장실습');
    expect(classifyNotice(input('2027-1학기 교환학생 선발 안내', '국제'))).toBe('교환학생');
    expect(classifyNotice(input('교환학생 장학금 안내', '교외장학금'))).toBe('교환학생');
    expect(classifyNotice(input('2026 국제교류 프로그램 설명회 개최', '국제'))).toBe('교환학생');
    expect(classifyNotice(input('[KOICA] 프로젝트 봉사단 단원 모집', null))).toBe('해외연수');
    expect(classifyNotice(input('KF글로벌 챌린저 해외인턴십 프로그램 모집안내', null))).toBe('해외연수');
    expect(classifyNotice(input('2027 동계 단기 어학연수 모집', '국제'))).toBe('해외연수');
    expect(classifyNotice(input('2026-2 글로벌버디 모집', '국제'))).toBe('기타');
    expect(classifyNotice(input('2026 학위수여식 안내', '한성공지'))).toBeNull();
  });

  it('저장소의 공지 CSV 174건은 원자료의 게시판 분류로 규칙을 돌린 값과 모두 같고, 다시 바꾸면 notices.json과 같다', () => {
    const { notices, warnings } = build(decode(readFileSync(CSV)), RAW);
    expect(warnings).toEqual([]);
    expect(notices).toHaveLength(174);
    expect(noticesText(notices, '공지_현장실습_IPP_추천채용_교환학생_2026-11-26.csv')).toBe(readFileSync(join(__dirname, '../src/data/notices/notices.json'), 'utf8'));
  });

  it('CSV 칸이 틀리면 줄 번호와 함께 알려 준다', () => {
    const head = '분류,세부,제목,부서,기업기관,게시일,마감일,마감_제목표기,URL,출처게시판,확인일';
    expect(() => build(`${head}\n채용,,제목,부서,,2026-11-01,,,https://a.kr/1,한성대 공지사항,2026-11-26`)).toThrow('2번째 줄: 분류는');
    expect(() => build(`${head}\n현장실습,,제목,부서,,2026.11.01,,,https://a.kr/1,한성대 공지사항,2026-11-26`)).toThrow('게시일은 YYYY-MM-DD');
  });
});

const notice = (p: Partial<Notice>): Notice => ({
  id: p.id ?? 'n',
  category: '현장실습',
  detail: '',
  title: '공지',
  department: '현장실습지원센터',
  organization: null,
  postedAt: '2026-11-20',
  deadline: null,
  deadlineInTitle: null,
  url: 'https://hansung.ac.kr/x',
  board: '한성대 공지사항(한성공지)',
  checkedAt: '2026-11-26',
  ...p,
});

describe('마감 해석(lib/notices)', () => {
  it('마감일이 있으면 그 날짜, 없으면 제목의 월/일을 게시일 연도로 보고 게시월보다 앞선 달이면 다음 해', () => {
    expect(deadlineOf(notice({ deadline: '2026-12-05', deadlineInTitle: '11/30' }))).toEqual({ kind: 'date', date: '2026-12-05', fromTitle: false });
    expect(deadlineOf(notice({ postedAt: '2026-11-12', deadlineInTitle: '11/30' }))).toEqual({ kind: 'date', date: '2026-11-30', fromTitle: true });
    expect(deadlineOf(notice({ postedAt: '2026-11-12', deadlineInTitle: '11/08' }))).toEqual({ kind: 'date', date: '2026-11-08', fromTitle: true });
    expect(deadlineOf(notice({ postedAt: '2026-12-20', deadlineInTitle: '1/9' }))).toEqual({ kind: 'date', date: '2027-01-09', fromTitle: true });
    // 같은 달의 앞 날짜는 같은 해(이미 지난 마감)
    expect(deadlineOf(notice({ postedAt: '2026-11-25', deadlineInTitle: '11/17' }))).toEqual({ kind: 'date', date: '2026-11-17', fromTitle: true });
    expect(deadlineOf(notice({ deadlineInTitle: '채용시' }))).toEqual({ kind: 'until-filled' });
    expect(deadlineOf(notice({}))).toEqual({ kind: 'none' });
  });

  it('날 수는 달력 날짜로 센다', () => {
    expect(daysBetween('2026-11-26', '2026-11-26')).toBe(0);
    expect(daysBetween('2026-11-26', '2026-12-01')).toBe(5);
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2026-11-26', '2026-11-20')).toBe(-6);
  });

  const list = [
    notice({ id: 'late', deadlineInTitle: '12/20' }),
    notice({ id: 'soon', deadlineInTitle: '11/28' }),
    notice({ id: 'past', deadlineInTitle: '11/21' }),
    notice({ id: 'none-old', postedAt: '2026-11-01' }),
    notice({ id: 'none-new', postedAt: '2026-11-24' }),
    notice({ id: 'mine', title: '빅데이터 분석 인턴', deadlineInTitle: '12/31' }),
    notice({ id: 'abroad', category: '교환학생', deadlineInTitle: '11/27' }),
  ];

  it('내 트랙 관련 먼저, 그다음 마감 전(임박 순) → 마감 모름(최근 게시 순) → 마감 지남', () => {
    const ids = arrangeNotices(list, { today: '2026-11-26', terms: ['빅데이터'] }).map((v) => v.notice.id);
    expect(ids).toEqual(['mine', 'abroad', 'soon', 'late', 'none-new', 'none-old', 'past']);
    expect(arrangeNotices(list, { today: '2026-11-26', includeClosed: false, categories: ['현장실습'] }).map((v) => v.notice.id)).toEqual(['soon', 'late', 'mine', 'none-new', 'none-old']);
  });

  it('오래된 공지는 처음에 3건만, 나머지는 단추로 편다. 마감 전 공지가 없으면 학교 게시판으로 안내한다', () => {
    const old = Array.from({ length: 5 }, (_, i) => notice({ id: `old-${i}`, title: `지난 안내 ${i}`, postedAt: '2026-09-01' }));
    const opts = { today: '2027-01-11', terms: [], filter: 'all' as const, includeClosed: false, isDept: false };
    const shut = buildNoticesViewModel({ asOf: '2026-11-26', sources: [], notices: old }, opts);
    expect(shut.items).toHaveLength(3);
    expect([shut.staleTitle, shut.staleMore]).toEqual(['올라온 지 오래된 공지 5건', '2건 더 보기']);
    expect(shut.askBoard).toBe('새 공지는 학교 게시판에서 바로 확인해요');
    const all = buildNoticesViewModel({ asOf: '2026-11-26', sources: [], notices: old }, { ...opts, staleAll: true });
    expect([all.items.length, all.staleMore]).toEqual([5, null]);
  });
  it('마감을 모르는 공지는 45일이 지나면 "지난 공지일 수 있음": 내 트랙 관련이어도 아래로, 마감 전 개수에서 뺀다', () => {
    const old = notice({ id: 'old-mine', title: '빅데이터 설명회', postedAt: '2026-04-15' });
    // 2026-11-01 게시 → 45일째 12-16은 아직 최근, 46일째 12-17부터 오래된 공지
    expect(viewNotice(list[3], '2026-12-16').state).toBe('unknown');
    expect(viewNotice(list[3], '2026-12-17').state).toBe('stale');
    const ids = arrangeNotices([old, ...list], { today: '2026-11-26', terms: ['빅데이터'] }).map((v) => v.notice.id);
    expect(ids).toEqual(['mine', 'abroad', 'soon', 'late', 'none-new', 'none-old', 'old-mine', 'past']);
    const vm = buildNoticesViewModel({ asOf: '2026-11-26', sources: [], notices: [old, list[4]] }, { today: '2026-11-26', terms: ['빅데이터'], filter: 'all', includeClosed: false, isDept: false });
    expect(vm.headline).toBe('마감 전 공지 1건이에요');
    expect(vm.items.map((i) => [i.id, i.stale])).toEqual([['none-new', false], ['old-mine', true]]);
    expect(vm.staleTitle).toBe('올라온 지 오래된 공지 1건');
    expect(vm.items[1].deadlineText).toBe('마감 표기 없음');
  });

  it('최근 7일(오늘 포함) 새 공지: 마감이 지난 것과 다른 분류는 빼고 센다', () => {
    const recent = recentNotices(list, { today: '2026-11-26', days: 7, categories: ['현장실습'] }).map((n) => n.id);
    // 게시 2026-11-20 ~ 26: late, soon, mine, none-new. past는 마감 지남, none-old는 오래됨, abroad는 교환학생
    expect(recent).toEqual(['late', 'soon', 'none-new', 'mine']);
    // 2026-11-27부터는 11-20 게시가 7일을 넘는다
    expect(recentNotices(list, { today: '2026-11-27', days: 7, categories: ['현장실습'] }).map((n) => n.id)).toEqual(['none-new']);
  });
});

describe('공지 화면 값', () => {
  const data = { asOf: '2026-11-26', sources: [{ label: '한성대 공지사항', url: 'https://hansung.ac.kr/hansung/6172/subview.do' }], notices: [notice({ id: 'a', deadlineInTitle: '11/28', organization: '비상교육' }), notice({ id: 'b', deadlineInTitle: '11/21' }), notice({ id: 'c', category: '추천채용', deadlineInTitle: '채용시' }), notice({ id: 'd', postedAt: '2026-12-20', deadlineInTitle: '1/9' })] };

  it('한 줄 결론, 분류 칩(마감 전 개수), 마감 문장, 기준일', () => {
    const vm = buildNoticesViewModel(data, { today: '2026-11-26', terms: [], filter: 'all', includeClosed: false, isDept: false });
    // 마감 전: a(2일 남음), d(2027-01-09). 마감 모름: c. 마감 지남 b는 숨김
    expect(vm.headline).toBe('마감 전 공지 3건, 그 가운데 7일 안에 마감 1건이에요');
    // 학사(계절학기 · K-MOOC · 학점교류)는 모은 공지가 없어도 칩이 있다(AF-5)
    expect(vm.chips.map((c) => [c.id, c.count])).toEqual([['all', 3], ['현장실습', 2], ['추천채용', 1], ['학사', 0]]);
    expect(vm.items.map((i) => [i.id, i.deadlineText, i.soon])).toEqual([
      ['a', '11월 28일 마감(제목 기준) · 마감까지 2일', true],
      ['d', '2027년 1월 9일 마감(제목 기준) · 마감까지 44일', false],
      ['c', '채용 시 마감', false],
    ]);
    expect(vm.items[0].meta).toBe('현장실습지원센터 · 비상교육 · 11월 20일 게시');
    expect(vm.basis).toBe(ko.notices.basis('2026-11-26'));
    const closed = buildNoticesViewModel(data, { today: '2026-11-26', terms: [], filter: '현장실습', includeClosed: true, isDept: false });
    expect(closed.items.map((i) => [i.id, i.deadlineText, i.closed])).toContainEqual(['b', '11월 21일 마감(제목 기준) · 마감 지남', true]);
    expect(buildNoticesViewModel(data, { today: '2026-11-26', terms: [], filter: '교환학생', includeClosed: false, isDept: false }).empty).toBe(ko.notices.empty);
  });

  it('내 트랙 관련 낱말: 단위 이름의 핵심과 키워드(마이크로디그리는 빼고)', () => {
    // 김상상: 기업ㆍ경제분석트랙(키워드 경제분석·통계·기업) + 경제금융투자트랙(금융·투자·자산관리)
    expect(relatedTerms(kim, cur)).toEqual(['기업ㆍ경제분석', '경제분석', '통계', '기업', '경제금융투자', '금융', '투자', '자산관리']);
    // 박보안: 융합보안학과(보안·해킹·개인정보). "학과"는 뗀다
    expect(relatedTerms(park, cur)).toEqual(['융합보안', '보안', '해킹', '개인정보']);
  });

  it('이수 현황 요약: 실제 데이터에서 기준일(2026-11-26) 최근 7일 현장실습·IPP·추천채용 공지 수', () => {
    const real = loadNotices();
    const s = buildNoticeSummary(real, '2026-11-26');
    expect(s.text).toBe(ko.notices.summary(s.count));
    expect(s.count).toBeGreaterThan(0);
    expect(buildNoticeSummary(real, '2027-03-01').text).toBe('7일 안 새 공지 없음');
  });
});
