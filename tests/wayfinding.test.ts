// 길 안내는 두 겹(AC-2 → AK-1): 위 메뉴 다섯 · 화면 안 탭 한 줄(위 메뉴마다 둘) · 전체 메뉴의 "더 보기" 묶음 둘 · 카드 화면(비교하기 · 만약에 · 실험실).
// 기능을 지우지 않았는지(모든 화면에 길이 있는지), 옛 주소가 그대로인지, 홈 "지금 할 일" 한 구역의 순서를 본다.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { DESTINATIONS, MERGED, SCREEN_IDS, screenOfDestination, type Destination } from '../src/features/demo/screens';
import { groupFeatures } from '../src/features/hub/groups';
import { OLD_TAB_MOVES, SCREEN_TOP, TOP, TOP_IDS, activeTabOf, isDeep, moreGroups, sectionTabs, tabsOf, topItems, topName, trackSwitch, whereOf } from '../src/features/hub/wayfinding';
import { nowRows, type CycleRow, type HomeTodo, type SoonRow } from '../src/features/home/viewModel';
import { screenDocs } from '../src/features/search/viewModel';
import { buildSearchIndex, searchDocs } from '../src/lib/search';

describe('위 메뉴 다섯', () => {
  it('홈 · 로드맵 · 졸업 · 비교과 · 상담, 누르면 바로 가는 곳이 있다', () => {
    expect(TOP_IDS.map(topName)).toEqual(['홈', '로드맵', '졸업', '비교과', '상담']);
    for (const id of TOP_IDS) expect(DESTINATIONS).toContain(TOP[id].to);
    expect(topItems().map((x) => x.name)).toEqual(TOP_IDS.map(topName));
    for (const x of topItems()) expect(x.desc.length).toBeGreaterThan(0);
  });

  it('모든 화면이 표에 있고, 위 메뉴가 가는 화면은 자기 자신에 밑줄', () => {
    for (const s of SCREEN_IDS) expect(SCREEN_TOP).toHaveProperty(s);
    for (const id of TOP_IDS) expect(SCREEN_TOP[screenOfDestination(TOP[id].to)]).toBe(id);
  });

  it('예전 4묶음 화면이 가는 곳: 계획 → 로드맵, 현황 → 졸업요건, 활동 → 비교과, 상담 → 상담, 나머지 도움은 전체 메뉴', () => {
    expect(SCREEN_TOP.roadmap).toBe('roadmap');
    expect(SCREEN_TOP.change).toBe('roadmap');
    expect(SCREEN_TOP.status).toBe('grad');
    expect(SCREEN_TOP.navigate).toBe('grad');
    expect(SCREEN_TOP.notices).toBe('activities');
    expect(SCREEN_TOP.consult).toBe('consult');
    for (const s of ['guide', 'help-features', 'glossary', 'sources', 'settings', 'my-data', 'privacy', 'changes', 'about'] as const) expect(isDeep(s)).toBe(true);
    expect(isDeep('roadmap')).toBe(false);
  });
});

describe('화면 안 탭 한 줄', () => {
  for (const isDept of [false, true]) {
    it(`늘 보이는 탭은 4개까지 + 더 보기(${isDept ? '학과 소속' : '트랙제'})`, () => {
      for (const id of TOP_IDS) {
        const tabs = sectionTabs(id, isDept);
        if (!tabs) continue;
        expect(tabs.main.length).toBeLessThanOrEqual(4);
        for (const t of [...tabs.main, ...tabs.more]) {
          expect(DESTINATIONS).toContain(t.to);
          // 탭이 가는 화면은 그 위 메뉴에 속한다(밑줄이 옮겨 가지 않는다)
          expect(SCREEN_TOP[screenOfDestination(t.to)]).toBe(id);
        }
        expect(new Set([...tabs.main, ...tabs.more].map((t) => t.to)).size).toBe(tabs.main.length + tabs.more.length);
      }
    });
  }

  it('AN-4: 카드만 있던 첫 화면(비교하기 · 만약에) 대신 실제 화면이 바로 탭이다. 로드맵은 셋(D-085)', () => {
    const labels = TOP_IDS.flatMap((id) => sectionTabs(id, false)?.main.map((t) => t.label) ?? []);
    expect(labels).toEqual(['내 로드맵', '트랙', '선배 로드맵', '졸업요건', '졸업 내비', '재수강', '물어보기', '상담 카드']);
    expect(TOP_IDS.flatMap((id) => sectionTabs(id, false)?.more.map((t) => t.label) ?? [])).toEqual(['휴학하면?']);
    expect(sectionTabs('roadmap', true)?.main.map((t) => t.label)).toEqual(['내 로드맵', '전공', '선배 로드맵']);
  });

  it('트랙 조합과 트랙 바꾸면?은 "트랙" 탭 하나(D-085): 처음 고르는 학생은 조합부터, 들은 과목이 있으면 바꾸기부터. 안에서 두 화면을 오간다', () => {
    expect(sectionTabs('roadmap')!.main[1].to).toBe('explore');
    expect(sectionTabs('roadmap', true)!.main[1].to).toBe('design');
    expect(sectionTabs('roadmap', false, true)!.main[1].to).toBe('change');
    for (const s of ['explore', 'change'] as const) expect(trackSwitch(s)!.map((t) => t.label)).toEqual(['트랙 조합', '트랙 바꾸면?']);
    expect(trackSwitch('design', true)!.map((t) => t.to)).toEqual(['design', 'change']);
    expect(trackSwitch('roadmap')).toBeNull();
  });

  it('옛 탭 주소는 새 자리의 탭이 켜진다(리다이렉트 표)', () => {
    expect(activeTabOf('status', 'status')).toBe('requirements');
    expect(activeTabOf('consult', 'questions')).toBe('consult');
    expect(activeTabOf('change', 'change')).toBe('change');
    expect(activeTabOf('roadmap', 'shared')).toBe('shared');
    expect(activeTabOf('navigate', 'timemachine')).toBe('timemachine');
    expect(activeTabOf('roadmap', 'roadmap')).toBe('roadmap');
    for (const m of OLD_TAB_MOVES) if (m.tab) expect(DESTINATIONS).toContain(m.tab);
  });

  it('홈에는 탭이 없고, 할 일 화면만 두 탭. 깊은 화면에는 탭이 없다', () => {
    expect(tabsOf('home')).toBeNull();
    expect(tabsOf('todo')!.main.map((t) => t.to)).toEqual(['todo', 'calendar']);
    expect(tabsOf('sources')).toBeNull();
    // 졸업요건 첫 화면은 아래 접힌 칸에서 가고, 간 화면에는 돌아올 탭이 있다
    expect(tabsOf('status')).toBeNull();
    for (const s of ['navigate', 'retake'] as const) expect(tabsOf(s)!.main[0].to).toBe('requirements');
  });
});

describe('전체 메뉴와 길', () => {
  it('"더 보기" 묶음은 3개 이하이고 화면마다 한 줄 설명이 있다', () => {
    const groups = moreGroups();
    expect(groups.length).toBeLessThanOrEqual(3);
    for (const g of groups) for (const it of g.items) expect(it.desc.length, it.name).toBeGreaterThan(0);
  });

  for (const isDept of [false, true]) {
    it(`기능을 지우지 않았다: 기능 목록의 모든 화면에 길이 있다(${isDept ? '학과 소속' : '트랙제'})`, () => {
      const all = groupFeatures(isDept);
      for (const f of [...all.plan, ...all.check, ...all.act, ...all.help]) {
        if (!f.screen) continue;
        expect(whereOf(f.screen, isDept), `${f.key} → ${f.screen}`).not.toBeNull();
      }
    });
  }

  it('위치 한 줄: 탭이 된 화면은 위 메뉴 이름만, 전체 메뉴 > 도움·자료, 내린 화면은 없음', () => {
    expect(whereOf('roadmap', false)).toBe('로드맵');
    expect(whereOf('change', false)).toBe('로드맵');
    expect(whereOf('compare', false)).toBeNull();
    expect(whereOf('liberal-bingo', false)).toBeNull();
    expect(whereOf('roadmaps', false)).toBe('로드맵 > 내 로드맵');
    expect(whereOf('portfolio', false)).toBe('로드맵 > 내보내기');
    expect(whereOf('community', false)).toBe('상담 > 물어보기');
    expect(whereOf('timemachine', false)).toBe('졸업 > 더 보기');
    expect(whereOf('glossary', false)).toBe('전체 메뉴 > 도움·자료');
  });

  it('옛 주소는 그대로: 합친 화면의 옛 주소 표와 화면 id가 그대로 있다', () => {
    expect(MERGED.requirements.oldPath).toBe('/requirements');
    for (const s of ['plan', 'check', 'act', 'help', 'status', 'navigate', 'career', 'compare'] as const) expect(SCREEN_IDS).toContain(s);
  });
});

describe('검색: 옛 이름·평소 말로 찾아지고 결과에 위치가 보인다', () => {
  const all = groupFeatures(false);
  const groups = (['plan', 'check', 'act', 'help'] as const).map((g) => ({
    title: ko.hub.groups[g].name,
    items: all[g].filter((f) => f.screen).map((f) => ({ key: f.key, id: f.screen as string, name: ko.hub.features[f.key].name, desc: ko.hub.features[f.key].desc })),
  }));
  const docs = screenDocs(groups, (id) => whereOf(id as Destination, false));
  const ix = buildSearchIndex(docs);
  const titles = (q: string) => searchDocs(ix, q).flatMap((g) => g.hits.map((h) => h.doc.title));

  it.each([
    ['이수 현황', '이수 현황'],
    ['학점', '이수 현황'],
    ['휴학', '휴학 타임머신'],
    ['백업', '내 데이터'],
  ])('"%s" → %s', (q, title) => {
    expect(titles(q)).toContain(title);
  });

  it('결과 한 줄 = 한 줄 설명 · 위치', () => {
    expect(docs.find((d) => d.id === 'screen:compare')).toBeUndefined();
    expect(docs.find((d) => d.id === 'screen:glossary')!.sub).toBe('학사 용어 풀이 · 전체 메뉴 > 도움·자료');
  });
});

describe('홈 "지금 할 일" 한 구역', () => {
  const soon = (id: string, daysLeft: number): SoonRow => ({ id, kind: 'recruit-deadline', kindLabel: '', title: id, when: '', date: '', to: 'activities', unread: true, urgent: daysLeft <= 2, deadline: true, daysLeft, ids: [id], dday: daysLeft === 0 ? 'D-day' : `D-${daysLeft}`, go: 'todo' }) as SoonRow;
  const todo = (id: string, urgent = false): HomeTodo => ({ id, title: id, reason: '', to: 'roadmap', urgent });
  const check = (id: string, done = false, past = false): CycleRow => ({ id, label: id, to: 'todo', done, date: null, past });

  it('마감(가까운 순) → 할 일(급한 것 먼저) → 체크. 앞 3줄만, 나머지는 +n', () => {
    const v = nowRows([soon('b', 5), soon('a', 1)], [todo('t1'), todo('t2', true)], { rows: [check('c1'), check('c2', true), check('c3', false, true)] }, 3);
    expect(v.rows.map((r) => r.id)).toEqual(['due:a', 'due:b', 'todo:t2']);
    // 체크한 것과 지난 것은 세지 않는다
    expect(v.total).toBe(5);
    expect(v.more).toBe(2);
    expect(v.rows[0].chip).toBe('비교과');
    expect(v.rows[2].chip).toBe('할 일');
  });

  it('마감이 3개 넘어도 한 줄은 내 할 일(급한 것)', () => {
    const v = nowRows([soon('a', 0), soon('b', 4), soon('c', 5), soon('d', 6)], [todo('t1'), todo('t2', true)], { rows: [] }, 3);
    expect(v.rows.map((r) => r.id)).toEqual(['due:a', 'due:b', 'todo:t2']);
    expect(v.total).toBe(6);
    expect(v.more).toBe(3);
  });

  it('아무것도 없으면 빈 목록', () => {
    expect(nowRows([], [], { rows: [] })).toEqual({ rows: [], total: 0, more: 0 });
  });
});
