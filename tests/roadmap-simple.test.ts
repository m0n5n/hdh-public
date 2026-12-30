// 진로 로드맵 단순화(D-015 → AO-2): 더보기는 다섯 개만, 뺀 것은 탭에 있는지, 학기 머리의 "확인 N" 배지,
// 과목 카드의 짧은 이수구분 글자, 머리의 판정 한 줄. 계산은 바꾸지 않았으므로 숫자는 기존 점검(checkRoadmap)·점검판과 같아야 한다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { sectionTabs } from '../src/features/hub/wayfinding';
import { roadmapMenu, simpleMenu } from '../src/features/roadmap/menu';
import { buildRoadmapViewModel, shortKind } from '../src/features/roadmap/viewModel';
import { buildCheckPanel, verdictReasons } from '../src/features/roadmap/checkPanel';
import { checkRoadmap, draftPlan, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, song } from './fixtures';

describe('더보기(AO-2): 다섯 개만', () => {
  const ids = (representative: boolean) => roadmapMenu({ representative }).map((i) => i.id);

  it('내보내기 · 시간표 · 졸업 점검 · 새로 만들기 · 기준과 출처. 다른 곳에 이미 있는 것은 넣지 않는다', () => {
    expect(ids(true)).toEqual(['export', 'timetable', 'check', 'create', 'basis']);
  });

  it('대표가 아닌 로드맵에만 "대표로 정하기"가 있다', () => {
    expect(ids(false)).toContain('representative');
    expect(ids(true)).not.toContain('representative');
  });

  it('뺀 화면은 로드맵 탭에 있다: 트랙 조합(학과는 전공 설계) · 트랙 바꾸면? · 선배 로드맵', () => {
    expect(sectionTabs('roadmap')?.main.map((t) => t.to)).toEqual(['roadmap', 'explore', 'change', 'shared']);
    expect(sectionTabs('roadmap', true)?.main.map((t) => t.to)).toEqual(['roadmap', 'design', 'change', 'shared']);
  });
});

describe('간단히 보기의 더보기(AO-5): 화면에서 뺀 것이 모두 메뉴에 있다', () => {
  const ids = (building: boolean, isDept = false) => simpleMenu({ representative: true, building, isDept }).map((i) => i.id);
  it('전체 학기 · 남은 과목 · 졸업 뒤 길 · 다시 배치 · 화면 탭 셋 · 로드맵 목록과 원래 다섯', () => {
    expect(ids(false)).toEqual(['all', 'remaining', 'after', 'auto', 'export', 'timetable', 'check', 'create', 'basis', 'explore', 'change', 'shared', 'roadmaps']);
    for (const t of sectionTabs('roadmap')!.main.slice(1)) expect(ids(false)).toContain(t.to);
    for (const t of sectionTabs('roadmap', true)!.main.slice(1)) expect(ids(false, true)).toContain(t.to);
  });
  it('짜는 중에는 졸업 뒤 길과 다시 배치를 넣지 않는다', () => {
    expect(ids(true)).not.toContain('after');
    expect(ids(true)).not.toContain('auto');
  });
});

describe('과목 카드의 짧은 이수구분 글자', () => {
  it('전공 셋은 두 글자, 교양 셋은 교양, 일반선택은 일선, 표에 없는 이름은 그대로', () => {
    expect(['전공기초', '전공필수', '전공선택', '교양필수', '선택필수교양', '교양', '일반선택', 'K-MOOC'].map(shortKind)).toEqual(['전기', '전필', '전선', '교양', '교양', '교양', '일선', 'K-MOOC']);
  });
});

describe('학기 머리의 "확인 N" 배지', () => {
  const kimRoadmap = roadmapFor(kim, draftPlan(kim, cur).terms);

  it('배지 수 = 그 학기 경고 수(+ 시험 몰림). 경고가 없으면 0', () => {
    const check = checkRoadmap(kim, kimRoadmap, cur);
    const vm = buildRoadmapViewModel(check, kimRoadmap, cur);
    for (const t of vm.terms) expect(t.badge.count).toBe(t.problems.length + (t.exam?.crowded ? 1 : 0));
  });

  it('학기 한도를 넘으면 빨강 계열(urgent), 과목만 늦게 넣은 경고는 urgent가 아니다', () => {
    const term = kim.completedTerms + 1;
    const t0 = kimRoadmap.terms.find((t) => t.term === term)!;
    // 한도(18학점)를 넘게 같은 학기에 과목 칸을 더한다
    const over: Roadmap = { ...kimRoadmap, terms: kimRoadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t0.items, { kind: 'credits' as const, area: 'free' as const, credits: 12 }] } : t)) };
    const vm = buildRoadmapViewModel(checkRoadmap(kim, over, cur), over, cur);
    const row = vm.terms.find((t) => t.term === term)!;
    expect(row.over).toBe(true);
    expect(row.badge.urgent).toBe(true);
    expect(row.badge.count).toBeGreaterThan(0);
    const calm = buildRoadmapViewModel(checkRoadmap(kim, kimRoadmap, cur), kimRoadmap, cur).terms.find((t) => t.term === term)!;
    expect(calm.badge.urgent).toBe(calm.over);
  });
});

describe('머리의 판정 한 줄', () => {
  it('송바름: "이대로면 (졸업 연월) · (가장 큰 까닭) 외 N"이고 까닭은 점검판 판정과 같다', () => {
    const r = roadmapFor(song, draftPlan(song, cur).terms);
    const v = buildCheckPanel({ student: song, roadmap: r, cur });
    const reasons = verdictReasons(v.check);
    if (v.verdict.tone === 'ok') {
      expect(v.headline).toMatch(/^이대로면 \d{4}년 \d{1,2}월 졸업 가능$/);
    } else {
      expect(v.headline.startsWith('이대로면 ')).toBe(true);
      expect(v.headline).toContain(reasons[0]);
      expect(v.verdict.text).toContain(reasons[0]);
      if (reasons.length > 1) expect(v.headline.endsWith(` 외 ${reasons.length - 1}`)).toBe(true);
    }
  });

  it('김상상: 요건을 다 채우면 졸업 가능 한 줄', () => {
    const r = roadmapFor(kim, draftPlan(kim, cur).terms);
    const v = buildCheckPanel({ student: kim, roadmap: r, cur });
    if (v.verdict.tone === 'ok') expect(v.headline).toBe(ko.roadmapSimple.headline.ok(v.verdict.text.replace(' 졸업 가능', '')));
    else expect(v.headline.startsWith('이대로면 ')).toBe(true);
  });
});
