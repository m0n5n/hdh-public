// 트랙 조합(AN-3): 703짝을 모두 돌려 오류 · 빈 화면이 없는지, 책자 추천 짝의 글이 책자와 같은지, 순서를 바꿔 골라도 진로 · 겹치는 과목이 같은지.
import { describe, expect, it } from 'vitest';
import raw from '../src/data/career/track-careers.json';
import changeRules from '../src/data/curriculum/change-rules.json';
import { careerGoal } from '../src/content/careerGoal';
import { packageData } from '../src/features/career/packageData';
import { calendarProfile } from '../src/features/calendar/viewModel';
import { loadCalendar } from '../src/lib/calendar';
import { bookGoalId, careerPackage, fitGoal, goalLinks, jobById, withGoalJob } from '../src/lib/career';
import { CAREER_STEPS } from '../src/lib/career/careerSteps';
import { careerStartPlan } from '../src/lib/career/startPlan';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { checkChange } from '../src/lib/change';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { loadCurriculum, matchInVersion, nearestUnitVersion } from '../src/lib/curriculum/load';
import { freshPairPlan, nearElectives, NEAR_MAX, pairCareers, pairElectives, pairForStudent, pairRequests, pairRoadmap, pairUnits, partnersOf, QUOTA_COLLEGE, readPlan, searchCareers, sharedCourses } from '../src/lib/pairs';
import { checkRoadmap, inProgressOf, type Roadmap } from '../src/lib/roadmap';
import { buildCareerSearch, buildPairView, buildPartners, countsByRecord, firstTracks, freshPairStudent, isFresh, withOwnTracks, type PlaceOf } from '../src/features/explore/pairs';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { STUDENTS } from '../src/features/demo/state';

const cur = loadCurriculum();
const careers = loadTrackCareers();
const dir = loadDirectory();
const placeOf: PlaceOf = (id) => dir.byUnit.get(id);
const units = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const tracks = units.filter((u) => !u.needsCheck);
const all = tracks.flatMap((a, i) => tracks.slice(i + 1).map((b) => [a, b] as const));
const unit = (id: string) => units.find((u) => u.id === id)!;
const nameOf = (code: string) => cur.catalog.get(code)!.name;

describe('고를 수 있는 전공', () => {
  it('책자에 있는 트랙 38개(703짝)와 창의융합대학 학과(졸업요건 확인 필요)', () => {
    expect(tracks).toHaveLength(38);
    expect(all).toHaveLength(703);
    const depts = units.filter((u) => u.needsCheck);
    expect(depts.length).toBeGreaterThan(0);
    expect(depts.every((u) => u.college === QUOTA_COLLEGE)).toBe(true);
    // 선발 인원 안내의 근거는 규칙 자료의 단과대와 같다
    expect(JSON.stringify(changeRules)).toContain(QUOTA_COLLEGE);
  });
  it('제1트랙은 소속 학부에서, 제2트랙은 학교 전체에서 고른다', () => {
    const cs = firstTracks(units, '컴퓨터공학부', placeOf);
    expect(cs.map((u) => u.name).sort()).toEqual(['디지털콘텐츠ㆍ가상현실트랙', '모바일소프트웨어트랙', '빅데이터트랙', '웹공학트랙']);
    // 소속을 모르면 트랙 38개와 창의융합대학 학과까지 전부(학과 학생은 제1전공이 자기 학과다, tests/pairs-dept.test.ts)
    expect(firstTracks(units, null, placeOf)).toHaveLength(units.length);
    const partners = partnersOf(careers, units, unit('track-bigdata'), null);
    expect(partners).toHaveLength(units.length - 1);
    expect(new Set(partners.map((p) => p.unit.college)).size).toBeGreaterThan(3);
  });
});

describe('703짝을 모두 돌린다', () => {
  it('오류 0, 빈 화면 0: 필수 과목 · 진로 또는 분야 · 세 가지가 늘 있다. 책자 짝의 글은 책자 그대로다', { timeout: 60_000 }, () => {
    const book = raw.recommends.filter((r) => !('unsure' in r && r.unsure));
    for (const [a, b] of all) {
      const key = `${a.name}+${b.name}`;
      const v = buildPairView({ cur, careers, a, b, admissionYear: 2026, career: null, placeOf, mine: null });
      expect(v.years.flatMap((y) => y.items).length, key).toBeGreaterThanOrEqual(10);
      expect(v.years, key).toHaveLength(4);
      expect(v.facts, key).toHaveLength(3);
      expect(v.plan.unplaced, key).toEqual([]);
      expect(v.plan.inEight, key).toBe(true);
      for (const g of v.groups) expect(g.jobs.length > 0 || !!g.places, key).toBe(true);
      const want = book.filter((r) => (r.from === a.id && r.to === b.id) || (r.from === b.id && r.to === a.id)).map((r) => r.field);
      expect(v.fields.map((f) => f.text).sort(), key).toEqual(want.sort());
      expect(v.inBook, key).toBe(want.length > 0);
      if (!v.nearNone) expect(v.electives.flatMap((e) => e.items).length, key).toBeGreaterThan(0);
      expect(JSON.stringify(v), key).not.toMatch(/undefined|NaN|null과|null와/);
    }
  });
  it('순서를 바꿔 골라도 책자 진로 · 같은 진로 · 겹치는 과목이 같다', () => {
    for (const [a, b] of all) {
      const [x, y] = [pairCareers(careers, a.id, b.id), pairCareers(careers, b.id, a.id)];
      expect(y.recommends).toEqual(x.recommends);
      expect(y.shared.map((s) => s.replace(/\s/g, ''))).toEqual(x.shared.map((s) => s.replace(/\s/g, '')));
      expect(y.jobs).toEqual(x.jobs);
      expect(sharedCourses(cur, 2026, b.id, a.id)).toEqual(sharedCourses(cur, 2026, a.id, b.id));
    }
  });
  it('졸업에 필요한 학점만큼 전공기초 · 전공필수가 들어가고, 선택 과목은 트랙마다 3개까지 이름에 같은 낱말이 있다', { timeout: 60_000 }, () => {
    for (const [a, b] of all.filter((_, i) => i % 7 === 0)) {
      const plan = readPlan(freshPairPlan(freshPairStudent(a.id, b.id, 2026, placeOf), cur));
      for (const slot of ['primary', 'secondary'] as const) {
        const credits = plan.required.filter((r) => r.slot === slot).reduce((n, r) => n + cur.catalog.get(r.code)!.credits, 0);
        expect(credits, `${a.name}+${b.name} ${slot}`).toBeGreaterThanOrEqual(15);
      }
      for (const job of [...careers.byUnit.get(a.id)!.jobs, ...careers.byUnit.get(b.id)!.jobs].slice(0, 4)) {
        const near = pairElectives(cur, 2026, [a.id, b.id], job);
        const codes = Object.values(near).flat();
        for (const list of Object.values(near)) expect(list.length).toBeLessThanOrEqual(NEAR_MAX);
        expect(new Set(codes.map((c) => nameOf(c.code))).size).toBe(codes.length);
        for (const [id, list] of Object.entries(near)) for (const c of list) expect(matchInVersion(cur, nearestUnitVersion(cur.units.get(id)!, 2026).version, c.code)?.category).toBe('전공선택');
      }
    }
  });
});

describe('순서와 찾기', () => {
  it('같은 학부 → 책자 추천(순위대로) → 고른 진로가 적힌 트랙 → 나머지 단과대. 줄마다 이유가 있고 점수는 없다', () => {
    const a = unit('track-econ-fin');
    const list = partnersOf(careers, units, a, '은행원');
    // 같은 학부가 먼저(D-067): 전공 심화 짝(기업ㆍ경제분석) → 같은 학부의 다른 추천 → 다른 학부
    expect(list.slice(0, 3).map((p) => p.unit.id)).toEqual(['track-biz-econ', 'track-sclscn-5262', 'track-sclscn-5315']);
    expect(list.findLastIndex((p) => p.sameSchool)).toBeLessThan(list.findIndex((p) => !p.sameSchool));
    const kinds = list.filter((p) => !p.sameSchool).map((p) => p.why.kind);
    expect(kinds.lastIndexOf('book')).toBeLessThan(kinds.indexOf('college'));
    const rows = buildPartners(careers, units, a, '은행원');
    expect(rows.rows.all.every((r) => r.why.length > 0 && !/\d+점/.test(r.why))).toBe(true);
    expect(rows.counts.all).toBe(units.length - 1);
    expect(rows.rows.other.every((r) => unit(r.id).college !== a.college)).toBe(true);
  });
  it('추천에 없지만 고른 진로가 적힌 트랙은 책자 추천 다음에 온다', () => {
    const list = partnersOf(careers, units, unit('track-sclscn-5305'), '은행원');
    const at = (k: string) => list.findIndex((p) => p.why.kind === k);
    expect(at('job')).toBeGreaterThan(at('book'));
    expect(at('job')).toBeLessThan(at('college'));
    expect(list[at('job')].why).toEqual({ kind: 'job', job: '은행원' });
  });
  it('진로 이름으로 찾으면 그 진로가 적힌 트랙과 조합이 나온다', () => {
    const r = searchCareers(careers, units, '은행원');
    expect(r.tracks.map((x) => x.unit.id).sort()).toEqual(['track-biz-econ', 'track-econ-fin']);
    expect(searchCareers(careers, units, '데이터 분석가').pairs.length).toBeGreaterThan(0);
    expect(searchCareers(careers, units, '  ').tracks).toEqual([]);
    expect(searchCareers(careers, units, '없는직업이름').tracks).toEqual([]);
    // 제1트랙을 소속 학부에서만 고르는 학생: 조합의 제1트랙은 늘 그 학부
    const cs = firstTracks(units, '컴퓨터공학부', placeOf);
    for (const row of buildCareerSearch(careers, units, cs, '데이터').rows) if (row.a) expect(cs.map((u) => u.id)).toContain(row.a);
  });
  it('이유 낱말은 진로와 과목 이름에 글자 그대로 있다(방법론이 법으로, 인사이트가 인사로 잡히지 않는다)', () => {
    const near = nearElectives(cur, 2026, 'track-bigdata', '데이터 엔지니어');
    expect(near.length).toBeGreaterThan(0);
    for (const c of near) expect(nameOf(c.code)).toMatch(/데이터/);
    // 띄어쓰기를 지우며 생기는 낱말(보안 전문가 → 안전)도 잡지 않는다
    expect(nearElectives(cur, 2026, 'dept-convergence-security', '시스템 보안 전문가').flatMap((c) => c.words)).not.toContain('안전');
    expect(nearElectives(cur, 2026, 'track-sclscn-5305', '외국법자문사')).toEqual([]);
    expect(nearElectives(cur, 2026, 'track-bigdata', '비즈니스 인텔리전스 분석가').every((c) => c.words.length > 0)).toBe(true);
  });
});

describe('재학생', () => {
  const song = STUDENTS.song;
  const road = buildInitialRoadmap('song', song);
  it('송바름: 제2트랙을 융합보안학과로 바꾸면 트랙 바꾸면?과 같은 42학점, 지금은 51학점', () => {
    const r = pairForStudent(song, road, song.slots.primary, 'dept-convergence-security', cur);
    expect([r.nowCredits, r.remainingCredits]).toEqual([51, 42]);
    const same = checkChange(song, { type: 'slot', role: 'secondary', unit: 'dept-convergence-security' }, cur, { inProgress: inProgressOf(song, road) });
    expect(r.remainingCredits).toBe(same.after!.report.remaining.credits);
    expect(r.graduationTerm).toBe(same.graduation!.after);
  });
  it('지금 조합이거나 두 자리를 맞바꾼 조합이면 바꿀 것이 없다. 두 자리를 다 바꾸면 겹치지 않는 순서로 센다', () => {
    const { primary, secondary } = song.slots;
    expect(pairRequests(song, primary, secondary!)).toEqual([]);
    expect(pairRequests(song, secondary!, primary)).toEqual([]);
    expect(pairRequests(song, secondary!, 'track-bigdata').map((r) => r.unit)).toEqual(['track-bigdata', secondary]);
    for (const s of Object.values(STUDENTS).filter((x) => countsByRecord(x, cur))) {
      const r = pairForStudent(s, buildInitialRoadmap(s.id as 'song', s), s.slots.secondary!, 'track-design-5147', cur);
      expect(r.error).toBeNull();
    }
  });
  it('4년 계획 만들기: 고른 두 트랙으로 채워지고, 들은 과목은 그대로이고, 점검에 막히는 것이 없다', () => {
    for (const s of Object.values(STUDENTS).filter((x) => countsByRecord(x, cur))) {
      const r0 = buildInitialRoadmap(s.id as 'song', s);
      const to = s.slots.primary === 'track-bigdata' ? 'track-design-5147' : 'track-bigdata';
      const made = pairRoadmap(s, r0, s.slots.primary, to, cur)!;
      expect([made.roadmap.slots.primary, made.roadmap.slots.secondary], s.id).toEqual([s.slots.primary, to]);
      const past = (r: typeof r0) => r.terms.filter((x) => x.term <= s.completedTerms).flatMap((x) => x.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
      expect(past(made.roadmap), s.id).toEqual(past(r0));
      expect(checkRoadmap(s, made.roadmap, cur).combinationError, s.id).toBeNull();
    }
  });
  it('신입생: 고른 조합으로 만든 계획이 화면에 보인 필수 과목과 같은 학기다', () => {
    const [a, b] = ['track-sclscn-5338', 'track-bigdata'] as const;
    const v = buildPairView({ cur, careers, a: unit(a), b: unit(b), admissionYear: 2027, career: null, placeOf, mine: null });
    expect(v.fields.map((f) => f.text)).toContain('경영 데이터 분석가');
    const s = freshPairStudent(a, b, 2027, placeOf);
    expect(isFresh(s)).toBe(true);
    const made = pairRoadmap(s, buildInitialRoadmap('me', s, []), a, b, cur, { prefer: v.electives.flatMap((e) => e.items.map((x) => x.code)) })!;
    const where = new Map(made.roadmap.terms.flatMap((x) => x.items.flatMap((i) => (i.kind === 'course' ? [[i.code, x.term] as const] : []))));
    for (const r of v.plan.required) expect(where.get(r.code), nameOf(r.code)).toBe(r.term);
    // 고른 진로가 목표가 되고, 맞는 비교과 · 자격증 준비 · 트랙선택이 놓인다. 과목과 졸업 시기는 그대로다(D-054)
    const goal = bookGoalId('경영 데이터 분석가');
    const base = { ...made.roadmap, goalJobId: goal };
    const data = packageData();
    const full = careerStartPlan(s, base, jobById(goal), data, careerGoal);
    // 이미 놓인 과목은 그대로 있고, 빈 일반선택 칸에 남은 목표 과목이 들어간다. 학기 학점은 그대로다(D-056)
    const codes = (r: Roadmap) => r.terms.flatMap((x) => x.items.flatMap((i) => (i.kind === 'course' ? [i.code] : [])));
    expect(codes(full)).toEqual(expect.arrayContaining(codes(base)));
    const load = (r: Roadmap) => checkRoadmap(s, r, cur).terms.map((x) => x.credits);
    expect(load(full)).toEqual(load(base));
    expect(checkRoadmap(s, full, cur).graduationTerm).toBe(checkRoadmap(s, base, cur).graduationTerm);
    const names = full.terms.flatMap((x) => x.items.flatMap((i) => ('name' in i ? [i.name] : [])));
    expect(names).toContain('트랙선택 신청');
    // 4학년에는 취업 준비가 있고, 학교 진로 비교과가 모두 놓인다(D-055)
    const last = full.terms.filter((x) => x.term >= 7).flatMap((x) => x.items.flatMap((i) => ('name' in i ? [i.name] : [])));
    expect(last).toEqual(expect.arrayContaining(careerGoal.finalYear.map((x) => x.name)));
    const ids = full.terms.flatMap((x) => x.items.flatMap((i) => (i.kind === 'activity' && i.programId ? [i.programId] : [])));
    expect(ids).toEqual(expect.arrayContaining(CAREER_STEPS.map((x) => x.programId)));
    const pkg = careerPackage(jobById(goal)!, s, full, data);
    expect(pkg.programs.length).toBeGreaterThan(0);
    expect(goalLinks(pkg, full).planned).toBeGreaterThan(goalLinks(careerPackage(jobById(goal)!, s, base, data), base).planned);
    // 목표를 바꾸고 맞추면 예전 목표의 자격증 준비는 빠지고, 졸업 판정은 그대로다(D-056)
    const other = withGoalJob({ ...full, terms: full.terms.map((x) => (x.term === 5 ? { ...x, items: [...x.items, { kind: 'external' as const, name: careerGoal.certPrep('무역영어'), status: 'planned' as const }] } : x)) }, goal);
    const fit = fitGoal(careerPackage(jobById(goal)!, s, other, data), s, other, data, { cal: loadCalendar(), profile: calendarProfile(s, cur), today: '2027-01-11', certPrep: careerGoal.certPrep }, cur);
    expect(fit.plan.placements).toContainEqual({ kind: 'drop', name: '무역영어 준비', term: 5 });
    expect(JSON.stringify(fit.plan.roadmap)).not.toContain('무역영어 준비');
    expect([fit.after.complete, fit.delayedTerms]).toEqual([fit.before.complete, 0]);
    // 이미 학기를 마친 학생의 계획은 건드리지 않는다
    expect(careerStartPlan(song, base, jobById(goal), data, careerGoal)).toBe(base);
  });
  it('책자에 없는 옛 트랙 둘이면 출처 줄이 없고, 한쪽만 책자에 있으면 그 트랙의 쪽수만 적는다', () => {
    const old = { ...song, slots: { ...song.slots, primary: 'track-engineering-4966', secondary: 'track-engineering-4980' } };
    const own = withOwnTracks(units, old, cur, placeOf);
    const pick = (id: string) => own.find((u) => u.id === id)!;
    const source = (a: string, b: string) => buildPairView({ cur, careers, a: pick(a), b: pick(b), admissionYear: 2024, career: null, placeOf, mine: null }).careerSource;
    expect(source('track-engineering-4966', 'track-engineering-4980')).toBeNull();
    const page = pairCareers(careers, 'track-econ-fin', 'track-econ-fin').pages['track-econ-fin'];
    expect(source('track-econ-fin', 'track-engineering-4980')).toMatch(new RegExp(`트랙 ${page}쪽$`));
  });
  it('학과 소속 · 심화전공 학생은 트랙 둘로 세지 않는다', () => {
    expect(countsByRecord(STUDENTS.park, cur)).toBe(false);
  });
});
