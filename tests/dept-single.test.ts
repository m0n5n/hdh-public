// 학과 단일전공(D-065): 학과를 고르면 제2전공이 저절로 붙지 않고, 학과 이름으로도 찾는다. 졸업 시기는 비교과를 채우는 학기까지 센다(결정 76).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur } from '../src/features/demo/data';
import { buildCareerSearch, firstTracks, freshPairStudent, NONE, pickFromSearch, type PlaceOf } from '../src/features/explore/pairs';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { checkChange } from '../src/lib/change';
import { assess } from '../src/lib/engine';
import { buildStudent } from '../src/lib/entry/build-student';
import { parseTranscript } from '../src/lib/entry/parse-transcript';
import { recognizePoints, termsForPoints } from '../src/lib/extracurricular/carry';
import { pairUnits } from '../src/lib/pairs';
import { checkRoadmap, criticalPath, type Roadmap } from '../src/lib/roadmap';

const careers = loadTrackCareers();
const dir = loadDirectory();
const placeOf: PlaceOf = (id) => dir.byUnit.get(id);
const units = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null);
const firsts = firstTracks(units, null, placeOf);
const search = (q: string) => buildCareerSearch(careers, units, firsts, q);
const SEC = 'dept-convergence-security';
const AI = 'dept-crecon-2779';

describe('학과를 고르면', () => {
  it('제2전공을 붙이지 않는다: 진로로 찾아도, 이름으로 찾아도', () => {
    const byJob = search('보안').rows.find((r) => r.b === SEC && !r.a)!;
    expect(byJob.career).toContain('보안');
    for (const row of [byJob, search('융합보안학과').rows[0], search('AI응용학과').rows[0]]) expect(pickFromSearch(row, { careers, units, firsts, own: null })).toEqual({ a: row.b, b: NONE });
  });
  it('이미 다니는 학생에게는 제2전공 자리에 놓는다', () => {
    expect(pickFromSearch(search('융합보안학과').rows[0], { careers, units, firsts, own: 'track-bigdata' })).toEqual({ b: SEC });
  });
});

describe('이름으로 찾기', () => {
  it('학과와 트랙 이름의 일부로도 찾고, 띄어쓰기와 대소문자는 보지 않는다', () => {
    expect(search('융합보안').rows[0].b).toBe(SEC);
    expect(search('ai 응용 학과').rows[0].b).toBe(AI);
    expect(search('빅데이터트랙').rows[0].b).toBe('track-bigdata');
  });
  it('책자에 직업 이름이 없는 학과는 진출 분야를 보이고 직무를 지어내지 않는다', () => {
    const row = search('AI응용학과').rows[0];
    expect(row).toMatchObject({ career: null });
    expect(row.why).toContain('AI 시스템 분야');
  });
  it('종류만 적으면 찾지 않고, 같은 트랙이 두 번 나오지 않는다', () => {
    for (const q of ['트랙', '학과']) expect(search(q).rows, q).toEqual([]);
    for (const q of ['보안', '데이터', '디자인', 'AI']) {
      const keys = search(q).rows.map((r) => r.key);
      expect(new Set(keys).size, q).toBe(keys.length);
    }
  });
});

describe('비교과를 채우는 학기', () => {
  const rules = { perTermCap: 200, finalTermFrom: 8, finalTermCap: 400, carryOverCap: 200 };
  it('8학기째부터 한도가 다른 것을 센다', () => {
    expect(termsForPoints(rules, 0, 6)).toBe(0);
    expect(termsForPoints(rules, 600, 6)).toBe(2);
    expect(termsForPoints(rules, 800, 6)).toBe(3);
    expect(termsForPoints(rules, 800, 0)).toBe(4);
    expect(termsForPoints(rules, 200, 0, 100)).toBe(2);
    expect(recognizePoints([7, 8, 9].map((term) => ({ term, earned: 400 })), rules).reduce((n, r) => n + r.recognized, 0)).toBeGreaterThanOrEqual(800);
  });
  it('추가 학기의 비교과까지 세어야 채우는 계획은 점검 · 졸업 내비 · "왜?"가 모두 그 학기를 말한다', () => {
    const s = { ...freshPairStudent(SEC, null, 2024, placeOf), completedTerms: 6 };
    const plan = (points: Record<number, number>): Roadmap => ({ id: 'r', title: 't', slots: s.slots, additions: s.additions, program: s.program, terms: Object.entries(points).map(([term, p]) => ({ term: Number(term), items: [{ kind: 'activity', name: '비교과', points: p, status: 'planned' }] })), afterGraduation: [], representative: true, visibility: 'private', origin: { type: 'self' } }) as Roadmap;
    const near = { ...s, extracurricularPoints: 200 };
    const points = { 7: 200, 8: 400, 9: 200 };
    // 학점은 비어 있어도(빈 계획) 비교과만 다른 두 학생을 견준다
    const late = checkRoadmap(s, plan(points), cur);
    const inTime = checkRoadmap(near, plan(points), cur);
    expect([late.shortfall?.points, inTime.shortfall?.points]).toEqual([0, 0]);
    expect(late.graduationTerm).toBeGreaterThanOrEqual(9);
    expect(criticalPath(s, plan(points), cur).check?.graduationTerm).toBe(late.graduationTerm);
    expect(assess(s, cur).report.extracurricular.minTermsNeeded).toBe(3);
  });
  it('학점을 다 채운 계획: 8학기까지의 비교과로 되면 8학기, 9학기까지 세어야 하면 9학기. 전공 바꾸면?의 "지금"도 같다', () => {
    // 가상 성적표(6학기, 97학점). 이름과 학번은 없다
    const s = buildStudent(parseTranscript(readFileSync(new URL('./transcript/dept-security.txt', import.meta.url), 'utf8')), { displayName: '나', admissionYear: 2024, affiliation: '융합보안학과', college: '창의융합대학', program: 'deep', slots: { primary: SEC } });
    expect(assess(s, cur).report.total.earned).toBe(97);
    const termOf = (extracurricularPoints: number) => {
      const who = { ...s, extracurricularPoints };
      return { plan: checkRoadmap(who, buildInitialRoadmap('me', who), cur).graduationTerm, change: checkChange(who, { type: 'slot', role: 'primary', unit: AI }, cur).graduation?.before };
    };
    expect(termOf(200)).toEqual({ plan: 8, change: 8 });
    expect(termOf(0)).toEqual({ plan: 9, change: 9 });
  });
});
