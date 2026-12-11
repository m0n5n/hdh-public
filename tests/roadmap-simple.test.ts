// 진로 로드맵 단순화(D-015): 더보기 시트로 옮긴 기능이 모두 남아 있는지(옛 자리 → 새 자리), 학기 머리의 "확인 N" 배지,
// 과목 카드의 짧은 이수구분 글자, 머리의 판정 한 줄. 계산은 바꾸지 않았으므로 숫자는 기존 점검(checkRoadmap)·점검판과 같아야 한다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { DESTINATIONS } from '../src/features/demo/screens';
import { KIND_FILTERS, kindFilterLabel, roadmapMenu } from '../src/features/roadmap/menu';
import { buildRoadmapViewModel, shortKind } from '../src/features/roadmap/viewModel';
import { buildCheckPanel, verdictReasons } from '../src/features/roadmap/checkPanel';
import { checkRoadmap, draftPlan, type Roadmap } from '../src/lib/roadmap';
import { cur, kim, roadmapFor, song } from './fixtures';

const input = { isDept: false, representative: false, showPast: false, pastCount: 5, legendOpen: false };

describe('더보기 시트: 옛 자리의 기능이 모두 있다', () => {
  const groups = roadmapMenu(input);
  const items = groups.flatMap((g) => g.items);
  const ids = items.map((i) => i.id);

  it('세 묶음(이 로드맵으로 해 보기 / 다른 화면 / 보기 설정)', () => {
    expect(groups.map((g) => g.title)).toEqual([ko.roadmapSimple.groups.try, ko.roadmapSimple.groups.screens, ko.roadmapSimple.groups.view]);
  });

  it('머리 버튼(대표로 정하기·포트폴리오·상담 준비), 도구 8개, 초안 다시 채우기·지난 학기·색 안내가 모두 있다', () => {
    const old = ['representative', 'portfolio', 'prepare', 'roadmaps', 'explore', 'change', 'shared', 'overseas', 'navigate', 'timemachine', 'diploma-preview', 'refill', 'past', 'legend'];
    expect([...ids].sort()).toEqual([...old].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('다른 화면으로 가는 항목은 있는 화면이다(학과 소속은 트랙 추천 대신 전공 설계)', () => {
    for (const it of items) if (it.action.kind === 'go') expect(DESTINATIONS).toContain(it.action.screen);
    const dept = roadmapMenu({ ...input, isDept: true }).flatMap((g) => g.items);
    expect(dept.find((i) => i.id === 'explore')?.action).toEqual({ kind: 'go', screen: 'design' });
    expect(dept.find((i) => i.id === 'explore')?.label).toBe('전공 설계');
  });

  it('대표 로드맵이면 "대표로 정하기"는 없다', () => {
    const rep = roadmapMenu({ ...input, representative: true }).flatMap((g) => g.items);
    expect(rep.map((i) => i.id)).not.toContain('representative');
  });

  it('지난 학기 보기는 켜고 끄는 항목(글자가 바뀐다)', () => {
    const off = items.find((i) => i.id === 'past')!;
    expect(off.label).toBe('지난 학기 5개 보기');
    expect(off.pressed).toBe(false);
    const on = roadmapMenu({ ...input, showPast: true }).flatMap((g) => g.items).find((i) => i.id === 'past')!;
    expect(on.label).toBe('지난 학기 접기');
    expect(on.pressed).toBe(true);
  });

  it('필터 여섯 가지(옛 칩 6개)는 보기 설정의 고르기로, 기본은 전체', () => {
    expect(KIND_FILTERS).toEqual(['all', 'course', 'activity', 'program', 'external', 'overseas']);
    expect(KIND_FILTERS.map(kindFilterLabel)).toEqual(['전체 보기', '교과만 보기', '비교과만 보기', '학사제도만 보기', '교외활동만 보기', '해외만 보기']);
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
