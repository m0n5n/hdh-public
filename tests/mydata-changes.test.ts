// 내 데이터 화면 값·업데이트 노트(M-6)
import { describe, expect, it } from 'vitest';
import { buildImportPreview, buildMyDataView } from '../src/features/mydata/viewModel';
import { buildChangesView, CHANGES } from '../src/features/changes/viewModel';
import { parseBackup } from '../src/lib/backup';

describe('내 데이터', () => {
  it('저장된 항목을 종류별 이름과 수로', () => {
    const v = buildMyDataView({ 'hdh-demo-v1': JSON.stringify({ roadmaps: { kim: [{}], song: [{}] } }), 'hdh-motion': 'reduce', foo: 'x' });
    expect(v.lead).toBe('이 브라우저에 HDH 항목 2가지가 저장돼 있어요');
    expect(v.rows).toEqual([
      { kind: 'demo', name: '로드맵', desc: '학생별 로드맵과 사용 기록', count: '2개' },
      { kind: 'prefs', name: '화면 설정', desc: '움직임 줄이기·진동·첫 방문', count: '1개' },
    ]);
    expect(buildMyDataView({}).empty).toBe(true);
  });
  it('가져오기 미리보기: 옛 형식 안내, 합치기/덮어쓰기 수', () => {
    const parsed = parseBackup({ hdh: 1, savedAt: '2026-11-01T00:00:00Z', data: { 'hdh-motion': 'reduce', junk: '1' } });
    const current = { 'hdh-haptics': 'off' };
    const merge = buildImportPreview(parsed, current, 'merge');
    expect(merge.ok && merge.header).toBe('2026-11-01에 받은 파일 · 옛 형식(1)을 지금 형식으로 옮겼어요');
    expect(merge.ok && merge.ignored).toBe('모르는 항목 1개는 빼고 가져와요');
    expect(merge.ok && merge.plan).toBe('새로 1 · 바뀜 0 · 지움 0');
    const replace = buildImportPreview(parsed, current, 'replace');
    expect(replace.ok && replace.plan).toBe('새로 1 · 바뀜 0 · 지움 1');
    expect(replace.ok && replace.next).toEqual({ 'hdh-motion': 'reduce' });
  });
  it('읽지 못한 파일은 이유 한 문장', () => {
    expect(buildImportPreview(parseBackup('nope'), {}, 'merge')).toEqual({ ok: false, error: 'HDH JSON 파일이 아니에요' });
  });
});

describe('업데이트 노트', () => {
  it('날짜별로 묶고 새것이 위', () => {
    const v = buildChangesView();
    const dates = v.days.map((d) => d.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(v.days.reduce((n, d) => n + d.items.length, 0)).toBe(CHANGES.length);
    expect(v.days[0].label).toMatch(/^\d{4}년 \d+월 \d+일$/);
  });
  it('요구한 큰 변화가 모두 들어 있다', () => {
    const text = CHANGES.map((c) => `${c.title} ${c.body} ${c.ref}`).join('\n');
    for (const w of ['교양', '시간표', '상담 연결', '졸업 내비', '학점 출처', '대학원', 'D-011', 'D-012', 'D-013', 'D-014', 'M-0', 'M-1', 'M-2', 'M-3', 'M-4', 'M-5']) expect(text, w).toContain(w);
  });
  it('항목마다 날짜·종류·제목·본문이 있다', () => {
    for (const c of CHANGES) {
      expect(c.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(['feature', 'data', 'design', 'fix']).toContain(c.kind);
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.body.length).toBeGreaterThan(0);
    }
  });
  it('같은 날 안에서는 파일 순서 그대로', () => {
    const v = buildChangesView([
      { date: '2026-01-01', kind: 'fix', title: 'a', body: 'a', ref: '' },
      { date: '2026-01-02', kind: 'fix', title: 'b', body: 'b', ref: '' },
      { date: '2026-01-02', kind: 'data', title: 'c', body: 'c', ref: '' },
    ]);
    expect(v.days.map((d) => d.items.map((i) => i.title))).toEqual([['b', 'c'], ['a']]);
  });
});
