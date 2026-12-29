// 내 데이터 내보내기·가져오기(M-6): 형식 버전별 변환, 검증, 합치기/덮어쓰기, 미리보기, 코드 안 저장 키 목록과 맞는지
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BACKUP_SCHEMA, ONCE_PREFIX, STORE_KEYS, backupFileName, buildBackup, keysToClear, kindOf, parseBackup, planImport, summarize, toStorage } from '../src/lib/backup';

const raw = {
  'hdh-me-v1': JSON.stringify({ student: { admissionYear: 2021 }, enrolled: [], readCourses: 3 }),
  'hdh-demo-v1': JSON.stringify({ roadmaps: { kim: [{ id: 'a' }], song: [{ id: 'b' }, { id: 'c' }] }, events: [] }),
  'hdh-motion': 'reduce',
  'hdh-once:first-roadmap': '1',
  'hdh-search-recent-v1': JSON.stringify(['비교과', '졸업']),
  'other-app': 'keep me out',
};

describe('내보내기', () => {
  it('HDH 항목만 담고 JSON 값은 풀어 둔다', () => {
    const b = buildBackup(raw, '2026-11-27T09:00:00.000Z');
    expect(b.app).toBe('hdh');
    expect(b.schema).toBe(BACKUP_SCHEMA);
    expect(Object.keys(b.items)).toEqual(['hdh-demo-v1', 'hdh-me-v1', 'hdh-motion', 'hdh-once:first-roadmap', 'hdh-search-recent-v1']);
    expect(b.items['hdh-motion']).toBe('reduce');
    expect((b.items['hdh-me-v1'] as { readCourses: number }).readCourses).toBe(3);
  });
  it('내보낸 것을 다시 저장 문자열로 바꾸면 처음과 같다', () => {
    const b = buildBackup(raw, 'x');
    const back = toStorage(b.items);
    for (const k of Object.keys(back)) expect(back[k]).toBe(raw[k as keyof typeof raw]);
  });
  it('파일 이름', () => expect(backupFileName('2026-11-27')).toBe('hdh-my-data-2026-11-27.json'));
});

describe('가져오기 검증과 형식 변환', () => {
  it('지금 형식(2)은 그대로 읽는다', () => {
    const r = parseBackup(JSON.stringify(buildBackup(raw, 't')));
    expect(r.ok && r.from).toBe(2);
    expect(r.ok && Object.keys(r.backup.items).length).toBe(5);
  });
  it('내보낸 피드백 목록은 두 백업 형식 모두에서 복원한다', () => {
    const storage = {
      'hdh-feedback-v1': JSON.stringify([{ screen: 'home', result: 'up', reasons: [], day: '2026-11-30', studentId: 'demo' }]),
    };
    for (const input of [buildBackup(storage, 't'), { hdh: 1, data: storage }]) {
      const parsed = parseBackup(JSON.stringify(input));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(parsed.ignored).toEqual([]);
      expect(toStorage(parsed.backup.items)).toEqual(storage);
    }
  });
  it('옛 형식(1, 문자열 그대로)을 지금 형식으로 옮긴다', () => {
    const v1 = { hdh: 1, savedAt: '2026-11-01T00:00:00.000Z', data: { 'hdh-motion': 'reduce', 'hdh-demo-v1': raw['hdh-demo-v1'] } };
    const r = parseBackup(v1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.from).toBe(1);
    expect(r.backup.schema).toBe(2);
    expect(r.backup.exportedAt).toBe('2026-11-01T00:00:00.000Z');
    expect(r.backup.items['hdh-motion']).toBe('reduce');
    expect((r.backup.items['hdh-demo-v1'] as { roadmaps: object }).roadmaps).toBeTypeOf('object');
  });
  it('JSON이 아니면 not-json, HDH 파일이 아니면 not-hdh', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, error: 'not-json' });
    expect(parseBackup({ foo: 1 })).toEqual({ ok: false, error: 'not-hdh' });
    expect(parseBackup([1, 2])).toEqual({ ok: false, error: 'not-hdh' });
  });
  it('더 새 형식은 읽지 않는다(앱을 새로 고쳐야 한다)', () => {
    expect(parseBackup({ app: 'hdh', schema: BACKUP_SCHEMA + 1, items: {} })).toEqual({ ok: false, error: 'newer-schema' });
  });
  it('모르는 키와 모양이 틀린 값은 버리고 알려 준다', () => {
    const r = parseBackup({ app: 'hdh', schema: 2, exportedAt: '', items: { 'hdh-motion': 'reduce', 'evil-key': 1, 'hdh-me-v1': { nope: true }, 'hdh-search-recent-v1': 'not-array' } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.backup.items)).toEqual(['hdh-motion']);
    expect(r.ignored).toEqual(['evil-key', 'hdh-me-v1', 'hdh-search-recent-v1']);
  });
  it('쓸 수 있는 항목이 없으면 empty', () => {
    expect(parseBackup({ app: 'hdh', schema: 2, items: { x: 1 } })).toEqual({ ok: false, error: 'empty' });
    expect(parseBackup({ app: 'hdh', schema: 2, items: [] })).toEqual({ ok: false, error: 'bad-shape' });
  });
});

describe('합치기 / 덮어쓰기', () => {
  const current = { 'hdh-motion': 'reduce', 'hdh-haptics': 'off', 'hdh-tour-v1': '{"done":true}', 'other-app': 'x' };
  const backup = { app: 'hdh' as const, schema: 2 as const, exportedAt: '', items: { 'hdh-motion': 'reduce', 'hdh-haptics': 'on', 'hdh-search-recent-v1': ['a'] } };
  it('합치기: 파일에 있는 항목만 바꾸고 나머지는 남긴다', () => {
    const p = planImport(current, backup, 'merge');
    expect(p.added).toEqual(['hdh-search-recent-v1']);
    expect(p.changed).toEqual(['hdh-haptics']);
    expect(p.removed).toEqual([]);
    expect(p.kept).toEqual(['hdh-tour-v1']);
    expect(p.next).toEqual({ 'hdh-motion': 'reduce', 'hdh-haptics': 'on', 'hdh-tour-v1': '{"done":true}', 'hdh-search-recent-v1': '["a"]' });
  });
  it('덮어쓰기: HDH 항목을 지우고 파일 내용만 둔다. 다른 앱 키는 건드리지 않는다', () => {
    const p = planImport(current, backup, 'replace');
    expect(p.removed).toEqual(['hdh-tour-v1']);
    expect(p.next).toEqual({ 'hdh-motion': 'reduce', 'hdh-haptics': 'on', 'hdh-search-recent-v1': '["a"]' });
    expect('other-app' in p.next).toBe(false);
  });
});

describe('미리보기와 지우기', () => {
  it('종류별로 묶어 센다(로드맵은 학생별 로드맵 수의 합)', () => {
    const rows = summarize(buildBackup(raw, '').items);
    expect(rows.map((r) => [r.kind, r.count])).toEqual([
      ['me', 1],
      ['demo', 3],
      ['search', 2],
      ['prefs', 1],
      ['once', 1],
    ]);
  });
  it('지우기는 HDH 항목만', () => {
    expect(keysToClear(Object.keys(raw))).toEqual(['hdh-demo-v1', 'hdh-me-v1', 'hdh-motion', 'hdh-once:first-roadmap', 'hdh-search-recent-v1']);
  });
  it('Object에서 상속된 이름은 HDH 저장 키에 포함하지 않는다', () => {
    const storage = { 'hdh-motion': 'reduce', ...Object.fromEntries([['constructor', '{}'], ['__proto__', '{}']]) };
    expect(buildBackup(storage, '').items).toEqual({ 'hdh-motion': 'reduce' });
    expect(keysToClear(Object.keys(storage))).toEqual(['hdh-motion']);
    expect(parseBackup({ hdh: 1, data: storage })).toMatchObject({
      ok: true,
      ignored: ['__proto__', 'constructor'],
      backup: { items: { 'hdh-motion': 'reduce' } },
    });
  });
  it('kindOf', () => {
    expect(kindOf(ONCE_PREFIX)).toBeNull();
    expect(kindOf('hdh-compare-v1')).toBe('compare');
  });
});

describe('코드 안 저장 키가 모두 목록에 있다', () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f)) files.push(p);
    }
  };
  walk(join(__dirname, '../src'));
  it('hdh-… 키 상수', () => {
    const found = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      if (!src.includes('store.') && !src.includes('localStorage')) continue;
      for (const m of src.matchAll(/(?:KEY|PREFIX)\s*=\s*'(hdh-[^']+)'/g)) found.add(m[1]);
    }
    expect(found.size).toBeGreaterThan(5);
    for (const k of found) expect(kindOf(k.endsWith(':') ? `${k}x` : k), k).not.toBeNull();
    for (const k of Object.keys(STORE_KEYS)) expect(found.has(k), k).toBe(true);
  });
});
