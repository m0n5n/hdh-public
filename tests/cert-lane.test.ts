// 로드맵의 "내게 맞는 자격증"(결정 89): 순서 · 넣을 학기 · 찾기. 날짜는 자격증 자료의 값 그대로다.
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap } from '../src/features/demo/data';
import { STUDENTS } from '../src/features/demo/state';
import { buildCertLane, searchCerts } from '../src/features/roadmap/certLane';
import { loadCalendar } from '../src/lib/calendar';
import { loadCertCatalog } from '../src/lib/certifications';
import { cur } from './fixtures';

const student = STUDENTS.song;
const certs = loadCertCatalog();
const input = { student, roadmap: buildInitialRoadmap('song', student), cur, certs, cal: loadCalendar(), today: '2026-12-30', goal: { job: '가상 직무', ids: ['cpa'] } };

describe('내게 맞는 자격증', () => {
  it('목표에 맞는 것과 내 전공 소개에 적힌 것이 접수가 가까운 순으로 나온다', () => {
    const v = buildCertLane(input);
    const cpa = v.rows.find((r) => r.id === 'cpa')!;
    expect(cpa).toMatchObject({ why: '가상 직무에 도움이 돼요', when: '접수까지 8일', soon: true, exam: '제62회 · 시험 2027년 2월 28일', at: null });
    const days = v.rows.flatMap((r) => r.when.match(/^접수까지 (\d+)일$/)?.[1] ?? []).map(Number);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    for (const r of v.rows) expect(certs.byId.get(r.id)!.status).toBe('verified');
  });
  it('시험 보는 학기에 넣고, 넣은 뒤에는 있는 자리를 말한다', () => {
    const row = buildCertLane(input).rows.find((r) => r.id === 'cpa')!;
    expect(row.term).toBeGreaterThan(student.completedTerms);
    const roadmap = { ...input.roadmap, terms: input.roadmap.terms.map((t) => (t.term === row.term ? { ...t, items: [...t.items, { kind: 'external' as const, name: row.name, status: 'planned' as const }] } : t)) };
    expect(buildCertLane({ ...input, roadmap }).rows.find((r) => r.id === 'cpa')!.at).toMatchObject({ term: row.term, text: `${row.termText}에 있어요` });
  });
  it('모아 둔 자격증 전체에서 띄어쓰기 없이도 찾는다', () => {
    expect(searchCerts(input, '정보보안').map((r) => r.name).some((n) => n.includes('정보보안'))).toBe(true);
    expect(searchCerts(input, '공인 회계사').map((r) => r.id)).toContain('cpa');
    expect(searchCerts(input, '없는자격증이름')).toEqual([]);
    expect(searchCerts(input, '  ')).toEqual([]);
  });
});
