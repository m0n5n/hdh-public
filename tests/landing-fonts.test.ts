// 첫 화면 약속 한 문장의 글꼴 미리 받기(T-4, src/features/landing/fonts.ts): 조각 번호가 지금 문장의 글자와 맞는지(문장을 바꾸면 여기서 알려 준다).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import { PROMISE_FONT_SPLITS } from '../src/features/landing/fonts';

function splitsFor(text: string): number[] {
  const css = readFileSync(join(process.cwd(), 'src/styles/fonts.css'), 'utf8');
  const need = new Set<number>();
  for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
    const file = block.match(/PretendardVariable\.subset\.(\d+)\.woff2/);
    const range = block.match(/unicode-range:\s*([^;]*);/);
    if (!file || !range) continue;
    const ranges = range[1].split(',').map((p) => {
      const [a, b] = p.trim().replace(/^U\+/i, '').split('-');
      return [parseInt(a, 16), parseInt(b ?? a, 16)] as const;
    });
    for (const ch of text) if (ranges.some(([a, b]) => ch.codePointAt(0)! >= a && ch.codePointAt(0)! <= b)) need.add(Number(file[1]));
  }
  return [...need].sort((x, y) => x - y);
}

describe('첫 화면 약속 문장의 글꼴 조각', () => {
  it('미리 받는 조각 = 약속 문장의 글자가 든 조각', () => {
    expect([...PROMISE_FONT_SPLITS]).toEqual(splitsFor(ko.landing.promise));
  });
});
