// 트랙가이드북에서 옮긴 진로 · 추천 조합 자료(AN-2)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import raw from '../src/data/career/track-careers.json';
import { loadTrackCareers, TrackCareersSchema } from '../src/lib/career/trackCareers';
import { loadDirectory } from '../src/lib/curriculum/directory';
import { loadCurriculum } from '../src/lib/curriculum/load';

const data = TrackCareersSchema.parse(raw);
const cur = loadCurriculum();
const dir = loadDirectory();
const book = readFileSync('data-sources/school/PDF_텍스트/교육과정표/2026 유연학사제 및 트랙가이드북.md', 'utf8');
const squash = (s: string) => s.normalize('NFC').replace(/[\s·ㆍ・‧･․,./()&-]/g, '').toLowerCase();
const pageText = (p: number) => {
  const m = new RegExp(`^## p\\.${p}$([\\s\\S]*?)(?=^## p\\.|$(?![\\s\\S]))`, 'm').exec(book);
  return m?.[1] ?? '';
};

describe('트랙가이드북 진로 자료', () => {
  it('쪽수가 책자에 있고, 그 쪽에 전공 이름이나 진로 칸이 있다', () => {
    for (const u of data.units) expect(pageText(u.page), u.name).toContain('졸업 후 진로');
    for (const r of data.recommends) expect(pageText(r.page), `${r.from} → ${r.to}`).toContain('연계트랙');
  });

  it('직업 이름은 그 쪽의 글에 있다(지어낸 진로가 없다)', () => {
    // 책자의 칸이 두 줄로 나뉘어 이어 붙인 글에는 연달아 나오지 않거나, 오타를 고치거나, 한 칸의 두 직업을 나눈 이름.
    // 하나씩 원문과 맞춰 본 목록이다(docs/measure/track-careers.md). 새 이름은 원문을 보고 나서 더한다
    const checked = [
      '39 민속 연구자',
      '47 예체능계열 교수',
      '49 공연/문화예술 디지털 콘텐츠 제작자',
      '51 문화예술기획자',
      '65 공공기관·공기업 인사담당자',
      '73 브랜드 관리자',
      '77 디지털 비즈니스 기획자',
      '89 영화 프로듀서',
      '95 아트디렉터',
      '95 박물관/미술관 학예사',
      '95 지자체 문화재단 전시기획자',
      '97 방송국 무대 및 무대디자인회사 디자이너',
      '109 인터랙티브 영상/애니메이션 콘텐츠 개발자',
      '109 디지털 방송/광고 콘텐츠 제작자',
      '109 게임 그래픽 및 애니메이션 제작자',
      '109 가상현실, 증강현실 등 실감형 콘텐츠 및 어플리케이션 개발자',
      '109 실감형 엔터테인먼트 콘텐츠 및 서비스 개발자',
      '109 그래픽 기반 2D/3D 응용소프트웨어 개발자',
      '109 2D/3D 모바일 어플리케이션 개발자',
      '109 컴퓨터 비전 관련 소프트웨어 개발자',
      '115 종합반도체기업 일반직',
      '115 파운드리업체 일반직',
      '127 디지털콘텐츠 기획자',
      '147 세미퍼머넌트 전문가',
      '147 문화센터 방과후 교사',
      '147 뷰티서비스업 경영관리자',
      '151 온라인외식 창업전문가',
      '155 언어문화 연구자',
      '161 공연/무대의상연출가',
    ];
    const missing = data.units.flatMap((u) => {
      const text = squash(pageText(u.page));
      return u.jobs.filter((j) => !text.includes(squash(j.name))).map((j) => `${u.page} ${j.name}`);
    });
    expect(missing).toEqual(checked);
  });

  it('추천하는 전공과 추천받는 전공은 모두 지금 고를 수 있고, 자료에도 있다', () => {
    const inBook = new Set(data.units.map((u) => u.unitId));
    for (const id of [...inBook, ...data.recommends.flatMap((r) => [r.from, r.to])]) {
      expect(cur.units.has(id), id).toBe(true);
      expect(dir.byUnit.get(id)?.notice ?? null, id).toBeNull();
      expect(inBook.has(id), id).toBe(true);
    }
  });

  it('이름 · 단과대 · 학부는 학교 전공 목록과 같다', () => {
    for (const u of data.units) {
      const e = dir.byUnit.get(u.unitId)!;
      expect([u.name, u.college, u.affiliation]).toEqual([e.name, e.college, e.affiliation]);
    }
  });

  it('같은 짝이 두 번 없고 자기 자신을 추천하지 않는다', () => {
    const keys = data.recommends.map((r) => `${r.from}>${r.to}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(data.recommends.filter((r) => r.from === r.to)).toEqual([]);
    expect(new Set(data.units.map((u) => u.unitId)).size).toBe(data.units.length);
  });

  it('지금 열리는 트랙은 38개이고, 진로가 비어 있는 트랙은 책자에 기관 이름만 있는 두 곳뿐이다', () => {
    const tracks = [...loadTrackCareers().byUnit.values()].filter((u) => u.unitId.startsWith('track-'));
    expect(tracks).toHaveLength(38);
    const empty = tracks.filter((t) => t.jobs.length === 0);
    expect(empty.map((t) => dir.byUnit.get(t.unitId)!.name).sort()).toEqual(['AI로봇융합트랙', '기계시스템디자인트랙']);
    for (const t of empty) expect(t.workplaces.length).toBeGreaterThan(0);
  });

  it('교수 이름 · 전화 · 이메일 · 경력이 들어 있지 않다', () => {
    const text = JSON.stringify(data.units) + JSON.stringify(data.recommends);
    expect(text).not.toMatch(/\d{2,4}-\d{3,4}(-\d{4})?/);
    expect(text).not.toMatch(/@|Tel|경력|교수진|연구실|박사|석사/);
    // 책자의 교수 소개 줄(이름 + 경력)에서 이름을 모아 하나도 없는지 본다. 이름은 시험에 적지 않는다
    const names = [...new Set([...book.matchAll(/^\s*(?:트랙교수진\s+)?([가-힣]{2,4})\s+경력\s/gm)].map((m) => m[1]))];
    expect(names.length).toBeGreaterThan(100);
    expect(names.filter((n) => text.includes(n))).toEqual([]);
  });

  it('확실하지 않은 줄은 화면으로 나가지 않는다', () => {
    const t = loadTrackCareers();
    const unsureJobs = data.units.flatMap((u) => u.jobs.filter((j) => j.unsure).map((j) => [u.unitId, j.name] as const));
    expect(unsureJobs.length).toBeGreaterThan(0);
    for (const [id, name] of unsureJobs) expect(t.byUnit.get(id)!.jobs).not.toContain(name);
    for (const r of data.recommends.filter((x) => x.unsure)) expect(t.recommends.get(r.from)!.map((x) => x.to)).not.toContain(r.to);
  });
});
