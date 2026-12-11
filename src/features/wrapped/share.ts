// 한성 Wrapped 공유 이미지: 카드 문장(ShareCard)만으로 SVG를 그린다. 브라우저가 이 SVG를 canvas에 옮겨 PNG로 저장한다(새 라이브러리 없음).
// 이름·학번·평점은 ShareCard에 없으므로 이미지에도 들어가지 않는다. 학교 로고·직인은 쓰지 않는다.
// 색은 디자인 기준값(design/tokens.json, D-011). 이미지 안에서는 CSS 변수를 읽을 수 없어 값을 옮겨 쓴다.
import tokens from '../../../design/tokens.json';
import type { ShareCard } from './viewModel';

const C = {
  page: tokens.color.page.value,
  card: tokens.color.card.value,
  ink: tokens.color.ink.value,
  muted: tokens.color.muted.value,
  deep: tokens.color.deep.value,
  blue: tokens.color.blue.value,
  line: tokens.color.line.value,
  tint: tokens.color.tint.value,
  from: tokens.color.gradient.from,
  to: tokens.color.gradient.to,
};
const FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
export const SHARE_WIDTH = 1080;

export const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** 글자 수로 줄을 나눈다(한글 한 글자 = 1, 영문·숫자 = 0.55로 어림). 띄어쓰기에서 먼저 끊는다 */
export function wrapText(text: string, maxUnits: number): string[] {
  const unit = (ch: string) => (/[\u0000-ÿ]/.test(ch) ? 0.55 : 1);
  const lines: string[] = [];
  let line = '';
  let width = 0;
  for (const word of text.split(/(\s+)/)) {
    const ww = [...word].reduce((a, ch) => a + unit(ch), 0);
    if (width + ww > maxUnits && line.trim()) {
      lines.push(line.trim());
      line = '';
      width = 0;
      if (/^\s+$/.test(word)) continue;
    }
    if (ww > maxUnits) {
      for (const ch of word) {
        if (width + unit(ch) > maxUnits) {
          lines.push(line);
          line = '';
          width = 0;
        }
        line += ch;
        width += unit(ch);
      }
      continue;
    }
    line += word;
    width += ww;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

interface Draw {
  y: number;
  parts: string[];
}
const text = (d: Draw, s: string, size: number, color: string, weight = 400, gap = 1.35) => {
  d.parts.push(`<text x="96" y="${d.y + size}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${color}">${escapeXml(s)}</text>`);
  d.y += Math.round(size * gap);
};

/**
 * cards가 하나면 카드 한 장(정사각형), 여럿이면 요약 한 장(카드마다 제목과 큰 줄).
 * heading은 맨 위 작은 제목(예: "2026-1학기 결산"), footer는 맨 아래 안내.
 */
export function shareSvg(cards: readonly ShareCard[], opts: { heading: string; footer: string }): { svg: string; width: number; height: number } {
  const d: Draw = { y: 96, parts: [] };
  text(d, opts.heading, 36, C.muted, 700, 1.8);
  if (cards.length === 1) {
    const card = cards[0];
    text(d, card.title, 44, C.deep, 700, 1.6);
    for (const l of wrapText(card.headline, 16)) text(d, l, 72, C.ink, 800, 1.25);
    d.y += 32;
    for (const line of card.lines.slice(0, 8)) for (const l of wrapText(line, 26)) text(d, l, 38, C.ink, 400, 1.5);
  } else {
    for (const card of cards) {
      d.parts.push(`<rect x="72" y="${d.y}" width="${SHARE_WIDTH - 144}" height="2" fill="${C.line}"/>`);
      d.y += 28;
      text(d, card.title, 32, C.deep, 700, 1.5);
      for (const l of wrapText(card.headline, 22)) text(d, l, 46, C.ink, 800, 1.3);
      d.y += 16;
    }
  }
  const height = Math.max(SHARE_WIDTH, d.y + 160);
  const footerY = height - 80;
  const body = d.parts.join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_WIDTH}" height="${height}" viewBox="0 0 ${SHARE_WIDTH} ${height}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.from}"/><stop offset="1" stop-color="${C.to}"/></linearGradient></defs>` +
    `<rect width="100%" height="100%" fill="url(#g)"/>` +
    `<rect x="48" y="48" width="${SHARE_WIDTH - 96}" height="${height - 96}" rx="40" fill="${C.card}"/>` +
    body +
    `<text x="96" y="${footerY}" font-family="${FONT}" font-size="28" fill="${C.muted}">${escapeXml(opts.footer)}</text>` +
    `</svg>`;
  return { svg, width: SHARE_WIDTH, height };
}
