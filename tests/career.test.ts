// 진로 목표 패키지(M-3, lib/career): 직무 → 키워드 대응표(HDH 추천, 학교 공식 아님)로 학교 자료에서 고른 것만 모으고, "패키지 담기"로 로드맵에 넣는다.
// 고른 것이 학교 자료(과목표·트랙 소개 페이지 자격증·진로 안내·비교과 목록·대학원 학과)에 있는지와, 담기가 학기 한도·포인트 한도를 지키는지 본다.
import { describe, expect, it } from 'vitest';
import jobsJson from '../src/data/career/jobs.json';
import certJson from '../src/data/certifications/certifications.json';
import { buildCareerViewModel, buildPreview } from '../src/features/career/viewModel';
import { calendarProfile } from '../src/features/calendar/viewModel';
import { bookGoalId, careerPackage, jobById, loadJobs, placePackage, type PackageData } from '../src/lib/career';
import { isForUnits, isPreparation } from '../src/lib/career/programFit';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadCalendar, termAtDate } from '../src/lib/calendar';
import { loadCertCatalog } from '../src/lib/certifications';
import { selectBundle } from '../src/lib/curriculum/load';
import { loadCourseStyles } from '../src/lib/curriculum/style-data';
import { loadExCatalog } from '../src/lib/extracurricular';
import { loadOperated } from '../src/lib/extracurricular/operated-data';
import { gradData } from '../src/lib/grad';
import { checkRoadmap, draftPlan, earliestTermFor, fillFreeSlot, withInProgress, type InProgressCourse, type Roadmap } from '../src/lib/roadmap';
import { cur, han, park, roadmapFor, song } from './fixtures';

const data: PackageData = { cur, certs: loadCertCatalog(), ex: loadExCatalog(), operated: loadOperated(), styles: loadCourseStyles(), grad: gradData() };
const cal = loadCalendar();
const TODAY = '2026-11-27';
const job = (id: string) => loadJobs().find((j) => j.id === id)!;
const NOW: InProgressCourse[] = [
  { code: 'R01F004', area: 'primary' },
  { code: 'R013014', area: 'primary' },
  { code: 'R010012', area: 'primary' },
  { code: 'R010090', area: 'primary' },
  { code: 'R013009', area: 'secondary' },
  { code: 'Y040005', area: 'free' },
  { code: 'Y040004', area: 'free' },
];
const songRoadmap: Roadmap = roadmapFor(song, [
  { term: 6, items: NOW.map((c) => ({ kind: 'course' as const, code: c.code, area: c.area ?? ('primary' as const), status: 'enrolled' as const })) },
  ...draftPlan(withInProgress(song, NOW, cur), cur).terms,
]);
const parkRoadmap: Roadmap = roadmapFor(park, draftPlan(park, cur).terms);
const hanRoadmap: Roadmap = roadmapFor(han, draftPlan(han, cur).terms);

describe('직무 → 키워드 대응표(HDH 추천, 학교 공식 아님)', () => {
  it('직무 이름과 찾는 낱말만 있고, 직무별 필요 역량 같은 지어낸 값은 없다', () => {
    expect(jobsJson._note).toContain('HDH 추천(학교 공식 아님)');
    const jobs = loadJobs();
    expect(jobs.map((j) => j.id)).toEqual(['fds', 'fin-data', 'data', 'sec', 'consult', 'museum', 'ux']);
    for (const raw of jobsJson.jobs) expect(Object.keys(raw).sort()).toEqual(['careerWords', 'id', 'keywords', 'name', 'styleTags']);
    expect(job('fds').name).toBe('금융 이상거래탐지(FDS) 분석가');
    // 책자 진로 목표(D-054): 이름에 있는 낱말로만 찾고, 낱말이 없으면 이름만 남기고 아무것도 잇지 않는다
    expect(jobById('fds')).toBe(job('fds'));
    expect(jobById('none')).toBeNull();
    expect(jobById(bookGoalId('경영 데이터 분석가'))).toMatchObject({ name: '경영 데이터 분석가', styleTags: [] });
    const none = jobById(bookGoalId('해외영업 및 판매관리자'))!;
    const empty = careerPackage(none, song, null, data);
    expect([none.name, none.keywords, empty.courses, empty.certs, empty.programs]).toEqual(['해외영업 및 판매관리자', [], [], [], []]);
    // 이름이 맞는 과목이 없으면 책자가 이 진로를 소개한 전공의 전공필수로 보이고 쪽수를 남긴다(D-055)
    const gb = { ...song, slots: { primary: 'track-sclscn-5269', secondary: 'track-bigdata' } };
    const book = careerPackage(none, gb, null, { ...data, careers: loadTrackCareers() });
    expect(book.fromTracks).toEqual([{ unitName: '글로벌비즈니스트랙', page: 59 }]);
    expect(book.courses).toHaveLength(5);
    expect(new Set(book.courses.map((c) => c.unitName))).toEqual(new Set(['글로벌비즈니스트랙']));
  });
});

describe('패키지: 학교 자료에서 고른 것만', () => {
  const pkg = careerPackage(job('fds'), song, songRoadmap, data);
  const bundle = selectBundle(cur, song);
  const myCourses = new Set([...bundle.slots, ...bundle.additions].flatMap((x) => x.version.courses.map((c) => c.code)));

  it('과목은 지금 조합 과목표에 있는 것만, 이름에 키워드가 있다(수업 스타일만 맞는 과목은 넣지 않는다, D-054)', () => {
    expect(pkg.courses.length).toBeGreaterThan(0);
    for (const c of pkg.courses) {
      expect(myCourses.has(c.code)).toBe(true);
      const names = c.reasons.filter((r) => r.kind === 'name');
      expect(names.length).toBeGreaterThan(0);
      for (const r of names) if (r.kind === 'name') expect(c.name).toContain(r.keyword);
    }
    // 2026-2 수강 중인 SAS데이터분석은 로드맵에 있음
    expect(pkg.courses.find((c) => c.code === 'R010012')).toMatchObject({ planned: true, passed: false });
  });

  it('자격증은 내 조합 소개 페이지에 적힌 것 가운데 이름이 맞는 것(SAS Certification ← 기업ㆍ경제분석트랙)', () => {
    expect(pkg.certs.map((c) => [c.name, c.listedBy])).toEqual([['SAS Certification', ['기업ㆍ경제분석트랙']]]);
    const page = certJson.units.find((u) => u.name === '기업ㆍ경제분석트랙')!;
    expect(page.certifications).toContain(pkg.certs[0].id);
  });

  it('진로 안내는 소개 페이지 문장 그대로(지어내지 않음), 출처 주소와 함께', () => {
    expect(pkg.careers.length).toBeGreaterThan(0);
    for (const c of pkg.careers) {
      const page = certJson.units.find((u) => u.name === c.unitName)!;
      expect(c.source).toBe(page._source);
      for (const line of c.lines) expect(page.careers).toContain(line);
    }
  });

  it('비교과는 연간 목록·운영 기록에 있는 것, 대학원은 K-3 가까운 학과', () => {
    for (const p of pkg.programs) expect(data.ex.byId.has(p.id)).toBe(true);
    // 친목 · 총회 · 설문은 준비가 아니고, 다른 전공 · 단과대학의 행사는 내 활동이 아니다(D-055)
    for (const n of ['2026년 1학기 개강총회', '연합MT', '학과장님과의 간담회', '이용만족도조사', '미디어중독 예방교육']) expect(isPreparation(n), n).toBe(false);
    for (const n of ['현직자(졸업생) 직무 토크 콘서트', '빅데이터트랙 학술대회', '취업캠프']) expect(isPreparation(n), n).toBe(true);
    const ids = ['track-sclscn-5269', 'track-bigdata'];
    expect(isForUnits({ units: [], department: '글로벌인재대학' }, ids)).toBe(false);
    expect(isForUnits({ units: [], department: '미래융합사회과학대학' }, ids)).toBe(true);
    expect(isForUnits({ units: [], department: '상상력 교양대학' }, ids)).toBe(true);
    expect(isForUnits({ units: ['track-design-5147'], department: '디자인대학' }, ids)).toBe(false);
    for (const o of pkg.operated) expect(data.operated.byId.has(o.id)).toBe(true);
    expect(pkg.grad.map((g) => g.name)).toEqual(['경제학과']);
    expect(careerPackage(job('sec'), park, parkRoadmap, data).grad.map((g) => g.name)).toContain('융합보안학과');
  });

  it('화면 값: HDH 추천 표시와 키워드, 찾은 수', () => {
    const vm = buildCareerViewModel(pkg);
    expect(vm.badge).toBe('HDH 추천(학교 공식 아님)');
    expect(vm.keywords).toContain('금융');
    expect(vm.lead).toBe(`금융 이상거래탐지(FDS) 분석가 묶음: 학교 자료에서 ${pkg.courses.length + pkg.certs.length + pkg.programs.length + pkg.grad.length}개를 찾았어요`);
  });
});

describe('패키지 담기: 배치와 한도', () => {
  const run = (s: typeof park, r: Roadmap, id: string) => {
    const pkg = careerPackage(job(id), s, r, data);
    const before = JSON.stringify(r);
    const plan = placePackage(pkg, s, r, data, { cal, profile: calendarProfile(s, cur), today: TODAY });
    expect(JSON.stringify(r)).toBe(before); // 원본은 그대로(되돌리기는 이전 로드맵으로)
    return { pkg, plan };
  };

  it('과목은 들을 수 있는 가장 이른 학기(earliestTermFor)에, 빈 일반선택 칸이 있으면 그 칸부터. 학기 한도를 넘기지 않는다', () => {
    const { pkg, plan } = run(park, parkRoadmap, 'sec');
    const courses = plan.placements.filter((p) => p.kind === 'course');
    expect(courses.length).toBeGreaterThan(0);
    // 앞에서부터 차례로 넣으므로, 넣은 과목마다 그 앞까지 넣은 로드맵의 earliestTermFor와 같다
    let r = parkRoadmap;
    for (const p of courses) {
      if (p.kind !== 'course') continue;
      const blank = fillFreeSlot(park, r, p.code, cur);
      if (blank) {
        expect(p.term).toBe(blank.term);
        r = blank.roadmap;
        continue;
      }
      const e = earliestTermFor(park, r, p.code, cur);
      expect(p.term).toBe(e.ok ? e.term : null);
      if (e.ok) r = { ...r, terms: r.terms.some((t) => t.term === e.term) ? r.terms.map((t) => (t.term === e.term ? { ...t, items: [...t.items, { kind: 'course' as const, code: p.code, area: pkg.courses.find((c) => c.code === p.code)!.area, status: 'planned' as const }] } : t)) : [...r.terms, { term: e.term, items: [{ kind: 'course' as const, code: p.code, area: pkg.courses.find((c) => c.code === p.code)!.area, status: 'planned' as const }] }] };
    }
    const after = checkRoadmap(park, plan.roadmap, cur);
    expect(after.problems.filter((x) => x.kind === 'over-credit-cap')).toEqual(checkRoadmap(park, parkRoadmap, cur).problems.filter((x) => x.kind === 'over-credit-cap'));
  });

  it('비교과는 학기 한도(200)·이월 규정 안에서만 넣어 사라지는 포인트가 늘지 않는다', () => {
    const { plan } = run(song, songRoadmap, 'fds');
    const lost = (r: Roadmap) => checkRoadmap(song, r, cur).problems.filter((x) => x.kind === 'over-point-cap').length;
    expect(plan.placements.some((p) => p.kind === 'program' && p.term !== null)).toBe(true);
    expect(lost(plan.roadmap)).toBe(lost(songRoadmap));
  });

  it('자격증은 아직 접수할 수 있는 회차를 그 시험일이 든 학기에, 시험 기간과 겹치면 같은 해 다른 회차를 알린다', () => {
    // 빅데이터트랙 학생(한다온)의 데이터 분석가 패키지: 빅데이터분석기사는 2027년 회차가 공고돼 있다
    const { plan } = run(han, hanRoadmap, 'data');
    const profile = calendarProfile(han, cur);
    const certs = plan.placements.filter((p) => p.kind === 'cert');
    expect(certs.filter((p) => p.term !== null).map((p) => p.kind === 'cert' && p.name)).toContain('빅데이터분석기사');
    for (const p of certs) {
      if (p.kind !== 'cert' || p.term === null) continue;
      expect(p.term).toBe(termAtDate(profile, p.examDate!));
      const session = data.certs.sessions.get(p.id)!.find((x) => x.round === p.round && x.examDate === p.examDate)!;
      expect(session.applyTo >= TODAY).toBe(true);
      if (p.conflicts.some((k) => k.severity === 'warn')) expect(p.alternative === null || p.alternative.examDate !== p.examDate).toBe(true);
      const items = plan.roadmap.terms.find((t) => t.term === p.term)!.items;
      expect(items).toContainEqual({ kind: 'external', name: `${p.name} ${p.round}`, status: 'planned' });
    }
    const preview = buildPreview(plan, han, hanRoadmap);
    expect(preview.added).toBe(plan.added);
    expect(preview.lines).toHaveLength(plan.placements.length);
  });

  it('이미 들었거나 로드맵에 있는 과목은 다시 넣지 않는다', () => {
    const { pkg, plan } = run(song, songRoadmap, 'fds');
    const skipped = pkg.courses.filter((c) => c.passed || c.planned).map((c) => c.code);
    expect(skipped.length).toBeGreaterThan(0);
    expect(plan.placements.filter((p) => p.kind === 'course' && skipped.includes(p.code))).toEqual([]);
  });
});
