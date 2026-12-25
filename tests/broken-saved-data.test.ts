// 지금 교육과정에 없는 전공이 담긴 저장값·백업 파일, 값을 바꾼 상담 공유 링크를 열어도 앱이 멈추지 않는다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInitialRoadmap, cur } from '../src/features/demo/data';
import { backupFits, roadmapFits, studentFits } from '../src/features/demo/usable';
import { buildImportPreview } from '../src/features/mydata/viewModel';
import { buildCardViewModel, signalText } from '../src/features/consult/viewModel';
import { parseBackup } from '../src/lib/backup';
import { StudentSchema } from '../src/lib/curriculum/schema';
import { SIGNAL_FIELDS, loadConsultData, unpack } from '../src/lib/consult';
import { demoStudents } from '../src/lib/school';

const student = StudentSchema.parse(JSON.parse(readFileSync('src/data/scenarios/lim-gaon.json', 'utf8')));
const roadmap = { ...buildInitialRoadmap('me', student, []), representative: true };
const file = (s: object = {}, r: object = {}) => ({
  app: 'hdh',
  schema: 2,
  exportedAt: '2026-12-25T00:00:00.000Z',
  items: { 'hdh-me-v1': { student: { ...student, ...s } }, 'hdh-demo-v1': { roadmaps: { me: [{ ...roadmap, ...r }] } } },
});

describe('저장값이 지금 교육과정으로 계산되는지', () => {
  it('체험 학생 전부와 그 처음 로드맵은 계산된다', () => {
    for (const [id, s] of Object.entries(demoStudents())) {
      expect(studentFits(s, cur), id).toBe(true);
      expect(roadmapFits(s, buildInitialRoadmap(id as 'kim', s), cur), id).toBe(true);
    }
  });
  it('없는 전공·과정·더하기·학번은 계산되지 않는다', () => {
    for (const over of [{ program: 'gone' }, { slots: { primary: 'gone' } }, { additions: [{ type: 'md' as const, unit: 'gone' }] }]) {
      expect(studentFits({ ...student, ...over } as typeof student, cur)).toBe(false);
      expect(roadmapFits(student, { ...roadmap, ...over } as typeof roadmap, cur)).toBe(false);
    }
    expect(studentFits({ ...student, admissionYear: 1900 }, cur)).toBe(false);
  });
});

describe('백업 가져오기', () => {
  const preview = (f: object, current: Record<string, string> = {}) => buildImportPreview(parseBackup(f), current, 'merge');
  it('열 수 있는 파일은 그대로 받는다', () => expect(preview(file()).ok).toBe(true));
  it('내 정보나 내 로드맵에 없는 전공·과정이 있으면 받지 않는다(지금 데이터를 덮어쓰지 않는다)', () => {
    for (const f of [file({ slots: { primary: 'gone' } }), file({ program: 'gone' }), file({ admissionYear: 1900 }), file({}, { program: 'gone' }), file({}, { slots: { primary: 'gone' } })]) expect(preview(f)).toMatchObject({ ok: false });
  });
  it('내 로드맵만 든 파일은 지금 저장된 내 정보로 본다', () => {
    const only = (r: object) => ({ ...file(), items: { 'hdh-demo-v1': file({}, r).items['hdh-demo-v1'] } });
    const current = { 'hdh-me-v1': JSON.stringify({ student }) };
    expect(preview(only({}), current).ok).toBe(true);
    expect(preview(only({ program: 'gone' }), current).ok).toBe(false);
    // 지금 저장된 내 정보가 이미 망가졌으면 다른 항목 가져오기까지 막지 않는다
    expect(backupFits({ 'hdh-hub-v1': {} }, { student: { ...student, program: 'gone' } }, cur)).toBe(true);
    expect(preview({ ...file(), items: { 'hdh-hub-v1': {} } }, { 'hdh-me-v1': '깨진 글' }).ok).toBe(true);
  });
});

describe('값을 바꾼 상담 공유 링크', () => {
  const kinds = Object.keys(SIGNAL_FIELDS) as (keyof typeof SIGNAL_FIELDS)[];
  const card = (signal: unknown[], days = 7) => [1, 'share900', 1_764_000_000, days * 86_400, 15, [2023, 'deep', '2026-11-26'], ['융합보안학과', [], [], 5], 0, 0, 0, [signal], 0];
  it('신호 값의 종류가 틀리면 받지 않는다', () => {
    for (const kind of kinds) for (const bad of [{ a: 1 }, [{ a: 1 }], undefined]) expect(() => unpack(card([kinds.indexOf(kind), ...SIGNAL_FIELDS[kind].map(() => bad)])), kind).toThrow();
    expect(() => unpack(card([kinds.indexOf('gpa-low'), '3', '2']))).toThrow();
    expect(() => unpack(card([kinds.indexOf('liberal-required'), '글']))).toThrow();
  });
  it('받은 신호는 모두 문장으로 만들 수 있다', () => {
    const data = loadConsultData();
    for (const kind of kinds) for (const v of [1e308, -1, '', '__proto__', null, true, ['글'], []]) {
      let snap;
      try {
        snap = unpack(card([kinds.indexOf(kind), ...SIGNAL_FIELDS[kind].map(() => v)]));
      } catch {
        continue;
      }
      expect(typeof signalText(cur, snap.signals[0])).toBe('string');
      expect(() => buildCardViewModel(cur, data, snap)).not.toThrow();
    }
  });
  it('날짜로 쓸 수 없는 만료는 받지 않는다', () => {
    expect(() => unpack(card([kinds.indexOf('liberal-areas'), 1, 3], 1e300))).toThrow();
    expect(unpack(card([kinds.indexOf('liberal-areas'), 1, 3])).signals).toEqual([{ kind: 'liberal-areas', done: 1, min: 3 }]);
  });
});
