// 서비스 소개(/about, W-2): 연표는 업데이트 노트에서 고른 큰 변화만, 지어낸 항목이 없는지. 메뉴·바닥·기능 목록에 연결됐는지.
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import changes from '../src/data/changes/changes.json';
import { TIMELINE_REFS, aboutTimeline } from '../src/features/about/viewModel';
import { SCREEN_IDS } from '../src/features/demo/screens';
import { SCREEN_GROUP, groupFeatures } from '../src/features/hub/groups';
import { FOOTER_COLUMNS, GUEST_MENU } from '../src/features/hub/siteMenu';

describe('서비스 소개', () => {
  it('연표: 6~8개, 모두 업데이트 노트에 있는 제목 그대로, 오래된 것부터', () => {
    const t = aboutTimeline();
    expect(t.length).toBeGreaterThanOrEqual(6);
    expect(t.length).toBeLessThanOrEqual(8);
    expect(t.length).toBe(TIMELINE_REFS.length);
    for (const item of t) expect(changes.entries.some((e) => e.ref === item.ref && e.title === item.title), item.ref).toBe(true);
    expect(t[0]).toMatchObject({ ref: 'D-004~D-006', date: '11월 26일', title: 'HDH 시작' });
    const iso = t.map((x) => changes.entries.find((e) => e.ref === x.ref)!.date);
    expect(iso).toEqual([...iso].sort());
  });

  it('노트에 없는 항목은 건너뛴다(지어내지 않는다)', () => {
    expect(aboutTimeline([{ date: '2026-11-26', title: 'HDH 시작', ref: 'D-004~D-006' }])).toEqual([{ ref: 'D-004~D-006', date: '11월 26일', title: 'HDH 시작' }]);
    expect(aboutTimeline([])).toEqual([]);
  });

  it('화면 id·묶음·로그인 전 위 메뉴·바닥·기능 목록에 연결돼 있다', () => {
    expect(SCREEN_IDS).toContain('about');
    expect(SCREEN_GROUP.about).toBe('help');
    expect(GUEST_MENU.map((m) => ko.site.guestMenu[m.key])).toEqual(['서비스 소개', '기능', '자료 신뢰', '도움']);
    expect(FOOTER_COLUMNS.service.map((x) => x.screen)).toContain('about');
    expect(groupFeatures(false).help.some((f) => f.key === 'about' && f.screen === 'about')).toBe(true);
  });

  it('만든 사람들: 팀 이름과 역할만(세 역할)', () => {
    expect(ko.about.team.roles.map((r) => r.title)).toEqual(['기획·데이터', '계산 모듈·서버', '화면·사용성']);
  });
});
