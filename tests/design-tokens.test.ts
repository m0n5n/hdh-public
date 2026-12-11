// 디자인 기준값(D-011): design/tokens.json과 src/styles/tokens.css가 같은지, 글자·바탕 대비가 기준을 넘는지,
// 트랙 색 배정(lib/curriculum/hues)과 그 색을 화면 값(viewModel)에 옮기는 일이 맞는지 확인한다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '../design/tokens.json';
import { CVD_MIN, GRAPHIC_MIN, TEXT_MIN, check, contrast, deltaE, distinctPairs, sectionDistinct, simulate } from '../scripts/contrast-check.mjs';
import { CATEGORY_HUES, unitHues, unitOrder } from '../src/lib/curriculum/hues';
import { buildCreditsBoard } from '../src/features/status/boardViewModel';
import { buildStatusViewModel } from '../src/features/status/viewModel';
import { areaHues, yearOfTerm } from '../src/features/roadmap/viewModel';
import { assess } from '../src/lib/engine';
import { cur, han, kim, park, roadmapFor } from './fixtures';

const css = readFileSync(join(__dirname, '..', 'src', 'styles', 'tokens.css'), 'utf8');
const cssVar = (name: string): string | null => new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim() ?? null;

type Swatch = { text: string; bg: string; line: string; solid?: string };
const groups: [string, string, Record<string, Swatch | string>][] = [
  ['category', 'cat', tokens.color.category as never],
  ['competency', 'comp', tokens.color.competency as never],
  ['creditKind', 'ck', tokens.color.creditKind as never],
  ['liberalArea', 'la', tokens.color.liberalArea as never],
];

describe('디자인 기준값 두 파일', () => {
  it('기본 색은 tokens.json과 tokens.css가 같다', () => {
    const map: Record<string, string> = { page: 'page', card: 'card', ink: 'ink', muted: 'muted', line: 'line', lineSoft: 'line-soft', deep: 'deep', blue: 'blue', blueSoft: 'blue-soft', tint: 'tint', tint2: 'tint2', onBlue: 'on-blue', needle: 'needle', sky: 'sky', shimmer: 'shimmer' };
    for (const [k, v] of Object.entries(map)) expect([k, cssVar(`color-${v}`)?.toUpperCase()]).toEqual([k, (tokens.color as unknown as Record<string, { value: string }>)[k].value.toUpperCase()]);
    expect([cssVar('color-grad-from'), cssVar('color-grad-via'), cssVar('color-grad-to')]).toEqual([tokens.color.gradient.from, tokens.color.gradient.via, tokens.color.gradient.to]);
    for (const y of ['1', '2', '3', '4'] as const) expect(cssVar(`color-year-${y}`)).toBe(tokens.color.year[y].bg);
  });

  it('색 묶음(트랙·역량·이수구분·교양 영역)의 네 값이 두 파일에서 같다', () => {
    for (const [, prefix, group] of groups) {
      for (const [k, s] of Object.entries(group)) {
        if (typeof s !== 'object') continue;
        expect([k, cssVar(`color-${prefix}-${k}`), cssVar(`color-${prefix}-${k}-bg`), cssVar(`color-${prefix}-${k}-line`)]).toEqual([k, s.text, s.bg, s.line]);
        if (s.solid) expect(cssVar(`color-${prefix}-${k}-solid`)).toBe(s.solid);
      }
    }
  });

  it('한성 Wrapped 카드 바탕(D-012)의 세 값이 두 파일에서 같고, 카드 7장마다 하나씩 있다', () => {
    const wrapped = tokens.color.wrapped as unknown as Record<string, { from: string; to: string; accent: string } | string>;
    const ids = Object.keys(wrapped).filter((k) => !k.startsWith('_'));
    expect(ids).toEqual(['term', 'competency', 'style', 'points', 'bingo', 'nav', 'todo']);
    for (const k of ids) {
      const s = wrapped[k] as { from: string; to: string; accent: string };
      expect([k, cssVar(`color-wr-${k}-from`), cssVar(`color-wr-${k}-to`), cssVar(`color-wr-${k}-accent`)]).toEqual([k, s.from, s.to, s.accent]);
    }
  });

  it('트랙 색은 8가지이고 lib의 색 이름과 같다', () => {
    expect(Object.keys(tokens.color.category).filter((k) => !k.startsWith('_'))).toEqual([...CATEGORY_HUES]);
  });

  it('글자 크기·움직임·그림자 값이 두 파일에서 같다', () => {
    expect([cssVar('text-display'), cssVar('text-display-lg'), cssVar('text-display--line-height')]).toEqual([`${tokens.text.display.size}px`, `${tokens.text.display.sizeDesktop}px`, String(tokens.text.display.lineHeight)]);
    const d = tokens.motion.duration;
    expect([cssVar('duration-fast'), cssVar('duration-base'), cssVar('duration-slow'), cssVar('duration-count'), cssVar('duration-stagger')]).toEqual([`${d.fast}ms`, `${d.base}ms`, `${d.slow}ms`, `${d.count}ms`, `${d.stagger}ms`]);
    expect([cssVar('ease-standard'), cssVar('ease-emphasized'), cssVar('ease-exit')]).toEqual([tokens.motion.easing.standard, tokens.motion.easing.emphasized, tokens.motion.easing.exit]);
    const e = tokens.elevation;
    expect([cssVar('shadow-e0'), cssVar('shadow-e1'), cssVar('shadow-e2'), cssVar('shadow-e3'), cssVar('shadow-pressed'), cssVar('shadow-highlight')]).toEqual([e.e0.value, e.e1.value, e.e2.value, e.e3.value, e.pressed.value, e.highlight.value]);
    expect([cssVar('motion-enter'), cssVar('motion-lift'), cssVar('motion-press')]).toEqual([`${tokens.motion.distance.enter}px`, `${tokens.motion.distance.lift}px`, String(tokens.motion.pressScale)]);
  });
});

describe('깊이와 누르는 반응(D-013)', () => {
  it('깊이는 네 단계(e0~e3)와 눌림·밝은 선뿐이고, 예전 그림자(hover·toast)는 없다', () => {
    expect(Object.keys(tokens.elevation).filter((k) => !k.startsWith('_'))).toEqual(['e0', 'e1', 'e2', 'e3', 'pressed', 'highlight']);
    expect('shadow' in tokens).toBe(false);
    expect([cssVar('shadow-hover'), cssVar('shadow-toast')]).toEqual([null, null]);
  });

  it('그림자는 검정이 아니라 잉크색(#172033 = 23, 32, 51)의 낮은 투명도이고, e1~e3은 두 겹이다', () => {
    for (const k of ['e1', 'e2', 'e3', 'pressed'] as const) {
      const v = tokens.elevation[k].value;
      for (const m of v.matchAll(/rgba\(([^)]+)\)/g)) {
        const [r, g, b, a] = m[1].split(',').map((x) => Number(x.trim()));
        expect([k, r, g, b]).toEqual([k, 23, 32, 51]);
        expect(a).toBeLessThanOrEqual(0.16);
      }
      if (k !== 'pressed') expect([k, v.split('),').length]).toEqual([k, 2]);
    }
  });

  it('표면·입체 버튼·유리 값이 두 파일에서 같다', () => {
    const s = tokens.color.surface;
    expect([cssVar('color-canvas'), cssVar('color-canvas-top'), cssVar('color-raised'), cssVar('color-overlay'), cssVar('color-sunken'), cssVar('color-edge')]).toEqual([s.canvas, s.canvasTop, s.raised, s.overlay, s.sunken, s.edge]);
    expect(s.canvas).toBe(tokens.color.page.value);
    const b = tokens.color.button;
    expect([cssVar('color-btn-top'), cssVar('color-btn-bottom'), cssVar('color-btn-edge')]).toEqual([b.top, b.bottom, b.edge]);
    expect(b.bottom).toBe(tokens.color.blue.value);
    expect([cssVar('glass-alpha'), cssVar('glass-blur')]).toEqual([`${tokens.glass.alpha * 100}%`, `${tokens.glass.blur}px`]);
    expect(tokens.glass.alpha).toBeGreaterThanOrEqual(0.75);
    expect(tokens.glass.alpha).toBeLessThanOrEqual(0.85);
    expect([cssVar('color-focus-glow'), cssVar('focus-glow-size')]).toEqual([tokens.focus.glow, `${tokens.focus.glowSize}px`]);
  });

  it('누름 80~120ms, 떠오름 200ms, 놓을 때 스프링(linear()와 대신 쓸 곡선), 누름 크기 0.98', () => {
    const d = tokens.motion.duration;
    expect(d.press).toBeGreaterThanOrEqual(80);
    expect(d.press).toBeLessThanOrEqual(120);
    expect(d.liftHover).toBe(200);
    expect([cssVar('duration-press'), cssVar('duration-lift-hover'), cssVar('duration-spring-release')]).toEqual([`${d.press}ms`, `${d.liftHover}ms`, `${d.springRelease}ms`]);
    expect([cssVar('ease-spring-curve'), cssVar('ease-spring-fallback')]).toEqual([tokens.motion.easing.spring, tokens.motion.easing.springFallback]);
    expect(tokens.motion.easing.spring.startsWith('linear(0,')).toBe(true);
    expect(tokens.motion.easing.spring.endsWith(', 1)')).toBe(true);
    // linear()를 쓸 수 있는 브라우저에서만 스프링 곡선으로 바꾼다
    expect(css).toMatch(/@supports \(transition-timing-function: linear\(0, 1\)\) \{\s*:root \{\s*--ease-spring: var\(--ease-spring-curve\);/);
    expect(tokens.motion.pressScale).toBe(0.98);
    expect([cssVar('motion-press-down'), cssVar('motion-hop')]).toEqual([`${tokens.motion.distance.press}px`, `${tokens.motion.distance.hop}px`]);
  });
});

describe('입체 움직임(D-013 L-2)', () => {
  const t = tokens.motion.depth3d;
  it('기울기·카드 더미·집어 올리기·떠 있기 값이 두 파일에서 같다', () => {
    expect([cssVar('tilt-perspective'), cssVar('tilt-max'), cssVar('tilt-sheen')]).toEqual([`${t.tiltPerspective}px`, `${t.tiltMax}deg`, String(t.sheen)]);
    expect([cssVar('deck-rotate'), cssVar('deck-peek-y'), cssVar('deck-peek-scale')]).toEqual([`${t.deckRotate}deg`, `${t.deckPeekY}px`, String(t.deckPeekScale)]);
    expect([cssVar('pick-scale'), cssVar('pick-rotate'), cssVar('motion-float')]).toEqual([String(t.pickScale), `${t.pickRotate}deg`, `${t.float}px`]);
    expect([cssVar('duration-morph'), cssVar('duration-float')]).toEqual([`${tokens.motion.duration.morph}ms`, `${tokens.motion.duration.float}ms`]);
    expect([cssVar('color-gloss-soft'), cssVar('color-gloss-dot')]).toEqual([tokens.gloss.soft, tokens.gloss.dot]);
  });

  it('작업 지시의 범위: 원근 800~1000px, 기울기 3~4도, 빛 반사 0.08~0.12, 넘김 회전 12도 이하, 집어 올림 1.03·1도, 떠 있기 2px·4초', () => {
    expect(t.tiltPerspective).toBeGreaterThanOrEqual(800);
    expect(t.tiltPerspective).toBeLessThanOrEqual(1000);
    expect(t.tiltMax).toBeGreaterThanOrEqual(3);
    expect(t.tiltMax).toBeLessThanOrEqual(4);
    expect(t.sheen).toBeGreaterThanOrEqual(0.08);
    expect(t.sheen).toBeLessThanOrEqual(0.12);
    expect(t.deckRotate).toBeLessThanOrEqual(12);
    expect([t.pickScale, t.pickRotate, t.float, tokens.motion.duration.float, t.lowEndCores]).toEqual([1.03, 1, 2, 4000, 4]);
  });
});

describe('휴대폰 글자 단계(K-5)', () => {
  const mobile = tokens.text.mobile as unknown as Record<string, { size: number; weight?: number; lineHeight?: number }>;
  it('tokens.json text.mobile과 tokens.css --text-mobile-* 값이 같다', () => {
    for (const k of ['body', 'caption', 'small', 'chip', 'card', 'section', 'title', 'display', 'figure', 'unit']) expect([k, cssVar(`text-mobile-${k}`)]).toEqual([k, `${mobile[k].size}px`]);
    expect([cssVar('text-mobile-body--line-height'), cssVar('text-mobile-section--line-height')]).toEqual([String(mobile.body.lineHeight), String(mobile.section.lineHeight)]);
    expect([cssVar('text-mobile-card--font-weight'), cssVar('text-mobile-title--font-weight')]).toEqual([String(mobile.card.weight), String(mobile.title.weight)]);
  });

  it('기준값(D-018 · AF-2, PC보다 한 단계 작게): 본문 14, 보조 13(가장 작은 글자), 칩 13, 카드 제목 15, 구역 제목 17, 페이지 제목 22, 큰 숫자 22~26', () => {
    expect(Object.fromEntries(Object.entries(mobile).filter(([k]) => !k.startsWith('_') && k !== 'space').map(([k, v]) => [k, v.size]))).toEqual({
      body: 14,
      caption: 13,
      small: 13,
      chip: 13,
      card: 15,
      section: 17,
      title: 22,
      display: 26,
      figure: 22,
      unit: 13,
    });
    expect(Math.min(...Object.entries(mobile).filter(([k]) => !k.startsWith('_') && k !== 'space').map(([, v]) => v.size))).toBe(13);
  });

  it('휴대폰 단계는 768px 미만에서만 바꾼다(PC 글자 크기는 그대로)', () => {
    const block = /@media \(max-width: 767\.98px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    for (const k of ['body', 'caption', 'small', 'chip', 'card', 'section', 'title', 'display', 'figure']) expect(block).toContain(`--text-${k}: var(--text-mobile-${k});`);
    // PC 값: 새 단계(card·chip·small·figure)는 원래 단계와 같은 크기
    expect([cssVar('text-body'), cssVar('text-caption'), cssVar('text-card'), cssVar('text-chip'), cssVar('text-small'), cssVar('text-figure')]).toEqual(['16px', '14px', '16px', '14px', '14px', '24px']);
  });
});

describe('레퍼런스 다듬기(D-018)', () => {
  it('PC 글자 크기는 네 단계뿐: 결론 28~32 · 구역 제목 20 · 본문 16 · 보조 14', () => {
    const sizes = ['display', 'display-lg', 'title', 'title-lg', 'figure', 'section', 'body', 'card', 'caption', 'chip', 'small'].map((k) => Number(cssVar(`text-${k}`)?.replace('px', '')));
    const steps = new Set(sizes.map((n) => (n >= 24 ? 'lead' : n)));
    expect([...steps].sort()).toEqual([14, 16, 20, 'lead'].sort());
    expect(Math.max(...sizes)).toBeLessThanOrEqual(32);
    expect([cssVar('text-display'), cssVar('text-title'), cssVar('text-section'), cssVar('text-body')]).toEqual(['32px', '28px', '20px', '16px']);
  });

  it('구역 사이 PC 64 · 휴대폰 40, 모서리 값이 두 파일에서 같고, 여백은 8의 배수', () => {
    expect([cssVar('space-section'), cssVar('space-section-lg')]).toEqual([`${tokens.space.section}px`, `${tokens.space.sectionLarge}px`]);
    expect([tokens.space.section, tokens.space.sectionLarge]).toEqual([40, 64]);
    expect([cssVar('radius-card'), cssVar('radius-box'), cssVar('radius-chip')]).toEqual([`${tokens.radius.card}px`, `${tokens.radius.box}px`, `${tokens.radius.chip}px`]);
    expect(tokens.space.steps.every((n: number) => n % 8 === 0)).toBe(true);
  });

  it('움직임 시간은 200~300ms(누름 반응만 짧게)', () => {
    const d = tokens.motion.duration;
    for (const k of ['fast', 'base', 'slow', 'count', 'springRelease', 'morph'] as const) {
      expect(d[k]).toBeGreaterThanOrEqual(200);
      expect(d[k]).toBeLessThanOrEqual(300);
    }
  });

  it('주색 하나: 주요 버튼·안내·포커스가 같은 남색, 회색 다섯은 서로 다르다', () => {
    const blue = tokens.color.blue.value;
    expect([tokens.color.button.bottom, tokens.role.status.info.text]).toEqual([blue, blue]);
    const grays = ['ink', 'muted', 'line', 'lineSoft', 'band'].map((k) => (tokens.color as unknown as Record<string, { value: string }>)[k].value);
    expect(new Set(grays).size).toBe(5);
  });
});

describe('Hallmark Cobalt 기반 정돈(D-019, design.md)', () => {
  const md = readFileSync(join(__dirname, '..', 'design.md'), 'utf8');

  it('design.md는 맨 위에 잠금 표시와 출처를 둔다(Hallmark가 다른 테마를 고르지 않게)', () => {
    // AD-2: 제목 바로 아래 디자인 동결 한 줄(docs/decisions.md 46)
    const head = md.split('\n').slice(0, 7).join('\n');
    expect(head).toMatch(/^# Design: HDH/);
    expect(head).toContain('2026-12-02 디자인 동결');
    expect(head).toContain('Status: locked.');
    expect(head).toContain('출처: Hallmark Cobalt 기반, 글꼴 Pretendard·주색 남색·장식 제외로 조정');
  });

  it('design.md의 색·모서리 값은 tokens.css와 같다', () => {
    const block = /```css\n([\s\S]*?)```/.exec(md)?.[1] ?? '';
    const decls = [...block.matchAll(/--((?:color|radius)-[\w-]+):\s*([^;]+);/g)];
    expect(decls.length).toBeGreaterThanOrEqual(18);
    for (const [, name, v] of decls) expect([name, v.trim().toUpperCase()]).toEqual([name, cssVar(name)?.toUpperCase()]);
  });

  it('모서리는 D-022 웹사이트형 값(card 20 · box 12 · chip 8 · panel 28, D-019의 8·6·6에서 키움), 주색은 그대로 남색, 입력 칸 테두리는 바탕과 3:1 이상', () => {
    expect([tokens.radius.card, tokens.radius.box, tokens.radius.chip, tokens.radius.panel]).toEqual([20, 12, 8, 28]);
    expect([cssVar('radius-card'), cssVar('radius-box'), cssVar('radius-chip'), cssVar('radius-panel')]).toEqual(['20px', '12px', '8px', '28px']);
    expect(tokens.color.blue.value).toBe('#2342A8');
    expect(cssVar('color-field')).toBe(tokens.color.field.value);
    for (const bg of [tokens.color.card.value, tokens.color.band.value]) expect(contrast(tokens.color.field.value, bg)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
    const ui = readFileSync(join(__dirname, '..', 'src', 'components', 'ui.tsx'), 'utf8');
    expect(/export const FIELD = '([^']+)'/.exec(ui)?.[1]).toContain('border-field');
  });

  it('글꼴은 그대로: 본문 Pretendard, 테마 글꼴(Familjen Grotesk·IBM Plex Sans·JetBrains Mono)은 쓰지 않는다', () => {
    expect(cssVar('font-sans')).toMatch(/^"Pretendard Variable"/);
    expect(css).not.toMatch(/Familjen|IBM Plex|JetBrains/);
  });
});

describe('웹사이트형 표현(D-022, design.md)', () => {
  const md = readFileSync(join(__dirname, '..', 'design.md'), 'utf8');

  it('design.md에 D-022 절이 있고 다시 잠겨 있다', () => {
    expect(md).toContain('## D-022 웹사이트형 표현');
    expect(md.split('\n').slice(0, 5).join('\n')).toContain('Status: locked.');
  });

  it('글자 큰 단계(장면·화면·구역·큰 본문·숫자 띠)가 두 파일에서 같다', () => {
    const text = tokens.text as unknown as Record<string, { size: string; weight: number; lineHeight: number; letterSpacing: string }>;
    for (const k of ['scene', 'screen', 'heading', 'lead', 'stat']) {
      expect([k, cssVar(`text-${k}`), cssVar(`text-${k}--line-height`), cssVar(`text-${k}--letter-spacing`)]).toEqual([k, text[k].size, String(text[k].lineHeight), text[k].letterSpacing]);
      if (k !== 'lead') expect([k, cssVar(`text-${k}--font-weight`)]).toEqual([k, String(text[k].weight)]);
    }
    // D-024: 한 단계씩 내린 값
    expect(text.scene.size).toBe('clamp(30px, 4.2vw, 56px)');
    expect(text.screen.size).toBe('clamp(28px, 3.2vw, 40px)');
    expect(text.heading.size).toBe('clamp(24px, 2.4vw, 28px)');
    expect(text.lead.size).toBe('17px');
  });

  it('촘촘한 글자 단계(D-024, 로그인 뒤 화면): 화면 제목 26~32 · 구역 제목 18~22 · 큰 본문 16 · 본문 15 · 보조 13, 두 파일에서 같다', () => {
    const c = (tokens.text as unknown as { compact: Record<string, string> }).compact;
    expect([c.screen, c.heading, c.lead, c.body, c.caption]).toEqual(['clamp(26px, 2.4vw, 32px)', 'clamp(18px, 1.6vw, 22px)', '16px', '15px', '13px']);
    for (const [k, name] of [['screen', 'screen'], ['heading', 'heading'], ['lead', 'lead'], ['body', 'body'], ['caption', 'caption'], ['section', 'section'], ['title', 'title'], ['display', 'display'], ['stat', 'stat'], ['mobileScreen', 'mobile-screen'], ['mobileHeading', 'mobile-heading']]) {
      expect([k, cssVar(`text-compact-${name}`)]).toEqual([k, c[k]]);
    }
    // 로그인 뒤 화면에만 건다: [data-density='compact'] 블록이 큰 단계와 본문·보조를 촘촘한 값으로 바꾼다
    const block = css.slice(css.indexOf("[data-density='compact'] {"));
    for (const k of ['scene', 'screen', 'heading', 'lead', 'body', 'caption', 'small', 'section', 'title', 'display', 'stat']) expect(block, k).toMatch(new RegExp(`--text-${k}: var\\(--text-compact-`));
    expect(block).toContain('--spacing-scene: 40px;');
    expect(block).toContain('--spacing-scene-lg: 64px;');
    const space = tokens.space as unknown as { compactScene: number; compactSceneLarge: number };
    expect([space.compactScene, space.compactSceneLarge]).toEqual([40, 64]);
    // 휴대폰은 제목만 한 단계 더 작게
    const t = tokens.text as unknown as { mobileScreen: string; mobileHeading: string };
    expect([cssVar('text-mobile-screen'), cssVar('text-mobile-heading')]).toEqual([t.mobileScreen, t.mobileHeading]);
    expect([t.mobileScreen, t.mobileHeading, c.mobileScreen, c.mobileHeading]).toEqual(['24px', '20px', '20px', '16px']);
  });

  it('여백(D-024: 구역 사이 PC 112 · 휴대폰 64)과 내용 폭(720 · 1080 · 1280)이 두 파일에서 같다', () => {
    expect([cssVar('spacing-scene'), cssVar('spacing-scene-lg'), cssVar('spacing-stack'), cssVar('spacing-stack-lg')]).toEqual([`${tokens.space.scene}px`, `${tokens.space.sceneLarge}px`, `${tokens.space.block}px`, `${tokens.space.blockLarge}px`]);
    expect([tokens.space.scene, tokens.space.sceneLarge]).toEqual([64, 112]);
    expect([cssVar('container-read'), cssVar('container-site'), cssVar('container-wide')]).toEqual([`${tokens.layout.read}px`, `${tokens.layout.site}px`, `${tokens.layout.wide}px`]);
  });

  it('짙은 남색 면 위 글자는 4.5:1 이상, 색 면 값이 두 파일에서 같다', () => {
    const c = tokens.color as unknown as Record<string, { value: string } & { from: string; to: string; a: string; b: string; c: string }>;
    expect([cssVar('color-night'), cssVar('color-night-2'), cssVar('color-on-night'), cssVar('color-on-night-muted')]).toEqual([c.night.value, c.night2.value, c.onNight.value, c.onNightMuted.value]);
    expect([cssVar('color-wash-from'), cssVar('color-wash-to')]).toEqual([c.wash.from, c.wash.to]);
    expect([cssVar('color-aurora-1'), cssVar('color-aurora-2'), cssVar('color-aurora-3')]).toEqual([c.aurora.a, c.aurora.b, c.aurora.c]);
    for (const bg of [c.night.value, c.night2.value]) for (const fg of [c.onNight.value, c.onNightMuted.value]) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(TEXT_MIN);
    // 옅게 번지는 면 위의 본문·보조·주색 글자
    for (const bg of [c.wash.from, c.wash.to]) for (const fg of [tokens.color.ink.value, tokens.color.muted.value, tokens.color.deep.value, tokens.color.blue.value]) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it('서체는 Pretendard 하나: 제목 글꼴(font-display)도 Pretendard', () => {
    expect(cssVar('font-display')).toMatch(/^"Pretendard Variable"/);
    expect(tokens.font.display).toMatch(/^'Pretendard Variable'/);
  });
});

describe('대비(scripts/contrast-check.mts)', () => {
  it('계산식: 검정과 흰색은 21, 같은 색은 1', () => {
    expect(contrast('#000000', '#FFFFFF')).toBe(21);
    expect(contrast('#1D4ED8', '#1D4ED8')).toBe(1);
  });

  it('모든 글자·바탕 조합이 4.5:1, 막대·띠(solid)가 3:1 이상이다', () => {
    const results = check(tokens as never);
    expect(results.length).toBeGreaterThan(100);
    expect(results.filter((r) => !r.ok)).toEqual([]);
    expect(results.filter((r) => r.min === TEXT_MIN).every((r) => r.ratio >= 4.5)).toBe(true);
    expect(results.filter((r) => r.min === GRAPHIC_MIN).every((r) => r.ratio >= 3)).toBe(true);
  });

  it('tokens.json에 적어 둔 대비 값이 지금 색으로 다시 계산한 값과 같다(색만 바꾸고 다시 계산하지 않은 일이 없게)', () => {
    const written = tokens.contrastChecked as Record<string, unknown>;
    for (const r of check(tokens as never)) expect([r.name, written[r.name]]).toEqual([r.name, r.ratio]);
  });
});

describe('색 규칙 보완(D-011b)', () => {
  const ck = tokens.color.creditKind as unknown as Record<string, Swatch & { label: string }>;
  it('이수구분마다 고정 색: 전공기초 보라, 전공필수 주황, 전공선택 청록, 교양 초록, 일반선택 회색, 학점 출처 분홍', () => {
    const cat = tokens.color.category as unknown as Record<string, Swatch>;
    expect(ck['major-basic'].text).toBe(cat.violet.text);
    expect(ck['major-required'].text).toBe(cat.orange.text);
    expect(ck['liberal-required'].text).toBe(cat.green.text);
    expect(ck['liberal-elective'].text).toBe(cat.green.text);
    expect(Object.values(ck).filter((x) => typeof x === 'object').map((x) => x.label)).toEqual(['전공기초', '전공필수', '전공선택', '교양필수', '선택필수교양', '교양', '일반선택', '학점 출처']);
  });

  it('단위 두 색(제1트랙 파랑·제2트랙 호박)은 이수구분 색과 색조가 겹치지 않고, 파랑과 보라가 나란히 오지 않는다', () => {
    expect(CATEGORY_HUES.slice(0, 2)).toEqual(['blue', 'amber']);
    expect(CATEGORY_HUES.indexOf('violet')).toBeGreaterThan(1);
  });

  it('색각 이상 흉내: 단위 두 색, 이수구분 글자색이 서로 ΔE 10 이상(protanopia·deuteranopia 포함)', () => {
    // 계산식 확인: 같은 색은 0, 흉내 낸 빨강과 초록은 정상 눈보다 가까워진다
    expect(deltaE('#1D4ED8', '#1D4ED8', 'protanopia')).toBe(0);
    expect(deltaE('#D3214F', '#1E8746', 'deuteranopia')).toBeLessThan(deltaE('#D3214F', '#1E8746'));
    expect(simulate('#FFFFFF', 'deuteranopia')).toEqual([255, 255, 255]);
    const pairs = distinctPairs(tokens as never);
    expect(pairs.length).toBe(3 * (1 + 15));
    expect(pairs.filter((p) => p.delta < CVD_MIN)).toEqual([]);
  });

  it('학년 바탕 네 가지는 서로 다른 색조(하늘·민트·라벤더·살구)이고, 항목 종류 점은 3:1 이상', () => {
    const y = tokens.color.year;
    const bgs = [y['1'].bg, y['2'].bg, y['3'].bg, y['4'].bg];
    expect(new Set(bgs).size).toBe(4);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(deltaE(bgs[i], bgs[j])).toBeGreaterThan(3);
    const kinds = tokens.role.kind as unknown as Record<string, { dot?: string }>;
    expect(Object.keys(kinds).filter((k) => kinds[k].dot)).toEqual(['course', 'activity', 'program', 'external', 'overseas']);
    for (const k of Object.keys(kinds)) {
      expect([k, cssVar(`color-kind-${k}-dot`)]).toEqual([k, kinds[k].dot]);
      expect(contrast(kinds[k].dot!, tokens.color.card.value)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
    }
  });
});

describe('섹션 색(D-014)', () => {
  const sec = tokens.color.section as unknown as Record<string, { label: string; text: string; bg: string; line: string; solid: string; ringFrom: string; ringTo: string }>;
  const ids = Object.keys(sec).filter((k) => !k.startsWith('_'));
  it('네 묶음(계획·확인·활동·도움)에 하나씩, 여섯 값이 두 파일에서 같다', () => {
    expect(ids).toEqual(['plan', 'check', 'act', 'help']);
    expect(ids.map((k) => sec[k].label)).toEqual(['계획', '확인', '활동', '도움']);
    for (const k of ids) {
      const s = sec[k];
      expect([k, cssVar(`color-sec-${k}`), cssVar(`color-sec-${k}-bg`), cssVar(`color-sec-${k}-line`), cssVar(`color-sec-${k}-solid`), cssVar(`color-sec-${k}-ring-from`), cssVar(`color-sec-${k}-ring-to`)]).toEqual([k, s.text, s.bg, s.line, s.solid, s.ringFrom, s.ringTo]);
    }
  });

  it('글자 4.5:1, 띠·고리 양 끝 3:1 이상(카드와 빈 고리 바탕 위)', () => {
    const card = tokens.color.card.value;
    const sunken = tokens.color.surface.sunken;
    for (const k of ids) {
      const s = sec[k];
      expect(contrast(s.text, s.bg)).toBeGreaterThanOrEqual(TEXT_MIN);
      expect(contrast(s.text, card)).toBeGreaterThanOrEqual(TEXT_MIN);
      expect(contrast(s.solid, card)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
      for (const c of [s.ringFrom, s.ringTo]) {
        expect(contrast(c, card)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
        expect(contrast(c, sunken)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
      }
    }
    expect(check(tokens as never).filter((r) => r.name.startsWith('section.')).length).toBe(4 * 10);
  });

  it('트랙(category)·이수구분(creditKind) 색과 헷갈리지 않게 진한 색끼리 ΔE 10 이상', () => {
    const r = sectionDistinct(tokens as never);
    expect(r.map((x) => x.name)).toEqual(['section.plan', 'section.check', 'section.act', 'section.help']);
    expect(r.filter((x) => !x.ok)).toEqual([]);
  });

  it('작은 축하(별 6개) 500ms, 두 파일이 같다. 시트 끌어 닫기 거리는 sheet.tsx와 같다', () => {
    expect(cssVar('duration-celebrate')).toBe(`${tokens.motion.duration.celebrate}ms`);
    const sheet = readFileSync(join(__dirname, '..', 'src', 'components', 'sheet.tsx'), 'utf8');
    expect(Number(/SHEET_DRAG_CLOSE = (\d+)/.exec(sheet)?.[1])).toBe(tokens.sheet.dragClose);
  });
});

describe('트랙·학과 색 배정(lib/curriculum/hues)', () => {
  it('학생이 고른 순서대로(D-011b): 제1트랙 파랑, 제2트랙 호박, 그다음 초록', () => {
    expect(unitOrder(kim)).toEqual(['track-biz-econ', 'track-econ-fin']);
    const h = unitHues(kim, ['track-econ-fin', 'track-bigdata']);
    expect([...h.entries()]).toEqual([
      ['track-biz-econ', 'blue'],
      ['track-econ-fin', 'amber'],
      ['track-bigdata', 'green'],
    ]);
  });

  it('같은 입력에는 같은 색, 8가지를 넘으면 처음부터 다시 쓴다', () => {
    const extra = Array.from({ length: 9 }, (_, i) => `u${i}`);
    const h = unitHues({ slots: { primary: 'p' }, additions: [] }, extra);
    expect(h.get('p')).toBe('blue');
    expect(h.get('u7')).toBe('blue');
    expect(h.get('u0')).toBe('amber');
    expect(unitHues(kim)).toEqual(unitHues(kim));
  });

  it('이수 현황판: 카드·작은 요약이 같은 색이고 핵심 숫자는 글자와 같은 값', () => {
    const now = buildCreditsBoard(kim, roadmapFor(kim), cur, 'now');
    expect(now.cards.map((c) => c.hue)).toEqual(['blue', 'amber']);
    expect(now.mini.map((m) => m.hue)).toEqual(['blue', 'amber']);
    for (const c of now.cards) expect(c.totalText).toBe(`${c.shownEarned} / ${c.required}학점`);
    const total = now.summary.find((s) => s.id === 'total')!;
    expect(total.text).toBe(`${now.total.earned} / ${now.total.required}`);
  });

  it('로드맵대로 보기: 핵심 숫자는 계획을 더한 값이고 글자와 같다', () => {
    const plan = buildCreditsBoard(
      kim,
      roadmapFor(kim, [
        {
          term: 6,
          items: [
            { kind: 'course', code: 'R013009', area: 'primary', status: 'planned' },
            { kind: 'course', code: 'R01F004', area: 'secondary', status: 'planned' },
            { kind: 'course', code: 'R010011', area: 'secondary', status: 'planned' },
            { kind: 'credits', area: 'primary', category: '전공선택', credits: 3 },
          ],
        },
      ]),
      cur,
      'plan',
    );
    expect(plan.mode).toBe('plan');
    expect(plan.cards.map((c) => c.totalText)).toEqual(plan.cards.map((c) => `${c.shownEarned} / ${c.required}학점`));
    expect(plan.cards.map((c) => c.shownEarned - c.earned)).toEqual(plan.cards.map((c) => c.planned));
  });

  it('학과 소속·부전공 학생도 고른 순서대로 색을 받는다', () => {
    const p = buildCreditsBoard(park, roadmapFor(park), cur, 'now');
    expect(p.cards[0].hue).toBe('blue');
    const h = buildCreditsBoard(han, roadmapFor(han), cur, 'now');
    expect(h.cards.map((c) => c.hue)).toEqual(h.cards.map((_, i) => CATEGORY_HUES[i]));
  });

  it('졸업요건 화면의 트랙 카드도 같은 색', () => {
    const vm = buildStatusViewModel(assess(kim, cur), cur);
    expect(vm.slots.map((s) => s.hue)).toEqual(['blue', 'amber']);
  });

  it('진로 로드맵: 과목이 들어간 자리의 색, 교양·일반선택은 띠 없음', () => {
    expect(areaHues(kim, roadmapFor(kim))).toEqual({ primary: 'blue', secondary: 'amber', minor: null, liberal: null, free: null });
    // 로드맵에서 제2트랙을 바꿔 보면 새 트랙은 다음 색(초록). 제1트랙은 그대로 파랑
    const other = { ...roadmapFor(kim), slots: { primary: 'track-biz-econ', secondary: 'track-bigdata' } };
    expect(areaHues(kim, other)).toMatchObject({ primary: 'blue', secondary: 'green' });
  });

  it('학기 → 학년(학기 칸 머리의 바탕)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(yearOfTerm)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 4, 4]);
  });
});

describe('토큰 이름이 Tailwind 기본 클래스와 겹치지 않는다(W-3에서 찾은 문제)', () => {
  it('--spacing-* 이름에 block·inline이 없다(inline-block이 inline-size: var(--spacing-block)로 읽혀 폭이 48px가 됐다)', () => {
    const names = [...css.matchAll(/--spacing-([a-z-]+):/g)].map((m) => m[1]);
    expect(names.filter((n) => /^(block|inline|flex|grid|table|contents|hidden)$/.test(n))).toEqual([]);
  });
});
