// 학교 원문(학사 안내 페이지, 학업이수가이드·비교과 가이드북 텍스트 변환본, 규정 정리 md)을 문단으로 나눠 검색 색인(src/data/qa/qa-index.json)을 만드는 도구.
// "질문으로 찾기"가 이 색인에서 문단을 찾아 원문 그대로 보여 준다(답을 지어내지 않는다, 서버·AI API 없음).
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/qa-index.mts           # 문단 수와 크기만 보여 줌
//   node --experimental-strip-types scripts/qa-index.mts --write   # 파일에 씀(npm run build 앞에도 돈다: prebuild)
// 원문이 바뀌면 다시 돌린다. 같은 원문이면 같은 파일이 나온다(tests/qa.test.ts가 확인한다).
// 사람의 전화번호·이메일은 색인에 넣기 전에 가린다(부서 대표 번호도 같이 가린다).
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export type SourceKind = 'web' | 'pdf' | 'summary';

export interface SourceSpec {
  id: string;
  file: string;
  kind: SourceKind;
  /** 화면에 보일 자료 이름 */
  title: string;
}

/** 색인에 넣는 원문. 순서가 화면의 출처 순서다 */
export const SOURCES: SourceSpec[] = [
  { id: 'haksa', file: 'data-sources/school/학사안내/학교홈페이지_학사안내_원문_2026-11-27.md', kind: 'web', title: '학교 홈페이지 학사 안내' },
  { id: 'leave', file: 'data-sources/school/학사안내/휴학_복학_원문_2026-11-27.md', kind: 'web', title: '학교 홈페이지 휴학·복학 안내' },
  { id: 'guide', file: 'data-sources/school/PDF_텍스트/교육과정표/2026-1학기 수강신청 안내 및 학업이수가이드_260206.md', kind: 'pdf', title: '2026-1학기 수강신청 안내 및 학업이수가이드' },
  { id: 'excurr', file: 'data-sources/school/PDF_텍스트/비교과프로그램/2026학년도_HS학생성공_비교과_교육과정_가이드북.md', kind: 'pdf', title: '2026학년도 HS학생성공 비교과 교육과정 가이드북' },
  { id: 'points', file: 'data-sources/school/비교과프로그램/비교과_포인트_규정_2026.md', kind: 'summary', title: '비교과 포인트 규정 정리(학교 자료를 옮겨 적음)' },
  { id: 'exchange', file: 'data-sources/school/교환학생/교환학생_규정_정리.md', kind: 'summary', title: '교환학생 규정 정리(학교 자료를 옮겨 적음)' },
];

export interface Paragraph {
  /** 자료 순번(SOURCES) */
  s: number;
  /** 제목 경로(자료 이름 아래의 절·소제목) */
  path: string[];
  /** PDF 쪽(PDF 파일의 쪽 순서). 웹 페이지면 null */
  page: number | null;
  /** 출처 주소 */
  url: string;
  text: string;
}

export interface QaIndexFile {
  _note: string;
  sources: { id: string; title: string; kind: SourceKind; file: string; url: string }[];
  paragraphs: Paragraph[];
}

const MAX_CHARS = 600;
const MIN_CHARS = 25;

/** 전화번호·이메일 가리기 */
export function mask(s: string): string {
  return s
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '(이메일 가림)')
    .replace(/(?<!\d)0\d{1,2}[-.)\s]?\d{3,4}[-.\s]\d{4}(?!\d)/g, '(전화번호 가림)')
    // 지역번호 없이 적은 학교 내선(760-xxxx)
    .replace(/(?<![\d-])760-\d{4}(?!\d)/g, '(전화번호 가림)');
}

/** 글자·숫자가 거의 없는 줄(그림에서 빠져나온 숫자 부스러기, 쪽 번호, 목차 점선) */
const isNoise = (line: string): boolean => {
  if (/^-\s*\d+\s*-$/.test(line)) return true;
  if (/[·.]{6,}/.test(line)) return true;
  if (/^(바로가기|fnctId=|게시물 검색|게시글 리스트|총 \d+ 개의 게시물|제목|작성자|분류|전체보기)$/.test(line) || line.startsWith('fnctId=')) return true;
  const letters = (line.match(/[가-힣A-Za-z]/g) ?? []).length;
  return letters < 2;
};

const clean = (line: string): string => line.replace(/­/g, '').replace(/[ \t　]+/g, ' ').trim();

/** 웹 원문 줄이 소제목인지: 짧고 문장으로 끝나지 않는 줄, 또는 물음표로 끝나는 질문 */
const isWebHeading = (line: string): boolean =>
  (line.length <= 80 && /\?$/.test(line)) || (line.length <= 22 && !line.startsWith('|') && !/[.다음함됨임요)]$/.test(line) && !/^[-※●*·▶①-⑳\d]/.test(line));

/** PDF 원문 줄이 절 제목인지(Ⅰ., 1., 가. 로 시작하는 짧은 줄) */
const isPdfHeading = (line: string): boolean => line.length <= 40 && /^([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ][.\s]|\d{1,2}\.\s|[가-하]\.\s)/.test(line);

/** 줄 묶음을 문단으로. 길면 줄 경계에서 자른다 */
function pushChunks(out: { heading: string | null; text: string }[], heading: string | null, lines: string[]) {
  let buf: string[] = [];
  let size = 0;
  const flush = () => {
    const text = buf.join('\n').trim();
    if (text.length >= MIN_CHARS) out.push({ heading, text });
    buf = [];
    size = 0;
  };
  for (const l of lines) {
    if (size + l.length > MAX_CHARS && buf.length > 0) flush();
    buf.push(l);
    size += l.length + 1;
  }
  flush();
}

/** 웹 원문(학사 안내): 한 페이지의 줄을 소제목 단위로 */
function webChunks(lines: string[]): { heading: string | null; text: string }[] {
  const out: { heading: string | null; text: string }[] = [];
  let heading: string | null = null;
  let body: string[] = [];
  for (const raw of lines) {
    const l = clean(raw);
    if (!l || isNoise(l)) continue;
    if (isWebHeading(l)) {
      if (body.length > 0) pushChunks(out, heading, body);
      heading = l;
      body = [];
      continue;
    }
    body.push(l);
  }
  if (body.length > 0) pushChunks(out, heading, body);
  return out;
}

/** PDF 원문: 빈 줄로 나뉜 덩어리를 문단으로, 너무 짧은 덩어리는 다음 덩어리와 합친다 */
function pdfChunks(lines: string[]): { heading: string | null; text: string }[] {
  const blocks: string[][] = [];
  let cur: string[] = [];
  for (const raw of lines) {
    const l = clean(raw);
    if (!l) {
      if (cur.length > 0) blocks.push(cur);
      cur = [];
      continue;
    }
    if (isNoise(l)) continue;
    cur.push(l);
  }
  if (cur.length > 0) blocks.push(cur);
  const out: { heading: string | null; text: string }[] = [];
  let heading: string | null = null;
  let carry: string[] = [];
  for (const b of blocks) {
    const h = b.find(isPdfHeading);
    if (h) heading = h;
    const lines2 = [...carry, ...b];
    if (lines2.join('').length < 80) {
      carry = lines2;
      continue;
    }
    carry = [];
    pushChunks(out, heading, lines2);
  }
  if (carry.length > 0) pushChunks(out, heading, carry);
  return out;
}

/** "## 제목 (6213)" 절과 그 안의 줄 */
function sections(text: string): { title: string; body: string[] }[] {
  const out: { title: string; body: string[] }[] = [];
  let cur: { title: string; body: string[] } | null = null;
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const m = /^##\s+(.+)$/.exec(line);
    if (m) {
      cur = { title: m[1].trim(), body: [] };
      out.push(cur);
    } else if (cur) cur.body.push(line);
  }
  return out;
}

const stripFence = (lines: string[]) => lines.filter((l) => !/^```/.test(l.trim()));

function buildWeb(text: string, s: number): { paragraphs: Paragraph[]; url: string } {
  const head = /출처:\s*(https?:\/\/\S+)/.exec(text)?.[1] ?? '';
  const paragraphs: Paragraph[] = [];
  for (const sec of sections(text)) {
    const num = /\((\d+)\)\s*$/.exec(sec.title)?.[1];
    const own = sec.body.map((l) => /^출처:\s*(https?:\/\/\S+)/.exec(l.trim())?.[1]).find(Boolean);
    const url = own ?? (num ? head.replace('{번호}', num) : head);
    const title = sec.title.replace(/\s*\(\d+\)\s*$/, '');
    const body = stripFence(sec.body.filter((l) => !/^출처:/.test(l.trim())));
    for (const c of webChunks(body)) paragraphs.push({ s, path: c.heading && c.heading !== title ? [title, c.heading] : [title], page: null, url, text: mask(c.text) });
  }
  return { paragraphs, url: head.includes('{번호}') ? 'https://www.hansung.ac.kr/hansung/6248/subview.do' : head };
}

function buildPdf(text: string, s: number): { paragraphs: Paragraph[]; url: string } {
  const url = /^- 출처:\s*(https?:\/\/\S+)/m.exec(text)?.[1] ?? '';
  const paragraphs: Paragraph[] = [];
  for (const sec of sections(text)) {
    const page = Number(/^p\.(\d+)$/.exec(sec.title)?.[1]);
    if (!page) continue;
    for (const c of pdfChunks(stripFence(sec.body))) paragraphs.push({ s, path: c.heading ? [`${page}쪽`, c.heading] : [`${page}쪽`], page, url, text: mask(c.text) });
  }
  return { paragraphs, url };
}

/** 정리 md: 출처 목록([A] … https://…)과 ##·### 절. 절 제목의 [A] 표시로 출처 주소를 고른다 */
function buildSummary(text: string, s: number): { paragraphs: Paragraph[]; url: string } {
  const refs = new Map<string, string>();
  for (const m of text.matchAll(/^- \[([^\]]+)\][^\n]*?(https?:\/\/\S+)/gm)) refs.set(m[1], m[2].replace(/[)）]$/, ''));
  const first = [...refs.values()][0] ?? '';
  const paragraphs: Paragraph[] = [];
  let h2 = '';
  let h3 = '';
  let buf: string[] = [];
  const flush = () => {
    const lines = buf.map(clean).filter((l) => l && !/^\|[-|\s]+\|$/.test(l));
    buf = [];
    if (!h2 || lines.length === 0) return;
    const tags = [...`${h2} ${h3}`.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    // 출처 표시([A] 등)가 없는 절(앱에 반영할 점, 아직 확인 못 한 것)은 학교 원문이 아니므로 넣지 않는다
    if (tags.length === 0) return;
    const url = tags.map((t) => refs.get(t.split(' ')[0])).find(Boolean) ?? first;
    const strip = (x: string) => x.replace(/\s*(\[[^\]]+\])+\s*$/, '').trim();
    const out: { heading: string | null; text: string }[] = [];
    pushChunks(out, null, lines);
    for (const c of out) paragraphs.push({ s, path: h3 ? [strip(h2), strip(h3)] : [strip(h2)], page: null, url, text: mask(c.text.replace(/\*\*/g, '')) });
  };
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const m2 = /^##\s+(.+)$/.exec(line);
    const m3 = /^###\s+(.+)$/.exec(line);
    if (m2 || m3) {
      flush();
      if (m2) {
        h2 = m2[1].trim();
        h3 = '';
      } else h3 = m3![1].trim();
      continue;
    }
    if (/^#\s/.test(line)) continue;
    if (line.trim() === '') {
      // 빈 줄: 목록·표가 끝났으면 문단을 닫는다
      if (buf.join('').length > 200) flush();
      continue;
    }
    buf.push(line);
  }
  flush();
  return { paragraphs, url: first };
}

export function buildIndex(read: (file: string) => string, sources: SourceSpec[] = SOURCES): QaIndexFile {
  const out: QaIndexFile = {
    _note: '학교 원문을 문단으로 나눈 검색 색인. scripts/qa-index.mts가 만든다(손으로 고치지 않는다). 전화번호·이메일은 가렸다.',
    sources: [],
    paragraphs: [],
  };
  sources.forEach((src, s) => {
    const text = read(src.file);
    const built = src.kind === 'web' ? buildWeb(text, s) : src.kind === 'pdf' ? buildPdf(text, s) : buildSummary(text, s);
    out.sources.push({ id: src.id, title: src.title, kind: src.kind, file: src.file, url: built.url });
    // 같은 자료 안에서 글이 똑같은 문단(쪽마다 되풀이되는 머리말 등)은 한 번만 넣는다
    const seen = new Set<string>();
    for (const p of built.paragraphs) {
      if (seen.has(p.text)) continue;
      seen.add(p.text);
      out.paragraphs.push(p);
    }
  });
  return out;
}

export function indexText(index: QaIndexFile): string {
  return `{\n  "_note": ${JSON.stringify(index._note)},\n  "sources": [\n${index.sources.map((s) => `    ${JSON.stringify(s)}`).join(',\n')}\n  ],\n  "paragraphs": [\n${index.paragraphs.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`;
}

export const OUT = 'src/data/qa/qa-index.json';

function main(argv: string[]) {
  const root = process.cwd();
  const index = buildIndex((f) => readFileSync(join(root, f), 'utf8'));
  const text = indexText(index);
  console.log(`문단 ${index.paragraphs.length}개, ${(Buffer.byteLength(text) / 1024).toFixed(0)}KB → ${OUT}`);
  index.sources.forEach((s, i) => console.log(`  ${s.title}: ${index.paragraphs.filter((p) => p.s === i).length}문단`));
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  mkdirSync(join(root, 'src/data/qa'), { recursive: true });
  writeFileSync(join(root, OUT), text);
  console.log(`썼다: ${OUT}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
