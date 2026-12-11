// 마이크로디그리 29개 과정(2026 운영): scripts/curriculum-md.mts가 학교 안내와 시간표 과목코드로 만든 단위 파일.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/curriculum/catalog.json';
import { unitFiles } from '../src/data/curriculum/units';
import { buildMd, formOf, MD_IDS, offeredOf, readMdCsv, unitText, type Course, type MdUnit } from '../scripts/curriculum-md.mjs';
import { assess } from '../src/lib/engine';
import { cur, kim, withStudent } from './fixtures';

const rows = readMdCsv(readFileSync(join(__dirname, '../data-sources/school/시간표/마이크로디그리_과목코드_2026.csv'), 'utf8'));
const mds = [...cur.units.values()].filter((u) => u.kind === 'md');

describe('과정표 읽기', () => {
  it('29개 과정 121과목, 유형 표기("(유형1) 융합형", "(유형 2) 현장심화형")를 읽는다', () => {
    expect(rows).toHaveLength(121);
    expect(new Set(rows.map((r) => r.md)).size).toBe(29);
    expect(formOf('(유형 2) 현장심화형')).toBe('현장심화형');
    expect(() => formOf('유형 3')).toThrow();
    // 여름학기는 1학기, 겨울학기는 2학기로 본다
    expect(offeredOf(['20251', '20262'])).toEqual([1, 2]);
    expect(offeredOf(['20263'])).toEqual([1]);
    expect(offeredOf(['20264'])).toEqual([2]);
  });
});

describe('저장소의 마이크로디그리 단위', () => {
  it('29개 과정이 모두 있고, 단위 파일은 도구가 만든 것과 같다', () => {
    expect(mds.map((u) => u.id).sort()).toEqual(Object.values(MD_IDS).sort());
    const prev = new Map(Object.entries(unitFiles).map(([f, u]) => [f.replace(/\.json$/, ''), u as Record<string, unknown>]));
    const built = buildMd(rows, catalogJson.courses as Course[], prev);
    // 과목 사전에는 이미 다 들어 있다
    expect(built.added).toEqual([]);
    for (const u of built.units as MdUnit[]) {
      expect(unitText(u, prev.get(u.id)!), u.id).toBe(readFileSync(join(__dirname, `../src/data/curriculum/units/${u.id}.json`), 'utf8'));
    }
  });

  it('과목코드를 모두 찾은 과정은 14개다(AI 활용 포함)', () => {
    const full = mds.filter((u) => u.versions[0].uncodedCourses.length === 0).map((u) => u.id).sort();
    expect(full).toEqual(
      ['md-dual-editor', 'md-ai', 'md-data-problem-solving', 'md-on-device-ai', 'md-global-business', 'md-xr', 'md-science-tech', 'md-hancom-digital-work', 'md-webtoon', 'md-photo-video', 'md-vfx', 'md-counseling', 'md-franchise', 'md-electrical'].sort(),
    );
  });

  it('유형과 9학점 이수 기준은 학교 안내대로', () => {
    for (const u of mds) expect(u.md?.credits, u.id).toBe(9);
    expect(cur.units.get('md-dual-editor')!.md).toEqual({ type: '유형1', form: '융합형', credits: 9, category: '전공선택' });
    expect(cur.units.get('md-science-tech')!.md).toEqual({ type: '유형1', form: '대학공동형', credits: 9, category: '일반교양' });
    expect(cur.units.get('md-webtoon')!.md).toEqual({ type: '유형2', form: '현장심화형', credits: 9, category: 'MD전공선택' });
  });

  it('같은 이름 과목코드가 여럿인 과목(딥러닝, 머신러닝 등)은 고르지 않고 이름으로 둔다', () => {
    const medical = cur.units.get('md-medical-data')!.versions[0];
    expect(medical.courses.map((c) => c.code)).toEqual(['M020039', 'V030061']);
    expect(medical.uncodedCourses).toEqual(['딥러닝']);
    expect(cur.units.get('md-trustworthy-ai')!.versions[0].uncodedCourses).toEqual(['머신러닝']);
    for (const code of ['M034010', 'Y030018', 'V041007', 'Y030013']) for (const u of mds) expect(u.versions[0].courses.some((c) => c.code === code), `${u.id} ${code}`).toBe(false);
  });

  it('AI 활용은 이미 들어 있던 교양 과목 4개 그대로, 개인정보보호 실무는 두 과목만 코드로', () => {
    expect(cur.units.get('md-ai')!.versions[0].courses.map((c) => c.code)).toEqual(['GEN0926', 'GEN0726', 'GEN0727', 'GEN0960']);
    expect(cur.units.get('md-privacy')!.versions[0].courses.map((c) => c.code)).toEqual(['Y040005', 'Y040029']);
  });

  it('과목 사전에 없던 MD 과목은 시간표 이름·학점·학기로 더했다(예: 웹툰 과정 스토리텔링 워크샵)', () => {
    expect(cur.catalog.get('M037002')).toMatchObject({ name: '스토리텔링 워크샵', credits: 3, offered: [1] });
    // 계절학기에만 열린 과목은 최근 개설 정보로 알린다
    expect(cur.catalog.get('Y070004')!.recentOffering).toMatchObject({ status: 'seasonal-only', lastTerm: '2026-여름' });
  });

  it('MD를 더하면 과목코드로만 세어 9학점을 판정한다(웹툰 과정 4과목 가운데 3과목을 들은 경우)', () => {
    const s = withStudent(kim, {
      additions: [{ type: 'md', unit: 'md-webtoon' }],
      extraRecords: [
        { term: '2025-1', code: 'M037001', grade: 'A0', area: 'free' },
        { term: '2025-1', code: 'M037002', grade: 'B+', area: 'free' },
        { term: '2025-2', code: 'M037004', grade: 'A0', area: 'free' },
      ],
    });
    const md = assess(s, cur).report.additions.find((a) => a.unitId === 'md-webtoon')!;
    expect(md.remaining).toBe(0);
  });
});
