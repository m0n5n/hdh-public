// docs/requirements-map.md에 적은 시험 파일이 실제로 있는지, 체험까지만 되는 것을 숨기지 않았는지.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const doc = readFileSync('docs/requirements-map.md', 'utf8');

describe('센터 요구 표', () => {
  it('적은 파일은 모두 있다', () => {
    const files = [...doc.matchAll(/`((?:tests|e2e|docs|src)\/[\w./-]+)`/g)].map((m) => m[1]);
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(existsSync(f), f).toBe(true);
  });
  it('통합 로그인 · 학교 데이터 · 동문 로드맵 · 운영 통계는 아직이라고 적는다', () => {
    const line = (word: string) => doc.split('\n').find((l) => l.startsWith('|') && l.includes(word)) ?? '';
    for (const word of ['통합 로그인', '자동 불러오기', '선배 로드맵', '사용 빈도']) expect(line(word), word).toMatch(/체험까지만|안 되는 것/);
  });
  it('README 맨 위에서 이어진다', () => {
    expect(readFileSync('README.md', 'utf8').split('\n').slice(0, 14).join('\n')).toContain('docs/requirements-map.md');
  });
});
