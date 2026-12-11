// 학교 상담 자료(CSV)를 상담 길찾기 데이터(src/data/consult/*.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/consult-import.mts            # 바뀔 내용과 뺀 줄만 보여 줌
//   node --experimental-strip-types scripts/consult-import.mts --write    # 파일에 씀
//
// 입력(data-sources/school/상담/)
//   상담_프로그램_2025-2026.csv   스마트자기관리시스템의 상담·컨설팅·멘토링·튜터링 프로그램(공개 목록)
//   상담_창구_대조_2026-11-27.csv  주제별 창구 초안(상담_창구_안내_초안.csv)을 학교 원문과 대조해 맞는 것만 남긴 표
//
// 원자료의 "분야" 칸은 이름으로 자동 분류한 값이라 틀린 줄이 있다(예: ROTC 행사가 마음·심리).
// 그래서 분야 칸을 쓰지 않고 아래 RULES로 다시 분류하고, 상담이 아닌 줄(교육·설문·행사·홍보)은 뺀다.
// 사람 이름·연락처는 원자료에 없고, 여기서도 만들지 않는다(운영 부서 이름과 공식 주소만).
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function records(text: string): Record<string, string>[] {
  const [head, ...body] = parseCsv(text);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/** 상담 길찾기 주제(src/lib/consult/topics.ts의 TOPIC_IDS와 같은 값) */
export type ProgramTopic = 'design' | 'study' | 'career' | 'mind' | 'writing' | 'international';

/**
 * 프로그램 이름으로 다시 분류한다. 위에서부터 처음 맞는 규칙을 쓴다.
 * topic이 null이면 상담·컨설팅·멘토링·튜터링이 아니라서 뺀다(reason에 까닭).
 */
export const RULES: { test: RegExp; topic: ProgramTopic | null; reason?: string }[] = [
  { test: /ROTC|Festival/i, topic: null, reason: '학군단 행사' },
  { test: /홍보단|홍보 캠페인/, topic: null, reason: '홍보 활동' },
  { test: /폭력예방교육|생명존중교육|중독\s?예방|인권서포터즈/, topic: null, reason: '예방 교육·봉사단' },
  { test: /실태조사|설문|수요조사|현황조사|만족도조사|K-NSSE|K-CESA|진단평가/, topic: null, reason: '조사·평가' },
  { test: /Lunch with the President|간담회|개관식/i, topic: null, reason: '간담회·행사' },
  { test: /발표회|성과공유회|워크숍|Workshop|교류의 장|설명회/i, topic: null, reason: '발표·행사' },
  { test: /전공 특강/, topic: null, reason: '전공 특강' },
  { test: /전문가 협업 컨설팅/, topic: null, reason: '학과 실무 프로젝트(학생 상담 아님)' },
  { test: /MD 연계 소모임/, topic: null, reason: '마이크로디그리 학습 소모임' },
  { test: /표현능력 상담/, topic: 'writing' },
  { test: /외국인 유학생 상담/, topic: 'international' },
  { test: /전공설계지도|트라이앵글|트랙\s?멘토링|트랙멘토링|짝선후배|디대의 마블|교수님과 함께하는 소규모 멘토링/, topic: 'design' },
  { test: /진로진단상담|진로|취업|직업흥미|에니어그램|빌드업|점프업|클리닉|직무|Career|현직자|AI 실무 활용/i, topic: 'career' },
  { test: /심리|집단상담|마음건강 자가진단|자기효능감/, topic: 'mind' },
  { test: /튜터링|학습컨설팅/, topic: 'study' },
];

/** "2025.03.09(Sun) ~ 2025.06.16(Mon)" → { start: "2025-03-09", end: "2025-06-16" } */
export function parsePeriod(text: string): { start: string; end: string } | null {
  const m = [...text.matchAll(/(\d{4})\.(\d{2})\.(\d{2})/g)].map((x) => `${x[1]}-${x[2]}-${x[3]}`);
  return m.length >= 2 ? { start: m[0], end: m[1] } : m.length === 1 ? { start: m[0], end: m[0] } : null;
}

export interface ConsultProgram {
  id: string;
  topic: ProgramTopic;
  name: string;
  department: string;
  apply: { start: string; end: string };
  run: { start: string; end: string } | null;
  target: string;
  url: string;
}

export function buildPrograms(text: string): { programs: ConsultProgram[]; excluded: { id: string; name: string; reason: string }[]; reclassified: { id: string; name: string; from: string; to: string }[] } {
  const programs: ConsultProgram[] = [];
  const excluded: { id: string; name: string; reason: string }[] = [];
  const reclassified: { id: string; name: string; from: string; to: string }[] = [];
  const FROM: Record<string, ProgramTopic | ''> = { '전공 설계': 'design', '공부·학습': 'study', '진로·취업': 'career', '마음·심리': 'mind', '글쓰기·발표': 'writing', '외국인 유학생': 'international', 기타: '' };
  for (const r of records(text)) {
    const id = r['프로그램번호'];
    const name = r['프로그램명'];
    const rule = RULES.find((x) => x.test.test(name));
    if (!rule) {
      excluded.push({ id, name, reason: '분류 규칙에 맞지 않음' });
      continue;
    }
    if (!rule.topic) {
      excluded.push({ id, name, reason: rule.reason ?? '' });
      continue;
    }
    const apply = parsePeriod(r['신청기간']);
    if (!apply) throw new Error(`${id} ${name}: 신청기간을 읽지 못했다(${r['신청기간']})`);
    if (FROM[r['분야']] !== rule.topic) reclassified.push({ id, name, from: r['분야'], to: rule.topic });
    if (!/^https:\/\/hsportal\.hansung\.ac\.kr\//.test(r['상세주소'])) throw new Error(`${id}: 상세주소가 스마트자기관리시스템 주소가 아니다`);
    programs.push({ id: `cp-${id}`, topic: rule.topic, name, department: r['운영부서'], apply, run: parsePeriod(r['운영기간']), target: r['모집대상'], url: r['상세주소'] });
  }
  programs.sort((a, b) => a.apply.start.localeCompare(b.apply.start) || a.id.localeCompare(b.id));
  return { programs, excluded, reclassified };
}

export interface ConsultDesk {
  topic: string;
  title: string;
  when: string;
  /** 창구(역할·부서). 학교 원문에서 확인하지 못했으면 null */
  desk: string | null;
  how: string | null;
  /** 근거. 주소면 링크로 보인다 */
  sources: string[];
  _unverified?: string[];
}

export function buildDesks(text: string): ConsultDesk[] {
  return records(text).map((r) => {
    const split = (v: string) => v.split('|').map((x) => x.trim()).filter(Boolean);
    const unverified = split(r['확인하지 못한 것']);
    return {
      topic: r['id'],
      title: r['주제'],
      when: r['이럴 때'],
      desk: r['창구(확인)'] || null,
      how: r['방법(확인)'] || null,
      sources: split(r['근거(확인)']),
      ...(unverified.length > 0 ? { _unverified: unverified } : {}),
    };
  });
}

function main() {
  const dir = join('data-sources', 'school', '상담');
  const write = process.argv.includes('--write');
  const progs = buildPrograms(readFileSync(join(dir, '상담_프로그램_2025-2026.csv'), 'utf8'));
  const desks = buildDesks(readFileSync(join(dir, '상담_창구_대조_2026-11-27.csv'), 'utf8'));
  console.log(`프로그램 ${progs.programs.length}개 넣음, ${progs.excluded.length}개 뺌, ${progs.reclassified.length}개 분야 바꿈. 창구 ${desks.length}개`);
  for (const x of progs.excluded) console.log(`  뺌 ${x.id} ${x.name} (${x.reason})`);
  for (const x of progs.reclassified) console.log(`  분야 ${x.id} ${x.name}: ${x.from} → ${x.to}`);
  if (!write) return;
  const out = join('src', 'data', 'consult');
  mkdirSync(out, { recursive: true });
  const programsJson = {
    _note: '스마트자기관리시스템의 상담·컨설팅·멘토링·튜터링 프로그램(2025~2026, 공개 목록). scripts/consult-import.mts가 data-sources/school/상담/상담_프로그램_2025-2026.csv에서 만든다. 손으로 고치지 않는다. 분야는 이름으로 다시 분류했고 상담이 아닌 줄은 뺐다.',
    _source: ['https://hsportal.hansung.ac.kr/ko/program/all'],
    collectedAt: '2026-11-27',
    programs: progs.programs,
  };
  const desksJson = {
    _note: '주제별 상담 창구. data-sources/school/상담/상담_창구_대조_2026-11-27.csv(초안을 학교 원문과 대조한 표)에서 scripts/consult-import.mts가 만든다. 원문에서 확인하지 못한 창구·방법은 비워 두고 _unverified에 적는다. 사람 이름·연락처는 넣지 않는다.',
    checkedAt: '2026-11-27',
    desks,
  };
  writeFileSync(join(out, 'programs.json'), JSON.stringify(programsJson, null, 2) + '\n');
  writeFileSync(join(out, 'desks.json'), JSON.stringify(desksJson, null, 2) + '\n');
  console.log(`썼다: ${out}/programs.json, ${out}/desks.json`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
