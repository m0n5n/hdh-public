// 비교과 포인트 붙여넣기(lib/entry/parse-points.ts)와 목표 직무 목록(features/entry/viewModel.ts jobGroups)
import { describe, expect, it } from 'vitest';
import { jobGroups, pickedJob, pointsPasteView } from '../src/features/entry/viewModel';
import { jobById, loadJobs } from '../src/lib/career';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { parsePoints } from '../src/lib/entry/parse-points';
import { cur } from './fixtures';

const read = (points: number) => ({ kind: 'read', points });
const NONE = { kind: 'none' };

describe('비교과 포인트 붙여넣기: 가상 숫자, 칸 이름은 학교 화면의 6칸', () => {
  it('이름 옆에 숫자', () => {
    expect(parsePoints('졸업 인정 640')).toEqual(read(640));
    expect(parsePoints('졸업인정 비교과포인트 : 1,015점')).toEqual(read(1015));
    expect(parsePoints('이번 학기 취득\t60\n전체 누적\t700\n졸업 인정\t640')).toEqual(read(640));
    expect(parsePoints('이번 학기 취득 60 졸업 인정 640 소멸 0')).toEqual(read(640));
    expect(parsePoints('졸업 인정 640 / 800')).toEqual(read(640));
    expect(parsePoints('졸업 인정 0점')).toEqual(read(0));
  });
  it('이름 아래 · 위에 숫자', () => {
    expect(parsePoints('비교과 포인트\n이번 학기 취득\n60\n졸업 인정\n640\n소멸\n0')).toEqual(read(640));
    expect(parsePoints('60\n이번 학기 취득\n640\n졸업 인정\n0\n소멸')).toEqual(read(640));
  });
  it('머리 줄과 값 줄', () => {
    expect(parsePoints('이번 학기 취득\t지난 학기 이월\t전체 누적\t졸업 인정\n60\t0\t700\t640')).toEqual(read(640));
  });
  it('숫자만 복사', () => {
    expect(parsePoints(' 640점 ')).toEqual(read(640));
    expect(parsePoints('640')).toEqual(read(640));
  });
  it('확실하지 않으면 읽지 않는다', () => {
    // 위아래에 모두 숫자가 있다
    expect(parsePoints('60\n이번 학기 취득\n640\n졸업 인정\n0\n소멸\n1')).toEqual(NONE);
    // 이름만 먼저, 숫자만 나중에
    expect(parsePoints('이번 학기 취득\n졸업 인정\n60\n640')).toEqual(NONE);
    // 학기별 표
    expect(parsePoints('취득\t졸업 인정\n180\t180\n220\t200')).toEqual(NONE);
    expect(parsePoints('학기\t취득\t졸업 인정\n2024-1\t180\t180')).toEqual(NONE);
    // 숫자가 이름 앞에 있는 한 줄
    expect(parsePoints('60 이번 학기 취득 640 졸업 인정 0 소멸')).toEqual(NONE);
    // 서로 다른 숫자가 둘
    expect(parsePoints('졸업 인정 640\n졸업 인정 600')).toEqual(NONE);
    // 졸업 기준 · 남은 점수는 내 점수가 아니다
    expect(parsePoints('졸업 인정 기준 800점')).toEqual(NONE);
    expect(parsePoints('졸업 인정까지 남은 포인트 160')).toEqual(NONE);
    // 날짜 · 학기
    expect(parsePoints('졸업 인정 2026-2학기')).toEqual(NONE);
    // 활동 목록은 더하지 않는다
    expect(parsePoints('취업 특강\t10\n독서 모임\t30')).toEqual(NONE);
    expect(parsePoints('')).toEqual(NONE);
  });
  it('전체 누적만 있으면 채우지 않고 알린다', () => {
    expect(parsePoints('전체 누적 700')).toEqual({ kind: 'total', total: 700 });
    expect(pointsPasteView('전체 누적 700')).toMatchObject({ points: null, ok: false });
  });
  it('화면 값', () => {
    expect(pointsPasteView('  ')).toBeNull();
    expect(pointsPasteView('졸업 인정 640')).toEqual({ points: 640, note: '졸업 인정 640점을 넣었어요. 다르면 고쳐 주세요', ok: true });
    expect(pointsPasteView('안녕하세요')).toMatchObject({ points: null, ok: false });
  });
});

describe('목표 직무 목록', () => {
  const careers = loadTrackCareers();
  const groups = (...ids: (string | undefined)[]) => jobGroups(cur, careers, loadJobs(), ids);

  it('융합보안학과: 책자 진로 12개가 먼저, 그다음 추천 직무 7개', () => {
    const [dept, general, ...rest] = groups('dept-convergence-security', undefined);
    expect(rest).toEqual([]);
    expect(dept).toMatchObject({ title: '융합보안학과 진로(트랙가이드북)', hidden: 6, fields: null });
    expect(dept.jobs.map((j) => j.name)).toEqual(careers.byUnit.get('dept-convergence-security')!.jobs);
    expect(dept.jobs).toHaveLength(12);
    expect(general.jobs.map((j) => j.id)).toEqual(loadJobs().map((j) => j.id));
  });
  it('모든 전공: 같은 이름이 두 번 나오지 않고, 고른 진로는 로드맵의 목표로 읽힌다', () => {
    const ids = [...careers.byUnit.keys()];
    for (const a of ids)
      for (const b of ids) {
        const jobs = groups(a, b).flatMap((g) => g.jobs);
        expect(new Set(jobs.map((j) => j.name)).size, `${a} + ${b}`).toBe(jobs.length);
      }
    for (const j of groups(...ids).flatMap((g) => g.jobs)) expect(jobById(j.id)?.name).toBe(j.name);
  });
  it('직업 이름이 없는 학과는 진출 분야를 보이고, 책자에 없는 전공은 추천 직무만', () => {
    const [ai] = groups('dept-crecon-2779');
    expect(ai.jobs).toEqual([]);
    expect(ai.fields).toBe('진출 분야: AI 시스템 분야 · ICT 기술 융합 분야 · 데이터 분석 과학 분야');
    expect(groups('track-engineering-4980').map((g) => g.key)).toEqual(['general']);
    expect(groups('', undefined).map((g) => g.key)).toEqual(['general']);
  });
  it('트랙을 바꾸면 앞 트랙의 진로는 고른 것이 아니다', () => {
    const id = groups('dept-convergence-security')[0].jobs[0].id;
    expect(pickedJob(groups('dept-convergence-security'), id)?.name).toBe('시스템 보안 전문가');
    expect(pickedJob(groups('dept-crecon-2779'), id)).toBeNull();
  });
});
