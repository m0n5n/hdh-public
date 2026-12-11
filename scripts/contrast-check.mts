// 디자인 기준값(design/tokens.json)의 글자·바탕 대비를 계산한다(WCAG 2.1 상대 휘도).
//   node --experimental-strip-types scripts/contrast-check.mts          계산만 하고 결과를 보여 준다
//   node --experimental-strip-types scripts/contrast-check.mts --write  결과를 tokens.json의 contrastChecked에 적는다
// 기준: 글자 4.5:1 이상, 큰 글자·아이콘·막대(solid)는 3:1 이상. tests/design-tokens.test.ts가 같은 함수로 확인한다.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TEXT_MIN = 4.5;
export const GRAPHIC_MIN = 3;

const channel = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`색 값이 #RRGGBB가 아니다: ${hex}`);
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** 두 색의 대비(1~21). 소수 둘째 자리에서 내림해 기준을 넘는다고 잘못 보이지 않게 한다 */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.floor(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

interface Swatch {
  text: string;
  bg: string;
  line?: string;
  solid?: string;
}
export interface Pair {
  name: string;
  fg: string;
  bg: string;
  min: number;
}

type Tokens = {
  color: Record<string, { value: string } | Record<string, Swatch | string> | string>;
  role: { status: Record<string, Swatch>; kind: Record<string, Swatch> };
  glass?: { alpha: number };
};

const value = (t: Tokens, key: string): string => (t.color[key] as { value: string }).value;

/** 반투명 바탕(fg를 alpha만큼)이 under 위에 얹힌 색. 유리 막대(D-013)가 내용 위를 지날 때의 바탕 */
export function blend(fg: string, under: string, alpha: number): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [rgb(fg), rgb(under)];
  return `#${a.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
const swatches = (group: unknown): [string, Swatch][] => Object.entries(group as Record<string, Swatch | string>).filter((e): e is [string, Swatch] => typeof e[1] === 'object');

/** 확인할 글자·바탕 조합 전부. 새 색 묶음을 더하면 여기에도 더한다 */
export function pairs(t: Tokens): Pair[] {
  const page = value(t, 'page');
  const card = value(t, 'card');
  const ink = value(t, 'ink');
  const out: Pair[] = [
    { name: 'ink on page', fg: ink, bg: page, min: TEXT_MIN },
    { name: 'ink on card', fg: ink, bg: card, min: TEXT_MIN },
    { name: 'muted on page', fg: value(t, 'muted'), bg: page, min: TEXT_MIN },
    { name: 'muted on card', fg: value(t, 'muted'), bg: card, min: TEXT_MIN },
    { name: 'muted on tint2', fg: value(t, 'muted'), bg: value(t, 'tint2'), min: TEXT_MIN },
    { name: 'muted on tint', fg: value(t, 'muted'), bg: value(t, 'tint'), min: TEXT_MIN },
    { name: 'deep on page', fg: value(t, 'deep'), bg: page, min: TEXT_MIN },
    { name: 'deep on card', fg: value(t, 'deep'), bg: card, min: TEXT_MIN },
    { name: 'blue on card', fg: value(t, 'blue'), bg: card, min: TEXT_MIN },
    { name: 'blue on page', fg: value(t, 'blue'), bg: page, min: TEXT_MIN },
    { name: 'blue on tint', fg: value(t, 'blue'), bg: value(t, 'tint'), min: TEXT_MIN },
    { name: 'onBlue on blue', fg: value(t, 'onBlue'), bg: value(t, 'blue'), min: TEXT_MIN },
    { name: 'onBlue on ink', fg: value(t, 'onBlue'), bg: ink, min: TEXT_MIN },
    { name: 'blueSoft on tint (막대 구간)', fg: value(t, 'blueSoft'), bg: value(t, 'tint'), min: 1 },
  ];
  // D-017: 구역 번갈아 바탕·바닥(band) 위의 글자
  if (t.color.band) for (const fg of ['ink', 'muted', 'deep', 'blue']) out.push({ name: `${fg} on band`, fg: value(t, fg), bg: value(t, 'band'), min: TEXT_MIN });
  // D-019(Hallmark Cobalt): 입력 칸 테두리(field)는 그림 요소 기준 3:1 이상(흰 바탕·band 위)
  if (t.color.field) for (const bg of ['card', 'band'] as const) out.push({ name: `field on ${bg}`, fg: value(t, 'field'), bg: value(t, bg), min: GRAPHIC_MIN });
  for (const [k, s] of swatches(t.role.status)) {
    out.push({ name: `${k} on ${k}Bg`, fg: s.text, bg: s.bg, min: TEXT_MIN });
    out.push({ name: `${k} on card`, fg: s.text, bg: card, min: TEXT_MIN });
  }
  for (const [k, s] of swatches(t.role.kind)) {
    out.push({ name: `kind.${k} on bg`, fg: s.text, bg: s.bg, min: TEXT_MIN });
    // D-011b: 필터 칩·범례의 색 점(그림 요소)
    const dot = (s as Swatch & { dot?: string }).dot;
    if (dot) out.push({ name: `kind.${k} dot on card`, fg: dot, bg: card, min: GRAPHIC_MIN });
  }
  // D-011b: 이수한 과목의 진한 칩(흰 글자 + success 바탕)
  out.push({ name: 'onBlue on success (이수함 칩)', fg: value(t, 'onBlue'), bg: t.role.status.success.text, min: TEXT_MIN });
  for (const group of ['category', 'competency', 'creditKind', 'liberalArea'] as const) {
    for (const [k, s] of swatches(t.color[group])) {
      out.push({ name: `${group}.${k} text on bg`, fg: s.text, bg: s.bg, min: TEXT_MIN });
      out.push({ name: `${group}.${k} text on card`, fg: s.text, bg: card, min: TEXT_MIN });
      if (s.solid) {
        out.push({ name: `${group}.${k} solid on card`, fg: s.solid, bg: card, min: GRAPHIC_MIN });
        out.push({ name: `${group}.${k} solid on page`, fg: s.solid, bg: page, min: GRAPHIC_MIN });
      }
    }
  }
  for (const [k, s] of swatches(t.color.year)) out.push({ name: `year.${k} ink on bg`, fg: ink, bg: s.bg, min: TEXT_MIN });
  // 한성 Wrapped 카드(D-012): 그러데이션 양 끝(from·to) 위의 제목(accent)·본문(deep)·보조(muted) 글자
  const wrapped = (t.color.wrapped ?? {}) as Record<string, { from: string; to: string; accent: string } | string>;
  for (const [k, s] of Object.entries(wrapped)) {
    if (typeof s !== 'object') continue;
    for (const end of ['from', 'to'] as const) {
      out.push({ name: `wrapped.${k} accent on ${end}`, fg: s.accent, bg: s[end], min: TEXT_MIN });
      out.push({ name: `wrapped.${k} deep on ${end}`, fg: value(t, 'deep'), bg: s[end], min: TEXT_MIN });
      out.push({ name: `wrapped.${k} muted on ${end}`, fg: value(t, 'muted'), bg: s[end], min: TEXT_MIN });
    }
  }
  // 깊이와 누름(D-013): 표면 네 가지, 입체 주요 버튼(그러데이션 양 끝), 유리 막대
  const surface = t.color.surface as Record<string, string> | undefined;
  if (surface) {
    for (const fg of ['ink', 'muted', 'deep', 'blue']) out.push({ name: `surface.canvasTop ${fg}`, fg: value(t, fg), bg: surface.canvasTop, min: TEXT_MIN });
    for (const fg of ['ink', 'muted']) out.push({ name: `surface.sunken ${fg}`, fg: value(t, fg), bg: surface.sunken, min: TEXT_MIN });
  }
  const button = t.color.button as Record<string, string> | undefined;
  if (button) for (const end of ['top', 'bottom'] as const) out.push({ name: `button.primary onBlue on ${end}`, fg: value(t, 'onBlue'), bg: button[end], min: TEXT_MIN });
  // 섹션 색(D-014): 묶음 허브 머리·탭 글자(text on bg·card·canvasTop), 색 띠·탭 막대(solid), 진행 고리 그러데이션 양 끝(ringFrom·ringTo, 카드와 빈 고리 sunken 위)
  const section = (t.color.section ?? {}) as Record<string, Swatch & { ringFrom?: string; ringTo?: string } | string>;
  for (const [k, s] of Object.entries(section)) {
    if (typeof s !== 'object') continue;
    out.push({ name: `section.${k} text on bg`, fg: s.text, bg: s.bg, min: TEXT_MIN });
    out.push({ name: `section.${k} text on card`, fg: s.text, bg: card, min: TEXT_MIN });
    out.push({ name: `section.${k} deep on bg`, fg: value(t, 'deep'), bg: s.bg, min: TEXT_MIN });
    if (surface) out.push({ name: `section.${k} text on canvasTop`, fg: s.text, bg: surface.canvasTop, min: TEXT_MIN });
    if (s.solid) {
      out.push({ name: `section.${k} solid on card`, fg: s.solid, bg: card, min: GRAPHIC_MIN });
      out.push({ name: `section.${k} solid on page`, fg: s.solid, bg: page, min: GRAPHIC_MIN });
    }
    for (const end of ['ringFrom', 'ringTo'] as const) {
      const c = s[end];
      if (!c) continue;
      out.push({ name: `section.${k} ${end} on card`, fg: c, bg: card, min: GRAPHIC_MIN });
      if (surface) out.push({ name: `section.${k} ${end} on sunken`, fg: c, bg: surface.sunken, min: GRAPHIC_MIN });
    }
  }
  if (t.glass) {
    // 유리 바탕은 card의 alpha만큼 + 뒤에 지나가는 내용. 가장 밝은 내용(card)과 가장 어두운 내용(ink·deep·blue) 모두에서 본다
    for (const under of ['card', 'page', 'ink', 'deep', 'blue']) {
      const bg = blend(card, value(t, under), t.glass.alpha);
      for (const fg of ['ink', 'muted', 'blue']) out.push({ name: `glass over ${under} ${fg}`, fg: value(t, fg), bg, min: TEXT_MIN });
    }
  }
  return out;
}

// ---------- 색각 이상 흉내(D-011b) ----------
// Machado·Oliveira·Fernandes(2009) 행렬(심한 정도 1.0)로 선형 RGB에서 흉내 내고, CIE76 ΔE(Lab)로 두 색이 얼마나 다른지 본다.
const toLinear = (v: number): number => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toByte = (c: number): number => {
  const x = Math.min(1, Math.max(0, c));
  return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
};
const hexRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export type Vision = 'normal' | 'protanopia' | 'deuteranopia';
const CVD: Record<Exclude<Vision, 'normal'>, number[][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};
/** 색각 이상(vision)으로 본 색(0~255 세 값) */
export function simulate(hex: string, vision: Vision): number[] {
  if (vision === 'normal') return hexRgb(hex);
  const l = hexRgb(hex).map(toLinear);
  return CVD[vision].map((r) => toByte(r[0] * l[0] + r[1] * l[1] + r[2] * l[2]));
}
function lab(rgb: number[]): number[] {
  const [r, g, b] = rgb.map(toLinear);
  const f = (v: number) => (v > 216 / 24389 ? Math.cbrt(v) : ((24389 / 27) * v + 16) / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** 두 색의 차이(CIE76 ΔE). 소수 첫째 자리에서 내림 */
export function deltaE(a: string, b: string, vision: Vision = 'normal'): number {
  const [p, q] = [lab(simulate(a, vision)), lab(simulate(b, vision))];
  return Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 10) / 10;
}
/** 서로 구분돼야 하는 색 사이의 최소 ΔE(내가 정한 값: 10, 나란히 놓았을 때 바로 다르게 보이는 정도) */
export const CVD_MIN = 10;

/** 구분돼야 하는 색 묶음: 단위 두 색(제1·제2트랙의 진한 색), 이수구분 글자색(교양 세 가지는 같은 초록이라 하나로 본다) */
export function distinctPairs(t: Tokens): { name: string; a: string; b: string; vision: Vision; delta: number; ok: boolean }[] {
  const cat = t.color.category as Record<string, Swatch | string>;
  const [first, second] = Object.keys(cat).filter((k) => !k.startsWith('_'));
  const groups: [string, Record<string, string>][] = [
    ['단위', { [first]: (cat[first] as Swatch).solid!, [second]: (cat[second] as Swatch).solid! }],
    [
      '이수구분',
      Object.fromEntries(
        swatches(t.color.creditKind)
          .filter(([k]) => k !== 'liberal-elective' && k !== 'liberal')
          .map(([k, s]) => [k, s.text]),
      ),
    ],
  ];
  const out: { name: string; a: string; b: string; vision: Vision; delta: number; ok: boolean }[] = [];
  for (const [group, colors] of groups) {
    const names = Object.keys(colors);
    for (const vision of ['normal', 'protanopia', 'deuteranopia'] as const)
      for (let i = 0; i < names.length; i++)
        for (let j = i + 1; j < names.length; j++) {
          const delta = deltaE(colors[names[i]], colors[names[j]], vision);
          out.push({ name: `${group} ${names[i]}·${names[j]} (${vision})`, a: colors[names[i]], b: colors[names[j]], vision, delta, ok: delta >= CVD_MIN });
        }
  }
  return out;
}

/**
 * 섹션 색(D-014)이 트랙(category solid)·이수구분(creditKind text) 색과 헷갈리지 않는지: 섹션 진한 색마다 가장 가까운 색과의 ΔE.
 * 정상 눈 기준(섹션 색은 늘 묶음 이름·아이콘과 함께 나와 색각 이상 흉내까지는 보지 않는다, 내가 정한 것)
 */
export function sectionDistinct(t: Tokens): { name: string; nearest: string; delta: number; ok: boolean }[] {
  const section = (t.color.section ?? {}) as Record<string, Swatch | string>;
  const others: [string, string][] = [
    ...swatches(t.color.category).flatMap(([k, s]) => (s.solid ? [[`category.${k}`, s.solid] as [string, string]] : [])),
    ...swatches(t.color.creditKind).map(([k, s]) => [`creditKind.${k}`, s.text] as [string, string]),
  ];
  return swatches(section).map(([k, s]) => {
    const [nearest, delta] = others.map(([n, c]) => [n, deltaE(s.solid!, c)] as const).sort((a, b) => a[1] - b[1])[0];
    return { name: `section.${k}`, nearest, delta, ok: delta >= CVD_MIN };
  });
}

export function check(t: Tokens): { name: string; ratio: number; min: number; ok: boolean }[] {
  return pairs(t).map((p) => {
    const ratio = contrast(p.fg, p.bg);
    return { name: p.name, ratio, min: p.min, ok: ratio >= p.min };
  });
}

function main(argv: string[]) {
  const file = join(import.meta.dirname, '..', 'design', 'tokens.json');
  const tokens = JSON.parse(readFileSync(file, 'utf8'));
  const results = check(tokens);
  for (const r of results) console.log(`${r.ok ? '  ' : '✗ '}${r.ratio.toFixed(2).padStart(5)}  (기준 ${r.min})  ${r.name}`);
  const bad = results.filter((r) => !r.ok);
  console.log(bad.length === 0 ? `조합 ${results.length}개 모두 기준을 넘는다.` : `기준에 못 미치는 조합 ${bad.length}개`);
  const cvd = distinctPairs(tokens);
  for (const r of cvd.filter((x) => x.vision !== 'normal' || !x.ok)) console.log(`${r.ok ? '  ' : '✗ '}ΔE ${r.delta.toFixed(1).padStart(5)}  (기준 ${CVD_MIN})  ${r.name}`);
  console.log(cvd.every((x) => x.ok) ? `색각 이상 흉내: 구분해야 할 색 ${cvd.length}쌍 모두 ΔE ${CVD_MIN} 이상` : `색각 이상 흉내: 구분이 약한 쌍 ${cvd.filter((x) => !x.ok).length}개`);
  const sec = sectionDistinct(tokens);
  for (const r of sec) console.log(`${r.ok ? '  ' : '✗ '}ΔE ${r.delta.toFixed(1).padStart(5)}  (기준 ${CVD_MIN})  ${r.name} ↔ ${r.nearest}`);
  if (!argv.includes('--write')) return;
  const lowest = Math.min(...results.filter((r) => r.min === TEXT_MIN).map((r) => r.ratio));
  tokens.contrastChecked = {
    _note: `글자 4.5:1 이상, 막대·아이콘(solid) 3:1 이상(WCAG 2.1 AA). scripts/contrast-check.mts로 계산한 값. 가장 낮은 글자 대비 ${lowest.toFixed(2)}`,
    _bar: tokens.contrastChecked?._bar,
    ...Object.fromEntries(results.map((r) => [r.name, r.ratio])),
  };
  writeFileSync(file, `${JSON.stringify(tokens, null, 2)}\n`);
  console.log('tokens.json에 적었다.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
