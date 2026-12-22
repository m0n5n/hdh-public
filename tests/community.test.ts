// 조합별 커뮤니티: 가상 예시 글의 사실 확인(과목표와 대조), 쓴 글 · 댓글 · 가리기 · 지우기, 시간 문장
import { describe, expect, it } from 'vitest';
import { COMMUNITY_EXAMPLES, comboKey } from '../src/features/community/examples';
import { EMPTY_COMMUNITY, addPost, addReply, agoText, buildCommunityView, hidePost, removePost, showHidden } from '../src/features/community/viewModel';
import { choi, cur, han, kim, lee, lim, oh, park, song } from './fixtures';

const NOW = 1_800_000_000_000;
const SONG = 'track-sclscn-5290+track-biz-econ';

describe('가상 예시 글', () => {
  it('체험 학생 8명 모두 자기 조합의 예시 글이 2개 이상 있다', () => {
    for (const s of [lee, park, kim, han, choi, song, oh, lim]) expect(COMMUNITY_EXAMPLES[comboKey(s.slots)]?.length ?? 0, comboKey(s.slots)).toBeGreaterThanOrEqual(2);
  });
  it('글에 나온 과목은 그 조합의 과목표에 있고, "1학기에만"은 개설 학기와 같다', () => {
    for (const [combo, posts] of Object.entries(COMMUNITY_EXAMPLES)) {
      const byName = new Map(combo.split('+').flatMap((u) => cur.units.get(u)!.versions.at(-1)!.courses.map((c) => [cur.catalog.get(c.code)!.name, c.code] as const)));
      for (const p of posts) {
        const names = [...[p.body, ...p.replies].join(' ').matchAll(/「([^」]+)」/g)].map((m) => m[1]);
        for (const n of names) expect(byName.has(n), `${p.id}: ${n}`).toBe(true);
        const only = [p.body, ...p.replies].join(' ').match(/([12])학기에만/);
        if (only) for (const n of [...p.body.matchAll(/「([^」]+)」/g)].map((m) => m[1])) expect(cur.catalog.get(byName.get(n)!)!.offered, `${p.id}: ${n}`).toEqual([Number(only[1])]);
      }
    }
  });
  it('예시 글 id는 겹치지 않는다', () => {
    const ids = Object.values(COMMUNITY_EXAMPLES).flat().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('쓴 글', () => {
  const view = (s = EMPTY_COMMUNITY, me = 'song', now = NOW) => buildCommunityView(s, { combo: SONG, me, now });
  const written = addPost(EMPTY_COMMUNITY, { combo: SONG, by: 'song', body: '  첫 글이에요  ', at: NOW });

  it('쓴 글은 맨 위에 "나"로, 예시 글은 가상 예시로 나온다', () => {
    const v = view(written);
    expect(v.posts[0]).toMatchObject({ who: '나', when: '방금', body: '첫 글이에요', mine: true, example: false });
    expect(v.posts.slice(1).every((p) => p.example && p.who === '익명' && !p.mine)).toBe(true);
  });
  it('다른 학생으로 보면 익명이고 지울 수 없다. 다른 조합에는 보이지 않는다', () => {
    expect(view(written, 'kim').posts[0]).toMatchObject({ who: '익명', mine: false });
    expect(buildCommunityView(written, { combo: 'dept-convergence-security', me: 'song', now: NOW }).posts.every((p) => p.example)).toBe(true);
  });
  it('빈 글과 빈 댓글은 올리지 않는다', () => {
    expect(addPost(EMPTY_COMMUNITY, { combo: SONG, by: 'song', body: '   ', at: NOW })).toBe(EMPTY_COMMUNITY);
    expect(addReply(written, { postId: 'p7', by: 'song', body: ' ' })).toBe(written);
  });
  it('글을 지우고 다시 써도 남은 글과 id가 겹치지 않는다', () => {
    const two = addPost(written, { combo: SONG, by: 'song', body: '둘째', at: NOW });
    const again = addPost(removePost(two, two.posts[1].id), { combo: SONG, by: 'song', body: '셋째', at: NOW });
    expect(new Set(again.posts.map((p) => p.id)).size).toBe(2);
  });
  it('예시 글에 단 댓글은 끝에 붙고, 글을 지우면 그 글의 댓글도 지운다', () => {
    const s = addReply(written, { postId: 'p7', by: 'song', body: '감사해요' });
    expect(view(s).posts.find((p) => p.id === 'p7')!.replies.at(-1)).toEqual({ who: '나', body: '감사해요' });
    const id = written.posts[0].id;
    expect(removePost(addReply(written, { postId: id, by: 'song', body: '덧붙여요' }), id)).toEqual(EMPTY_COMMUNITY);
  });
  it('신고한 글은 가려지고 그 조합에서만 다시 보인다', () => {
    const s = hidePost(hidePost(written, 'p7'), 'p1');
    expect(view(s).posts.some((p) => p.id === 'p7')).toBe(false);
    expect(view(s).hidden).toBe(1);
    expect(showHidden(s, SONG).hidden).toEqual(['p1']);
  });
  it('조합에 글이 하나도 없으면 첫 글을 권한다', () => {
    expect(buildCommunityView(EMPTY_COMMUNITY, { combo: 'none', me: 'me', now: NOW }).empty).toBe('아직 글이 없어요. 첫 글을 남겨 보세요.');
  });
  it('쓴 때 문장', () => {
    const at = (min: number) => agoText(NOW - min * 60_000, NOW);
    expect([at(0), at(5), at(120), at(60 * 24 * 3), agoText(NOW + 5000, NOW)]).toEqual(['방금', '5분 전', '2시간 전', '3일 전', '방금']);
  });
});
