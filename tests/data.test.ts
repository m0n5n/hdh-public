// 교육과정 데이터 검사. 운영 담당자가 JSON을 고친 뒤 이 테스트가 통과해야 배포된다.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import { unitFiles } from '../src/data/curriculum/units';
import { loadCurriculum, inYears } from '../src/lib/curriculum/load';
import { CATEGORIES, StudentSchema } from '../src/lib/curriculum/schema';
import { readFileSync } from 'node:fs';
import { loadSharedRoadmaps } from '../src/lib/roadmap';
import { sameData } from './baseline';

const cur = loadCurriculum();

describe('교육과정 데이터', () => {
  it('모든 파일이 정해진 형식을 따른다', () => {
    expect(cur.catalog.size).toBeGreaterThan(0);
    expect(cur.units.size).toBe(Object.keys(unitFiles).length);
  });

  it('units 폴더의 JSON 파일이 모두 목록(units/index.ts)에 들어 있다', () => {
    const onDisk = readdirSync(join(__dirname, '../src/data/curriculum/units')).filter((f) => f.endsWith('.json'));
    expect(onDisk.sort()).toEqual(Object.keys(unitFiles).sort());
  });

  it('과목 코드가 겹치지 않는다', () => {
    const codes = catalogJson.courses.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  for (const unit of cur.units.values()) {
    describe(unit.name, () => {
      it('모든 과목이 교과목 사전에 있다', () => {
        for (const v of unit.versions) {
          const missing = v.courses.map((c) => c.code).filter((c) => !cur.catalog.has(c));
          expect(missing, `${unit.id}: 사전에 없는 과목`).toEqual([]);
        }
      });

      it('한 판 안에 같은 과목이 두 번 들어 있지 않다', () => {
        for (const v of unit.versions) {
          const codes = v.courses.map((c) => c.code);
          expect(new Set(codes).size, `${unit.id}`).toBe(codes.length);
        }
      });

      it('선수과목이 실제 과목을 가리킨다', () => {
        for (const v of unit.versions) {
          for (const p of v.prerequisites) {
            expect(cur.catalog.has(p.course), `${unit.id}: ${p.course}`).toBe(true);
            for (const r of p.requires) expect(cur.catalog.has(r), `${unit.id}: ${r}`).toBe(true);
          }
        }
      });

      it('적용 학번 범위가 겹치지 않는다', () => {
        for (let y = 2015; y <= 2035; y++) {
          expect(unit.versions.filter((v) => inYears(v.years, y)).length, `${unit.id} ${y}학번`).toBeLessThanOrEqual(1);
        }
      });

      if (unit.kind === 'track' && !unit.sampleOnly) {
        it('융합전공 I의 한 전공(3/15/21)을 채울 만큼 과목이 있다', () => {
          const slot = cur.programs.find((p) => p.id === 'convergence-1')!.slots[0];
          for (const v of unit.versions) {
            for (const c of CATEGORIES) {
              const credits = v.courses.filter((x) => x.category === c).reduce((s, x) => s + cur.catalog.get(x.code)!.credits, 0);
              expect(credits, `${unit.id} ${c}`).toBeGreaterThanOrEqual(slot.min[c]);
            }
          }
        });
      }
    });
  }

  it('선수과목이 돌고 돌지 않는다(A를 들으려면 B, B를 들으려면 A)', () => {
    for (const unit of cur.units.values()) {
      for (const v of unit.versions) {
        const next = new Map<string, string[]>();
        for (const p of v.prerequisites) next.set(p.course, [...(next.get(p.course) ?? []), ...p.requires]);
        const visit = (code: string, path: string[]): void => {
          expect(path, `${unit.id}: ${[...path, code].join(' → ')}`).not.toContain(code);
          for (const r of next.get(code) ?? []) visit(r, [...path, code]);
        };
        for (const code of next.keys()) visit(code, []);
      }
    }
  });

  it('트랙 변경·전부(과) 기준이 모든 학번에 하나씩 있다', () => {
    for (let y = 2017; y <= 2035; y++) expect(cur.changeRules.filter((r) => inYears(r.years, y)).length, `${y}학번`).toBe(1);
  });

  it('가상 학생 파일이 모두 형식에 맞다', () => {
    const dir = join(__dirname, '../src/data/scenarios');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      expect(() => StudentSchema.parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))), f).not.toThrow();
    }
  });

  it('공개 로드맵 예시가 형식에 맞고, 실제 단위와 과목을 가리킨다', () => {
    for (const r of loadSharedRoadmaps()) {
      for (const id of [...Object.values(r.slots), ...r.additions.map((a) => a.unit)]) expect(cur.units.has(id), `${r.id}: ${id}`).toBe(true);
      for (const t of r.terms) for (const i of t.items) if (i.kind === 'course') expect(cur.catalog.has(i.code), `${r.id}: ${i.code}`).toBe(true);
    }
  });

  it('대체 과목 표의 과목이 사전에 있다', () => {
    for (const s of cur.substitutions) {
      expect(cur.catalog.has(s.from), s.from).toBe(true);
      expect(cur.catalog.has(s.to), s.to).toBe(true);
    }
  });
});

describe('과목표의 출처와 적용 학번 가정', () => {
  it.runIf(sameData)('트랙·학과 단위는 학교 교육과정소개 주소를 갖고, 판은 하나(2023학번부터)다', () => {
    for (const unit of cur.units.values()) {
      if (unit.kind === 'md') continue;
      expect(unit._source.length, unit.id).toBeGreaterThan(0);
      // 홈페이지 과목표가 없거나 시간표로 보탠 단위는 학교 시간표 조회 주소도 둔다(2026-11-27)
      expect(unit._source.every((u) => u.startsWith('https://hansung.ac.kr/') || u === 'https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp'), unit.id).toBe(true);
      expect(unit.versions.map((v) => v.years), unit.id).toEqual([{ from: 2023 }]);
      expect(unit.sampleOnly, unit.id).toBe(false);
    }
  });

  it('예시로 쓰던 가상 전공 과목코드가 사전에 남아 있지 않다', () => {
    expect(catalogJson.courses.filter((c) => /^(EC|EF|BD|CS)\d{3}$/.test(c.code))).toEqual([]);
  });

  it('마이크로디그리: AI 활용은 교양 과목 4개(교양교과목 표의 과목코드), 개인정보보호 실무는 융합보안학과 표에 있는 두 과목만 코드로 넣는다', () => {
    const security = new Set(cur.units.get('dept-convergence-security')!.versions[0].courses.map((c) => c.code));
    const ai = cur.units.get('md-ai')!.versions[0];
    expect(ai.courses.map((c) => c.code)).toEqual(['GEN0926', 'GEN0726', 'GEN0727', 'GEN0960']);
    expect(ai.uncodedCourses).toEqual([]);
    expect(ai.courses.map((c) => [cur.catalog.get(c.code)?.name, cur.catalog.get(c.code)?.credits, cur.catalog.get(c.code)?.liberalArts])).toEqual([
      ['AI와 SW 기초', 3, true],
      ['생활속의 빅데이터', 3, true],
      ['생활속의 인공지능', 3, true],
      ['생성형 AI의 활용', 3, true],
    ]);
    const privacy = cur.units.get('md-privacy')!.versions[0];
    expect(privacy.courses.map((c) => c.code)).toEqual(['Y040005', 'Y040029']);
    expect(privacy.courses.every((c) => security.has(c.code))).toBe(true);
    expect(privacy.uncodedCourses).toHaveLength(2);
  });

  it('가상 학생이 들은 과목은 모두 사전에 있고, 그 학기에 열리는 과목이다(옛 과목은 마지막 개설 학기 이전에 들었다)', () => {
    const dir = join(__dirname, '../src/data/scenarios');
    const files = readdirSync(dir).filter((x) => x.endsWith('.json'));
    expect(files).toHaveLength(8);
    for (const f of files) {
      const s = StudentSchema.parse(JSON.parse(readFileSync(join(dir, f), 'utf8')));
      for (const r of s.records) {
        const course = cur.catalog.get(r.code);
        expect(course, `${f}: ${r.code}`).toBeDefined();
        if (course!.retired) expect(r.term <= course!.lastOffered!, `${f}: ${r.code} ${r.term}`).toBe(true);
        else expect(course!.offered, `${f}: ${r.code} ${r.term}`).toContain(Number(r.term.slice(5)));
        // 교양 과목은 그 학기 영역 기록이 있으면 그 학기에 열렸던 과목이다
        const spans = course!.liberalAreas;
        if (spans) expect(spans.some((x) => x.from <= r.term && r.term <= x.to), `${f}: ${r.code} ${r.term} 개설 기록`).toBe(true);
      }
    }
  });

  it('교양: 가상 교양(GE…)·일반선택 예시(FR…)가 없고, 교양필수 묶음과 영역 인정 과목은 모두 사전에 있다', () => {
    expect([...cur.catalog.keys()].filter((c) => /^(GE|FR)d/.test(c))).toEqual([]);
    for (const v of cur.commons) {
      const rules = v.liberalRules!;
      expect(rules, v.id).toBeDefined();
      for (const code of [...rules.required.flatMap((g) => g.oneOf), ...rules.legacyAreaCredit.flatMap((l) => l.codes)]) expect(cur.catalog.has(code), `${v.id} ${code}`).toBe(true);
    }
    // 과목코드 형식(영문 대문자로 시작하는 3~10자)에 교양 코드가 맞는다
    for (const code of ['GEN0924', 'REQ0311', 'CCB0001', 'CCA0005', 'REQ0016', 'GEN0988', 'GEN1041']) expect(cur.catalog.has(code), code).toBe(true);
  });
});
