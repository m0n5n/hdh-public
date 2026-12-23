// 트랙 추천(AL-1): 손으로 적은 점수 없이 이수 기록 · 과목표 · 직무 대응표에서 센 값인지, 지금 트랙이 학생의 실제 트랙과 같은지, 같은 입력이면 같은 결과인지.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { buildInitialRoadmap, JOB_OF } from '../src/features/demo/data';
import { buildRecommend, recommendBase, REC_SHOWN } from '../src/features/explore/viewModel';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { buildStudent } from '../src/lib/entry/build-student';
import { parseTranscript } from '../src/lib/entry/parse-transcript';
import { changeCredits, checkChangeWith } from '../src/lib/change';
import { itemRatios, rankTracks, recommendTracks, REC_WEIGHTS, scoreOf, type TrackCandidate } from '../src/lib/recommend';
import { inProgressOf, withInProgress } from '../src/lib/roadmap';
import { demoStudents, type DemoStudentId } from '../src/lib/school/demo';
import { choi, cur, han, kim, lee, song } from './fixtures';

const TODAY = '2026-12-23';
const directory = loadDirectory();
const roadmapOf = (id: DemoStudentId, s = demoStudents()[id]) => buildInitialRoadmap(id, s, undefined, TODAY);
const viewOf = (id: DemoStudentId, weights = REC_WEIGHTS) => {
  const student = demoStudents()[id];
  const roadmap = roadmapOf(id);
  return buildRecommend(recommendBase({ student, roadmap, cur, directory, fallbackJobId: JOB_OF[id] }), weights, student, roadmap, cur);
};
const ranked = (r: ReturnType<typeof recommendTracks>) => {
  if (r.kind !== 'ranked') throw new Error('순위가 있어야 한다');
  return r.candidates;
};
const trackStudents = (Object.keys(demoStudents()) as DemoStudentId[]).filter((id) => demoStudents()[id].slots.secondary);

describe('손으로 센 학점', () => {
  it('① 송바름 금융·데이터분석트랙(제1트랙) 21학점: 성적 나온 CTS0016 · R01F001 · R01F002(9) + 이번 학기 R01F004 · R013014 · R010012 · R010090(12)', () => {
    const c = ranked(recommendTracks(song, cur, { keywords: null, inProgress: inProgressOf(song, roadmapOf('song')) }));
    expect(c.find((x) => x.unitId === song.slots.primary)!.linked).toEqual({ earned: 21, required: 39, pending: 0 });
    // 제2트랙(기업ㆍ경제분석): CTS0013(3) + 이번 학기 R013009(3) = 6
    expect(c.find((x) => x.unitId === song.slots.secondary)!.linked.earned).toBe(6);
  });
  it('② 송바름 융합보안학과 15학점(모두 변경 확인): Y040015 · Y040001 · Y040002(9) + 이번 학기 Y040005 · Y040004(6)', () => {
    const c = ranked(recommendTracks(song, cur, { keywords: null, inProgress: inProgressOf(song, roadmapOf('song')) })).find((x) => x.unitId === 'dept-convergence-security')!;
    expect(c).toMatchObject({ role: null, planned: true, linked: { earned: 15, required: 39, pending: 15 } });
    expect(c.graduation).toMatchObject({ remainingBefore: 51, remaining: 42 });
  });
  it('③ 김상상(성적 나온 과목만): 제1트랙 8과목 24학점, 제2트랙 5과목 15학점. 한다온: 제1트랙 7과목 21학점, 제2트랙 3과목 9학점', () => {
    const earned = (s: typeof kim) => ranked(recommendTracks(s, cur, { keywords: null })).filter((x) => x.role).map((x) => [x.role, x.linked.earned]);
    expect(earned(kim)).toEqual([['primary', 24], ['secondary', 15]]);
    expect(earned(han)).toEqual([['primary', 21], ['secondary', 9]]);
  });
  it('성적 평균: 송바름의 제2트랙 과목표에 있는 과목은 모두 B+(CTS0013 · R01F001 · R01F002) → 3.5', () => {
    const c = ranked(recommendTracks(song, cur, { keywords: null })).find((x) => x.role === 'secondary')!;
    expect(c.grade).toEqual({ average: 3.5, courses: 3 });
  });
});

describe('트랙제 체험 학생 모두', () => {
  it('트랙제 학생이 4명보다 많다(이새로이 포함)', () => expect(trackStudents.length).toBeGreaterThanOrEqual(5));
  it.each(trackStudents)('%s: 화면의 현재(희망) 제1 · 제2트랙이 학생의 실제 트랙과 같고, 늘 보인다', (id) => {
    const s = demoStudents()[id];
    const v = viewOf(id);
    const tagged = v.rows.flatMap((x) => x.tags.filter((t) => /제[12]트랙$/.test(t.text)).map((t) => [t.text.slice(-4), x.id]));
    expect(Object.fromEntries(tagged)).toEqual({ 제1트랙: s.slots.primary, 제2트랙: s.slots.secondary });
    // 학교 시간표에 전공으로 나오지 않는 트랙은 새로 권하지 않는다
    for (const x of v.rows) if (!Object.values(s.slots).includes(x.id)) expect(directory.byUnit.get(x.id)?.notice ?? null, x.id).toBeNull();
  });
  it.each(trackStudents)('%s: 같은 입력이면 같은 결과', (id) => expect(viewOf(id)).toEqual(viewOf(id)));

  it.each(trackStudents.filter((id) => id !== 'lee'))('%s: 새 후보의 남은 학점 · 졸업 · 확인할 학점이 트랙 바꾸면?과 같다', (id) => {
    const s = demoStudents()[id];
    const roadmap = roadmapOf(id);
    const inProgress = inProgressOf(s, roadmap);
    for (const c of ranked(recommendTracks(s, cur, { keywords: null, inProgress })).filter((x) => !x.role).slice(0, 3)) {
      const request = { type: 'slot', role: 'secondary', unit: c.unitId } as const;
      const check = checkChangeWith(s, roadmap, request, cur);
      expect([c.graduation.remaining, c.graduation.term]).toEqual([check.after!.report.remaining.credits, check.graduation!.after]);
      expect(c.linked.pending).toBe(changeCredits(withInProgress(s, inProgress, cur), request, cur).pendingCredits);
    }
  });
});

describe('기록이 거의 없는 1학년', () => {
  it('이새로이: 순위 대신 목표와 맞는 트랙 3개와 먼저 들을 전공기초', () => {
    const v = viewOf('lee');
    expect(v.kind).toBe('starter');
    if (v.kind !== 'starter') return;
    expect(v.title).toBe('아직 비교할 기록이 없어요');
    expect(v.rows).toHaveLength(3);
    expect(v.rows.every((x) => x.match !== null)).toBe(true);
    expect(v.rows.some((x) => x.basics.startsWith('먼저 들을 전공기초: '))).toBe(true);
  });
  it('기록도 목표도 없으면 희망 트랙부터 학부 트랙을 보이고 점수를 만들지 않는다', () => {
    const r = recommendTracks({ ...lee, records: [] }, cur, { keywords: null });
    expect(r).toMatchObject({ kind: 'starter', hasGoal: false });
    if (r.kind === 'starter') expect(r.tracks.slice(0, 2).map((t) => t.unitId)).toEqual([lee.slots.primary, lee.slots.secondary]);
  });
});

describe('성적표를 넣은 학생', () => {
  it('붙여넣기로 만든 학생도 같은 기록이면 체험 학생과 이수 연계가 같다(이번 학기 과목 없이)', () => {
    const me = buildStudent(parseTranscript(readFileSync(join(__dirname, 'transcript/song-tab.txt'), 'utf8')), {
      displayName: '나',
      admissionYear: song.admissionYear,
      affiliation: song.affiliation,
      college: song.college,
      program: song.program,
      slots: song.slots,
    });
    const linked = (s: typeof song) => ranked(recommendTracks(s, cur, { keywords: ['보안'] })).filter((x) => x.role).map((x) => [x.unitId, x.linked.earned, x.grade?.courses]);
    expect(linked(me)).toEqual(linked(song));
  });
});

describe('점수 규칙', () => {
  const c = (patch: Partial<TrackCandidate>): TrackCandidate => ({
    unitId: 'a',
    role: null,
    planned: false,
    home: true,
    verdict: 'possible',
    linked: { earned: 39, required: 39, pending: 0 },
    grade: null,
    career: null,
    graduation: { remainingBefore: 65, remaining: 65, termBefore: 8, term: 8, totalCredits: 130 },
    ...patch,
  });
  it('근거가 없는 항목은 빼고 비중을 다시 나눈다: 이수 연계 1 × 30 + 졸업 영향 0.5 × 15 → 37.5 / 45 = 83점', () => {
    expect(itemRatios(c({}))).toEqual({ linked: 1, grade: null, career: null, graduation: 0.5 });
    expect(scoreOf(c({}))).toBe(83);
  });
  it('졸업이 한 학기 늦어지면 졸업 영향이 8/9로 준다', () => {
    expect(itemRatios(c({ graduation: { remainingBefore: 65, remaining: 65, termBefore: 8, term: 9, totalCredits: 130 } })).graduation).toBeCloseTo((0.5 * 8) / 9);
  });
  it('비중을 모두 0으로 두어도 멈추지 않는다. 점수가 같으면 지금 트랙이 먼저', () => {
    expect(scoreOf(c({}), { linked: 0, grade: 0, career: 0, graduation: 0 })).toBe(75);
    expect(rankTracks([c({ unitId: 'a' }), c({ unitId: 'b', role: 'primary' })]).map((x) => x.unitId)).toEqual(['b', 'a']);
  });
  it('비중을 바꾸면 순위가 바뀐다: 최다미는 진로 일치만 보면 제2트랙(VMDㆍ전시디자인)이 뒤로 간다', () => {
    const only = viewOf('choi', { linked: 0, grade: 0, career: 50, graduation: 0 });
    const base = viewOf('choi');
    if (only.kind !== 'ranked' || base.kind !== 'ranked') throw new Error();
    const rank = (v: typeof base) => v.rows.find((x) => x.id === choi.slots.secondary)!.rank;
    expect(rank(only)).toBeGreaterThan(rank(base));
  });
});

describe('화면 문장', () => {
  it('송바름: 결론 · 무엇을 보고 셌는지 · 이유가 센 값에서 나온다', () => {
    const v = viewOf('song');
    if (v.kind !== 'ranked') throw new Error();
    expect(v.basis).toBe('과목 28개와 목표 「금융 이상거래탐지(FDS) 분석가」로 셌어요');
    expect(v.rows.find((x) => x.id === song.slots.primary)!.why).toBe('들은 전공 21학점이 인정돼요');
    expect(v.rows.find((x) => x.id === 'dept-convergence-security')!.why).toBe('이수구분 변경이 받아들여지면 전공 15학점이 인정돼요 · 바꿔도 졸업 시기는 같아요');
    expect(v.rows.length + v.more.length).toBeGreaterThan(REC_SHOWN);
    expect(v.rows[0].items.map((i) => i.label)).toEqual(Object.values(ko.recommend.items));
  });
});
