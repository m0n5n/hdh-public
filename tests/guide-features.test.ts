// 사용 가이드(G-1): 기능 목록(src/data/guide/features.json)이 메뉴·화면과 어긋나지 않는지, 장면(scenes/*.json)이 형식에 맞는지.
// 메뉴에 있는데 목록에 없거나, 목록에 있는데 화면이 없으면 여기서 실패한다.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import raw from '../src/data/guide/features.json';
import { ko } from '../src/content/ko';
import { DESTINATIONS, screenOfDestination, SCREEN_IDS } from '../src/features/demo/screens';
import { allFeatures } from '../src/features/hub/groups';
import { siteMenu } from '../src/features/hub/siteMenu';
import { featureOfScreen, featuresByGroup, featuresOfChapter, GUIDE_FEATURES, loadFeatures } from '../src/features/guide/features';
import { CHAPTERS, chapterOf, loadChapters, targetsOf } from '../src/features/guide/scenes';
import { GUIDE_GROUPS, STAGE_SCREENS } from '../src/features/guide/schema';

// AN-4: 내린 기능도 되살릴 수 있게 기능 목록에는 남아 있다. 그래서 메뉴에 보이는 것(groupFeatures)이 아니라 전부(allFeatures)와 맞춰 본다
const hubKeys = (isDept: boolean) => Object.values(allFeatures(isDept)).flatMap((list) => list.map((f) => f.key));
/** 화면 id → app 폴더(주소) */
const NESTED: Record<string, string> = { home: '', 'consult-view': 'consult/view', 'plan-quick': 'plan/quick', 'help-features': 'help/features' };

describe('기능 목록(features.json)', () => {
  it('형식에 맞고, 기능마다 이름·한 줄 설명·누구에게·들어가는 곳·걸리는 시간·묶음·가이드 장이 있다', () => {
    const { list, groups } = loadFeatures();
    expect(Object.keys(groups)).toEqual([...GUIDE_GROUPS]);
    expect(list.length).toBeGreaterThanOrEqual(40);
    for (const f of list) {
      expect(f.name.length, f.key).toBeGreaterThan(1);
      expect(f.desc.length, f.key).toBeLessThanOrEqual(40);
      expect(f.who.length, f.key).toBeGreaterThan(3);
      expect(f.time, f.key).toMatch(/^\d+(초|분)$/);
    }
  });

  it('메뉴·묶음 화면의 기능(groups.ts)과 목록의 기능이 정확히 같다(트랙제·학과 소속)', () => {
    const listed = Object.keys(raw.features).sort();
    for (const isDept of [false, true]) expect([...new Set(hubKeys(isDept))].sort()).toEqual(listed);
    // 메뉴에 보이는 것은 모두 목록에 있다
    for (const g of siteMenu(false)) for (const i of g.items) expect(listed, i.key).toContain(i.key);
  });

  it('목록의 화면은 실제로 있는 화면이고(주소 폴더가 있다), groups.ts가 보내는 화면과 같다', () => {
    for (const f of GUIDE_FEATURES.list) {
      for (const s of [f.screen, f.deptScreen].filter((x): x is NonNullable<typeof x> => Boolean(x))) {
        expect(DESTINATIONS, f.key).toContain(s);
        const screen = screenOfDestination(s);
        expect(SCREEN_IDS, f.key).toContain(screen);
        expect(existsSync(`src/app/${NESTED[screen] ?? screen}/page.tsx`), `${f.key} → /${screen}`).toBe(true);
      }
    }
    for (const isDept of [false, true])
      for (const h of Object.values(allFeatures(isDept)).flat()) {
        const f = GUIDE_FEATURES.list.find((x) => x.hub && x.key === h.key)!;
        expect(isDept && f.deptScreen ? f.deptScreen : f.screen, h.key).toBe(h.screen);
      }
  });

  it('묶음: 시작하기는 메뉴 밖 기능(체험 학생·홈·성적표·검색), 나머지는 groups.ts의 묶음과 같다', () => {
    const by = featuresByGroup();
    expect(by.map((g) => g.title)).toEqual(['시작하기', '계획', '현황', '활동', '상담·도움']);
    expect(by[0].features.every((f) => !f.hub)).toBe(true);
    const groups = allFeatures(false);
    for (const g of ['plan', 'check', 'act', 'help'] as const) expect(by.find((x) => x.group === g)!.features.map((f) => f.key).sort(), g).toEqual(groups[g].map((f) => f.key).sort());
  });

  it('기능마다 가이드 장이 실제 장이다. 장마다 딸린 기능이 하나 이상 있다', () => {
    const ids = CHAPTERS.map((c) => c.id);
    for (const f of GUIDE_FEATURES.list) expect(ids, f.key).toContain(f.chapter);
    for (const id of ids) expect(featuresOfChapter(id).length, id).toBeGreaterThan(0);
  });

  it('화면 문구(기능 이름·한 줄 설명·"이럴 때 써요"·첫 화면 핵심 기능)는 이 목록에서 나온다', () => {
    for (const [k, f] of Object.entries(raw.features)) {
      expect(ko.hub.features[k as keyof typeof ko.hub.features]).toEqual({ name: f.name, desc: f.desc });
      expect(ko.hub.uses[k as keyof typeof ko.hub.uses]).toEqual(f.uses);
    }
    for (const [k, c] of Object.entries(raw.landing)) {
      expect(ko.landing.core[k as keyof typeof ko.landing.core]).toEqual({ title: c.title, line: c.line });
      expect(Object.keys(raw.features), k).toContain(c.feature);
    }
  });

  it('화면 → 기능: 이수 현황 화면은 "이수 현황", 사용 가이드 화면은 "사용 가이드". 목록에 없는 화면은 null', () => {
    expect(featureOfScreen('status')?.name).toBe('이수 현황');
    expect(featureOfScreen('guide')?.name).toBe('사용 가이드');
    expect(featureOfScreen('requirements')?.key).toBe('requirements');
    expect(featureOfScreen('admin')).toBeNull();
  });
});

describe('장면(scenes/*.json)', () => {
  it('장 9개: 시작하기 → 성적표 → 질문 3개 → 로드맵 → 시간표 → 트랙 변경 → 이수 현황 → 비교과 → 상담. 장마다 단계 3~5개', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual(['start', 'transcript', 'quick', 'roadmap', 'timetable', 'change', 'status', 'activities', 'consult']);
    for (const c of CHAPTERS) {
      expect(c.steps.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.steps.length, c.id).toBeLessThanOrEqual(5);
      expect(new Set(c.steps.map((s) => s.id)).size, c.id).toBe(c.steps.length);
    }
    expect(chapterOf('change').title).toBe('트랙 바꾸면?');
    expect(chapterOf('없는장').id).toBe('start');
  });

  it('자막은 한 단계 한 문장, 40자 안팎(45자 이하), "~요."로 끝난다', () => {
    for (const c of CHAPTERS)
      for (const s of c.steps) {
        expect(s.caption.length, `${c.id}:${s.id}`).toBeLessThanOrEqual(45);
        expect(s.caption, `${c.id}:${s.id}`).toMatch(/요\.$/);
        expect(s.caption.slice(0, -1), `${c.id}:${s.id}`).not.toMatch(/[.!?]/);
      }
  });

  it('체험 학생만 쓴다. 보여 줄 화면은 장면 틀이 그릴 수 있는 화면이다', () => {
    for (const c of CHAPTERS) {
      expect(Object.keys(ko.demoStudents), c.id).toContain(c.student);
      for (const s of c.steps) expect(STAGE_SCREENS as readonly string[], `${c.id}:${s.id}`).toContain(screenOfDestination(s.screen));
    }
  });

  it('앞 단계를 잇는 단계(continue)는 장의 첫 단계가 아니고, 로그인 전 여부가 앞 단계와 같거나 앞 단계에서 실제로 눌러 넘어온다', () => {
    for (const c of CHAPTERS) {
      expect(c.steps[0].continue, c.id).toBeFalsy();
      c.steps.forEach((s, i) => {
        if (!s.continue) return;
        const prev = c.steps[i - 1];
        const moved = prev.actions.some((a) => a.type === 'click' && a.real);
        expect(moved || (prev.guest === s.guest && prev.screen === s.screen), `${c.id}:${s.id}`).toBe(true);
      });
    }
  });

  it('틀린 장면은 읽을 때 걸러진다(단계 2개, 모르는 동작)', () => {
    const ok = { id: 'x', title: '시험', lead: '시험 장이에요', student: 'song', learned: ['하나를 배워요', '둘을 배워요'], steps: [1, 2, 3].map((n) => ({ id: `s${n}`, screen: 'home', caption: '홈에서 졸업 시기를 봐요.', actions: [{ type: 'move', target: 'home-plan' }] })) };
    expect(loadChapters([ok])).toHaveLength(1);
    expect(() => loadChapters([{ ...ok, steps: ok.steps.slice(0, 2) }])).toThrow();
    expect(() => loadChapters([{ ...ok, steps: ok.steps.map((s) => ({ ...s, actions: [{ type: 'fly', target: 'x' }] })) }])).toThrow();
    expect(targetsOf(loadChapters([ok])[0]).map((t) => t.target)).toEqual(['home-plan', 'home-plan', 'home-plan']);
  });
});
