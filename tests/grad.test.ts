// 대학원 갈까?(/grad): 학석사연계과정 자격 판정(평점 3.29/3.3 경계, 학기 순번, 편입생·외국인 유학생 제외, 조기졸업 요건),
// 졸업 내비 결과로 본 7·8학기 안 졸업 가능 여부, 대학원 자료 변환(교수소개 줄 ↔ 단위 맞추기), 로드맵의 대학원 과목 칸.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import combinedJson from '../src/data/grad/combined-degree.json';
import departmentsJson from '../src/data/grad/departments.json';
import facultyJson from '../src/data/grad/faculty-fields.json';
import directoryJson from '../src/data/curriculum/directory.json';
import { buildGradViewModel } from '../src/features/grad/viewModel';
import { assess } from '../src/lib/engine';
import type { Report } from '../src/lib/engine/evaluate';
import {
  combinedEligibility,
  combinedRules,
  finishWithin,
  gradData,
  graduateCoursesOf,
  hasFailOrNp,
  linksToGrad,
  nearDepartments,
  newGraduateItem,
  truncateGpa,
  type EligibilityInput,
  type FinishCheck,
} from '../src/lib/grad';
import { checkRoadmap, criticalPath, draftPlan, type CriticalPath } from '../src/lib/roadmap';
import { buildDepartments, facultyRows, matchFaculty, nameKey } from '../scripts/grad-import.mjs';
import { cur, kim, park, roadmapFor, song } from './fixtures';

const yes = (within: number): FinishCheck => ({ within, status: 'yes', reasons: [], average: 18 });
const no = (within: number): FinishCheck => ({ within, status: 'no', reasons: ['credits-over'], average: 22 });
const base: EligibilityInput = { currentTerm: 5, gpaExact: 3.64, transfer: false, international: false, finish: { 7: yes(7), 8: yes(8) }, hasFailOrNp: false };
const by = (input: Partial<EligibilityInput>) => Object.fromEntries(combinedEligibility({ ...base, ...input }).map((e) => [e.track.id, e]));

describe('학석사연계과정 규칙(원문 6216 값)', () => {
  it('세 트랙의 지원 시점·평점·졸업 평점·연구활동계획서', () => {
    const r = combinedRules();
    expect(r.tracks.map((t) => [t.id, t.applyTerm, t.finishWithin, t.applyGpa, t.graduateGpa, t.researchPlans])).toEqual([
      ['early', 5, 7, 3.3, 3.5, 2],
      ['regular1', 7, 8, 3.0, 3.3, 1],
      ['regular2', 6, 8, 3.0, 3.3, 2],
    ]);
    expect(r.graduateCourses).toMatchObject({ courses: 2, credits: 6 });
    expect(r.common.excluded).toEqual(['transfer', 'international']);
    expect(r.earlyGraduation).toMatchObject({ terms: 7, gpa: 4.0, noFail: true });
    expect(r.url).toBe('https://www.hansung.ac.kr/hansung/6216/subview.do');
    expect(combinedJson._source).toContain('https://www.hansung.ac.kr/hansung/6234/subview.do');
  });
});

describe('학석사연계 자격 판정', () => {
  it('평점 경계: 3.29는 조기트랙 부족, 3.3은 충족. 정규트랙(3.0)은 둘 다 충족', () => {
    const a = by({ gpaExact: 3.29 });
    expect(a.early.gpa).toMatchObject({ status: 'short', now: 3.29, min: 3.3, gap: 0.01 });
    expect(a.early.overall).toBe('short');
    expect(a.regular1.gpa.status).toBe('ok');
    const b = by({ gpaExact: 3.3 });
    expect(b.early.gpa).toMatchObject({ status: 'ok', now: 3.3, gap: 0 });
    expect(b.early.overall).toBe('now');
  });

  it('평점은 학교 화면처럼 소수 셋째 자리에서 버린 값으로 비교한다(3.2999·3.295는 3.29)', () => {
    expect(truncateGpa(3.2999)).toBe(3.29);
    expect(by({ gpaExact: 3.2999 }).early.gpa.status).toBe('short');
    expect(by({ gpaExact: 3.295 }).early.gpa.status).toBe('short');
    expect(by({ gpaExact: 3.3000001 }).early.gpa.status).toBe('ok');
    expect(by({ gpaExact: 2.99 }).regular2.gpa.status).toBe('short');
    expect(by({ gpaExact: 3.0 }).regular2.gpa.status).toBe('ok');
  });

  it('학기 순번: 4학기면 조기트랙 1학기 뒤, 5학기면 지금, 6학기면 지남(정규트랙2는 지금, 정규트랙1은 1학기 뒤)', () => {
    const t4 = by({ currentTerm: 4 });
    expect(t4.early.apply).toEqual({ term: 5, status: 'before', termsUntil: 1 });
    expect(t4.early.overall).toBe('on-track');
    expect(by({ currentTerm: 5 }).early.apply.status).toBe('now');
    const t6 = by({ currentTerm: 6 });
    expect(t6.early.apply).toEqual({ term: 5, status: 'past', termsUntil: -1 });
    expect(t6.early.overall).toBe('missed');
    expect(t6.regular2.overall).toBe('now');
    expect(t6.regular1.apply).toEqual({ term: 7, status: 'before', termsUntil: 1 });
  });

  it('편입생·외국인 유학생은 세 트랙 모두 지원 불가', () => {
    for (const patch of [{ transfer: true }, { international: true }]) {
      const all = combinedEligibility({ ...base, ...patch });
      expect(all.every((e) => e.overall === 'blocked')).toBe(true);
    }
    expect(combinedEligibility({ ...base, transfer: true, international: true })[0].blocked).toEqual(['transfer', 'international']);
  });

  it('7학기 안 졸업이 어려우면 조기트랙만 부족, 8학기 안이 되면 정규트랙은 그대로', () => {
    const a = by({ finish: { 7: no(7), 8: yes(8) } });
    expect(a.early.overall).toBe('short');
    expect(a.regular1.overall).toBe('on-track');
    expect(a.regular2.overall).toBe('on-track');
  });

  it('학점 한도를 늘려야 하는 경우(conditional)와 평점이 없는 경우는 확인 필요', () => {
    expect(by({ finish: { 7: { ...yes(7), status: 'conditional', reasons: ['credits-extended'] }, 8: yes(8) } }).early.overall).toBe('check');
    expect(by({ gpaExact: null }).early).toMatchObject({ overall: 'check', gpa: { status: 'unknown', now: null } });
  });

  it('조기트랙은 조기졸업 요건(7학기, 평점 4.0, F 없음)을 함께 본다. 정규트랙은 보지 않는다', () => {
    const a = by({ gpaExact: 3.99 });
    expect(a.early.earlyGraduation).toEqual({ terms: 'yes', gpa: 'short', gpaMin: 4, noFail: 'ok', seasonalCheck: 3 });
    expect(a.regular1.earlyGraduation).toBeNull();
    expect(by({ gpaExact: 4.0 }).early.earlyGraduation?.gpa).toBe('ok');
    expect(by({ gpaExact: 4.2, hasFailOrNp: true }).early.earlyGraduation?.noFail).toBe('short');
    expect(by({ finish: { 7: no(7), 8: yes(8) } }).early.earlyGraduation?.terms).toBe('no');
    // 조기졸업 요건은 학석사 자격(overall)을 바꾸지 않는다(원문 6234가 학석사 졸업 기준을 따로 적음, 확인 필요)
    expect(a.early.overall).toBe('now');
  });

  it('F·NP 기록(재수강 전 기록 포함)', () => {
    expect(hasFailOrNp([{ grade: 'A0' }, { grade: 'B+' }])).toBe(false);
    expect(hasFailOrNp([{ grade: 'A0' }, { grade: 'F' }])).toBe(true);
    expect(hasFailOrNp([], [{ grade: 'NP' }])).toBe(true);
  });
});

describe('졸업 내비 결과로 본 N학기 안 졸업', () => {
  const report = (over: Partial<{ credits: number; exMin: number; exRem: number; missing: string[] }> = {}) =>
    ({
      remaining: { credits: over.credits ?? 30, majorCredits: 0 },
      extracurricular: { minTermsNeeded: over.exMin ?? 1, remaining: over.exRem ?? 100 },
      slots: [{ missingRequired: over.missing ?? [] }],
    }) as unknown as Report;
  const nav = (over: Partial<CriticalPath> = {}) => ({ combinationError: null, delayTerms: 0, load: { level: 'ok', average: 15 }, ...over }) as unknown as CriticalPath;

  it('밀리는 과목이 없고 학점·비교과가 한도 안이면 가능', () => {
    expect(finishWithin(nav(), report(), 5, 7)).toEqual({ within: 7, status: 'yes', reasons: [], average: 15 });
  });
  it('꼭 들을 과목이 밀리거나, 학점이 늘린 한도도 넘거나, 비교과를 다 못 채우면 어려움', () => {
    expect(finishWithin(nav({ delayTerms: 1 }), report(), 5, 7)).toMatchObject({ status: 'no', reasons: ['required-late'] });
    // 남은 46학점, 2학기: 늘린 한도 21 + 계절학기 6 = 27 × 2 = 54로 채울 수 있으면 조건부, 계절학기 규칙이 없거나 60학점이면 어려움
    const load = (remaining: number, seasonalMax: number | null) => ({ level: 'over', average: remaining / 2, remaining, terms: 2, cap: 18, extendedCap: 21, seasonalMax }) as CriticalPath['load'];
    expect(finishWithin(nav({ load: load(46, 6) }), report(), 5, 7)).toMatchObject({ status: 'conditional', reasons: ['credits-seasonal'] });
    expect(finishWithin(nav({ load: load(54, 6) }), report(), 5, 7).status).toBe('conditional');
    expect(finishWithin(nav({ load: load(55, 6) }), report(), 5, 7)).toMatchObject({ status: 'no', reasons: ['credits-over'] });
    expect(finishWithin(nav({ load: load(46, null) }), report(), 5, 7)).toMatchObject({ status: 'no', reasons: ['credits-over'] });
    expect(finishWithin(nav(), report({ exMin: 3 }), 5, 7)).toMatchObject({ status: 'no', reasons: ['extracurricular'] });
  });
  it('기본 한도를 넘지만 늘린 한도 안이면 조건부', () => {
    expect(finishWithin(nav({ load: { level: 'extended', average: 19.5 } as CriticalPath['load'] }), report(), 5, 7)).toMatchObject({ status: 'conditional', reasons: ['credits-extended'], average: 19.5 });
  });
  it('이미 그 학기를 넘게 다녔으면 졸업요건을 다 채웠을 때만 가능', () => {
    expect(finishWithin(null, report(), 7, 7)).toMatchObject({ status: 'no', reasons: ['terms-passed'] });
    expect(finishWithin(null, report({ credits: 0, exRem: 0 }), 7, 7).status).toBe('yes');
  });
  it('조합을 계산하지 못하면 모름', () => {
    expect(finishWithin(nav({ combinationError: '단위 없음' }), report(), 5, 7).status).toBe('unknown');
  });

  it('실제 학생(김상상): 7학기 목표로 계산한 졸업 내비 결과를 쓴다', () => {
    const r = roadmapFor(kim, draftPlan(kim, cur).terms);
    const a = assess(kim, cur);
    const n7 = criticalPath(kim, r, cur, { targetTerm: 7 });
    const f7 = finishWithin(n7, a.report, kim.completedTerms, 7);
    expect(f7.within).toBe(7);
    expect(['yes', 'conditional', 'no']).toContain(f7.status);
    // 같은 입력이면 같은 결과
    expect(finishWithin(criticalPath(kim, r, cur, { targetTerm: 7 }), a.report, kim.completedTerms, 7)).toEqual(f7);
  });
});

describe('대학원 자료 변환(scripts/grad-import.mts)', () => {
  const dir = join('data-sources', 'school', '대학원');
  const units = (directoryJson as { units: { name: string; unitId: string | null; url: string }[] }).units;
  const rows = facultyRows(readFileSync(join(dir, '트랙별_교수_전공분야_2026-11-27.csv'), 'utf8'));
  const { matched, unmatched } = matchFaculty(rows, units);

  it('교수소개 69줄 → 54개 단위, 15줄 못 맞춤(교수 0명 8, 단위 id 없음 2, 이름 다름 1, 같은 단위의 다른 줄 4)', () => {
    expect(rows).toHaveLength(69);
    expect(matched).toHaveLength(54);
    const count = (r: string) => unmatched.filter((u) => u.reason === r).length;
    expect([count('no-professors'), count('no-unit-id'), count('no-name-match'), count('duplicate')]).toEqual([8, 2, 1, 4]);
  });

  it('과목표 추정 주소가 어긋난 줄은 이름으로 맞추고, 같은 단위의 줄이 여럿이면 과목표 주소가 같은 줄을 고른다', () => {
    const of = (id: string) => matched.find((m) => m.unitId === id)!;
    expect(of('dept-crecon-2771').row.facultyPage).toContain('CreCon/2769');
    expect(of('track-design-5175').row.facultyPage).toContain('Design/5174');
    expect(of('track-engineering-4931').row.facultyPage).toContain('Engineering/4930');
    // 제품·서비스디자인 트랙(5140)은 교수소개 5139가 "UX/UI디자인트랙"이라 맞추지 않는다
    expect(matched.some((m) => m.unitId === 'track-design-5140')).toBe(false);
    expect(nameKey('미래모빌리티학과')).toBe(nameKey('미래 모빌리티학과'));
  });

  it('만든 JSON이 변환 결과와 같다(손으로 고치지 않음)', () => {
    expect(Object.keys(facultyJson.units).sort()).toEqual(matched.map((m) => m.unitId).sort());
    const deps = buildDepartments(readFileSync(join(dir, '일반대학원_학과_2026-11-27.csv'), 'utf8'), units);
    expect(departmentsJson.departments).toEqual(deps);
  });

  it('일반대학원 28개 학과(인문 5, 사회 6, 공학 8, 예체능 6, 협동과정 3)와 특수대학원 7개', () => {
    const d = gradData();
    expect(d.departments).toHaveLength(28);
    const count = (f: string) => d.departments.filter((x) => x.field === f).length;
    expect([count('인문계열'), count('사회계열'), count('공학계열'), count('예・체능계열'), count('학과간 협동과정')]).toEqual([5, 6, 8, 6, 3]);
    expect(d.specialSchools).toHaveLength(7);
    expect(d.departments.every((x) => x._hdhGuess)).toBe(true);
  });

  it('가까운 학부 단위와 교수 자료의 단위 id는 모두 교육과정에 있다', () => {
    const d = gradData();
    for (const dep of d.departments) for (const u of dep.nearUnits) expect(cur.units.has(u), u).toBe(true);
    for (const u of d.faculty.keys()) expect(cur.units.has(u), u).toBe(true);
  });

  it('교수 이름·연락처·개인 홈페이지가 없다(교수소개 공식 페이지 주소만)', () => {
    const text = JSON.stringify(facultyJson.units) + JSON.stringify(departmentsJson.departments);
    expect(text).not.toMatch(/@|\d{2,4}-\d{3,4}-\d{4}|전화|이메일/);
    for (const f of gradData().faculty.values()) expect(f.facultyPage).toMatch(/^https:\/\/www\.hansung\.ac\.kr\/(HmnArt|SclScn|Design|Engineering|CreCon)\/\d+\/subview\.do$/);
  });

  it('가까운 대학원 학과 찾기와 "대학원과 이어져요" 칩', () => {
    expect(nearDepartments(['track-bigdata']).map((x) => x.name)).toEqual(['정보컴퓨터공학과', '컴퓨터공학과']);
    expect(nearDepartments(['dept-convergence-security']).map((x) => x.name)).toEqual(['융합보안학과']);
    expect(linksToGrad('track-bigdata')).toBe(true);
    expect(linksToGrad('dept-futureplus-733')).toBe(false);
    expect(linksToGrad(undefined)).toBe(false);
  });
});

describe('로드맵의 대학원 과목 칸', () => {
  it('2과목 6학점을 세고, 학부 학점(점검)에는 넣지 않는다', () => {
    const r0 = roadmapFor(park, draftPlan(park, cur).terms);
    const term = park.completedTerms + 2;
    const one = newGraduateItem(r0, term, { name: '대학원 과목 A', credits: 3 });
    expect(one).toMatchObject({ kind: 'custom', graduate: true, credits: 3, id: `custom-graduate-${term}-1` });
    const withOne = { ...r0, terms: r0.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, one] } : t)) };
    const two = newGraduateItem(withOne, term, { name: '대학원 과목 B', credits: 3 });
    expect(two.id).toBe(`custom-graduate-${term}-2`);
    const r2 = { ...withOne, terms: withOne.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, two] } : t)) };
    expect(graduateCoursesOf(withOne)).toMatchObject({ count: 1, credits: 3, done: false });
    expect(graduateCoursesOf(r2)).toMatchObject({ count: 2, credits: 6, done: true, target: { courses: 2, credits: 6 } });
    const c0 = checkRoadmap(park, r0, cur);
    const c2 = checkRoadmap(park, r2, cur);
    expect(c2.projected?.report.total.earned).toBe(c0.projected?.report.total.earned);
    expect(c2.graduationTerm).toBe(c0.graduationTerm);
    expect(c2.problems).toEqual(c0.problems);
  });
});

describe('화면 값(features/grad/viewModel)', () => {
  it('김상상(기업ㆍ경제분석 + 경제금융투자): 경제학과가 가까운 학과, 세 트랙 판정과 근거 링크', () => {
    const r = roadmapFor(kim, draftPlan(kim, cur).terms);
    const vm = buildGradViewModel({ student: kim, report: assess(kim, cur).report, roadmap: r, cur });
    expect(vm.near.map((d) => d.name)).toContain('경제학과');
    expect(vm.myUnits.every((u) => u.linked)).toBe(true);
    expect(vm.tracks.map((t) => t.name)).toEqual(['조기트랙', '정규트랙1', '정규트랙2']);
    expect(vm.tracks[0].early?.lines).toHaveLength(4);
    expect(vm.tracks[1].early).toBeNull();
    expect(vm.departmentCount).toBe(28);
    expect(vm.fields.map((f) => f.field)).toEqual(['인문계열', '사회계열', '공학계열', '예・체능계열', '학과간 협동과정']);
    expect(vm.links[0].url).toBe('https://www.hansung.ac.kr/hansung/6216/subview.do');
    expect(vm.graduate.lead).toContain('대학원 과목 없음(필요 2과목 6학점)');
    expect(vm.lead.text).toContain('곳 있어요');
  });

  it('평점 문구는 계산 값 그대로(지금 3.64, 필요 3.3)', () => {
    const r = roadmapFor(kim, []);
    const report = { ...assess(kim, cur).report, gpaExact: 3.649 };
    const vm = buildGradViewModel({ student: { ...kim, completedTerms: 4 }, report, roadmap: r, cur, nav: { 7: null, 8: null } });
    expect(vm.tracks[0].gpaText).toBe('평점 조건 충족(지금 3.64, 필요 3.3)');
    expect(vm.tracks[1].gpaText).toBe('평점 조건 충족(지금 3.64, 필요 3.0)');
  });

  it('편입생을 켜면 세 트랙 모두 지원할 수 없어요', () => {
    const r = roadmapFor(song, []);
    const vm = buildGradViewModel({ student: song, report: assess(song, cur).report, roadmap: r, cur, transfer: true });
    expect(vm.tracks.every((t) => t.overall === 'blocked')).toBe(true);
    expect(vm.blockedText).not.toBeNull();
  });

  it('교수 자료가 있는 단위는 교수 수·전공 분야·공식 교수소개 링크, 이름은 없다', () => {
    const r = roadmapFor(park, []);
    const vm = buildGradViewModel({ student: park, report: assess(park, cur).report, roadmap: r, cur });
    const all = vm.fields.flatMap((f) => f.cards);
    const cs = all.find((c) => c.name === '컴퓨터공학과')!;
    const big = cs.units.find((u) => u.unitId === 'track-bigdata')!;
    expect(big.professors).toBe('교수 9명');
    expect(big.labSites).toBe('연구실 사이트가 있는 교수 3명');
    expect(big.fields).toContain('빅데이터응용');
    expect(big.facultyPage).toBe('https://www.hansung.ac.kr/Engineering/4895/subview.do');
    expect(all.find((c) => c.name === '이스포츠콘텐츠학과')!.noNear).not.toBeNull();
  });
});
