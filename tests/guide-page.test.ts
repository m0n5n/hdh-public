// 사용 가이드 페이지(G-2) 값: 재생 목록 카드 3장, 장 목차와 본 장 체크, 다음 장, 장에 딸린 화면.
import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from '../src/features/demo/screens';
import { CHAPTERS } from '../src/features/guide/scenes';
import { chapterLinks, chapterSeconds, guideToc, nextChapter, playlistCards, PLAYLISTS } from '../src/features/guide/viewModel';

describe('재생 목록 카드', () => {
  it('세 장: 처음이에요 / 졸업까지 뭐 남았는지 보고 싶어요 / 트랙 바꿀지 고민이에요', () => {
    const cards = playlistCards();
    expect(cards.map((c) => c.title)).toEqual(['처음이에요', '졸업까지 뭐 남았는지 보고 싶어요', '트랙 바꿀지 고민이에요']);
    expect(cards[0]).toMatchObject({ first: 'start', chapters: ['시작하기', '성적표로 내 정보 넣기', CHAPTERS.find((c) => c.id === 'roadmap')!.title] });
    expect(cards[2].chapters[0]).toBe('트랙 바꾸면?');
    // 목록의 장은 모두 실제 장이다
    const ids = CHAPTERS.map((c) => c.id);
    for (const p of PLAYLISTS) for (const id of p.chapters) expect(ids, p.id).toContain(id);
  });
  it('걸리는 시간은 장면 길이를 더해 분으로 올린 값이고, 세 목록 모두 3분 안', () => {
    for (const c of playlistCards()) {
      const [, chapters, minutes] = c.meta.match(/^(\d+)장 · (\d+)분$/)!;
      expect(Number(chapters)).toBeGreaterThanOrEqual(2);
      expect(Number(minutes)).toBeLessThanOrEqual(3);
    }
    const first = PLAYLISTS[0].chapters.reduce((a, id) => a + chapterSeconds(CHAPTERS.find((c) => c.id === id)!), 0);
    expect(playlistCards()[0].meta).toBe(`3장 · ${Math.ceil(first / 60)}분`);
  });
});

describe('다음 장', () => {
  it('재생 목록을 보고 있으면 그 목록의 다음, 목록의 마지막이면 없음', () => {
    expect(nextChapter('start', 'first')).toBe('transcript');
    expect(nextChapter('transcript', 'first')).toBe('roadmap');
    expect(nextChapter('roadmap', 'first')).toBeNull();
    expect(nextChapter('change', 'change')).toBe('consult');
  });
  it('목록 없이 보면 장 순서의 다음. 목록에 없는 장을 고르면 다음이 없다', () => {
    expect(nextChapter('start', null)).toBe('transcript');
    expect(nextChapter('consult', null)).toBeNull();
    expect(nextChapter('consult', 'first')).toBeNull();
  });
});

describe('장 목차', () => {
  it('8줄: 번호·이름·단계 수와 길이. 지금 장과 본 장을 표시한다', () => {
    const toc = guideToc('roadmap', ['start', 'change']);
    expect(toc.rows).toHaveLength(8);
    expect(toc.rows[0]).toMatchObject({ number: '1장', title: '시작하기', seen: true, current: false });
    expect(toc.rows[2]).toMatchObject({ id: 'roadmap', current: true, seen: false });
    expect(toc.rows[2].meta).toMatch(/^\d단계 · \d+초$/);
    expect(toc.progress).toBe('8장 가운데 2장 봤어요');
    expect(guideToc('start', []).progress).toBe('8장 가운데 0장 봤어요');
  });
  it('장 하나는 1분 안(60초 이하)', () => {
    for (const c of CHAPTERS) expect(chapterSeconds(c), c.id).toBeLessThanOrEqual(60);
  });
});

describe('장에 딸린 화면', () => {
  it('기능 목록에서 그 장의 기능을 3개까지. 학과 소속이면 학과 화면으로', () => {
    for (const c of CHAPTERS) {
      const links = chapterLinks(c.id, false);
      expect(links.length, c.id).toBeGreaterThan(0);
      expect(links.length, c.id).toBeLessThanOrEqual(3);
      for (const l of links) expect(DESTINATIONS, l.key).toContain(l.screen);
    }
    expect(chapterLinks('change', false).map((l) => l.key)).toContain('change');
    expect(chapterLinks('start', false).some((l) => l.key === 'guide')).toBe(false);
  });
});
