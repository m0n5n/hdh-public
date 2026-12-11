// 새 버전 자동 반영(T-4, src/features/app/update.ts): 언제 새 화면으로 바꾸나.
import { describe, expect, it } from 'vitest';
import { navigateAction, newerVersion, parseVersion, shouldCheck, versionOf, waitingAction, type UpdateFacts } from '../src/features/app/update';

const facts = (p: Partial<UpdateFacts> = {}): UpdateFacts => ({ build: 'b1', waiting: null, server: null, tried: null, ...p });

describe('버전 읽기', () => {
  it('워커 주소의 ?v=', () => {
    expect(versionOf('https://hdh.example/sw.js?v=abc123')).toBe('abc123');
    expect(versionOf('/sw.js')).toBeNull();
    expect(versionOf(null)).toBeNull();
  });
  it('/version 응답', () => {
    expect(parseVersion({ build: 'b2' })).toBe('b2');
    expect(parseVersion({ build: '' })).toBeNull();
    expect(parseVersion({ build: 3 })).toBeNull();
    expect(parseVersion(null)).toBeNull();
    expect(parseVersion({ build: 'x'.repeat(65) })).toBeNull();
  });
});

describe('새 버전이 있나', () => {
  it('서버 값이 다르면 새 버전, 같으면 없음(기다리는 워커가 달라도 서버를 믿는다)', () => {
    expect(newerVersion(facts({ server: 'b2' }))).toBe('b2');
    expect(newerVersion(facts({ server: 'b1', waiting: 'b0' }))).toBeNull();
  });
  it('서버 값을 모르면(오프라인) 기다리는 워커 값', () => {
    expect(newerVersion(facts({ waiting: 'b2' }))).toBe('b2');
    expect(newerVersion(facts({ waiting: 'b1' }))).toBeNull();
    expect(newerVersion(facts())).toBeNull();
  });
  it('개발 모드(dev)에서는 아무것도 하지 않는다', () => {
    expect(newerVersion(facts({ build: 'dev', server: 'b2' }))).toBeNull();
    expect(waitingAction('dev', 'b2')).toBe('none');
  });
});

describe('기다리는 워커', () => {
  it('이 화면과 같은 버전이면 바로 켜고(다시 열 필요 없음), 다르면 다음 이동 때', () => {
    expect(waitingAction('b2', 'b2')).toBe('activate');
    expect(waitingAction('b1', 'b2')).toBe('later');
    expect(waitingAction('b1', null)).toBe('none');
  });
});

describe('화면을 옮긴 직후', () => {
  it('새 버전이 있으면 "새 버전이 있어요"를 누르지 않아도 새로 연다', () => {
    expect(navigateAction(facts({ server: 'b2' }), false)).toEqual({ kind: 'reload', version: 'b2' });
  });
  it('입력 중이면(글자 칸에 커서) 그대로 둔다', () => {
    expect(navigateAction(facts({ server: 'b2' }), true)).toEqual({ kind: 'stay' });
  });
  it('새 버전이 없으면 그대로', () => {
    expect(navigateAction(facts({ server: 'b1' }), false)).toEqual({ kind: 'stay' });
  });
  it('같은 버전으로 이미 한 번 새로 열었으면 다시 열지 않는다(무한 새로 고침 막기)', () => {
    expect(navigateAction(facts({ server: 'b2', tried: 'b2' }), false)).toEqual({ kind: 'stay' });
    // 그다음 또 새 버전이 나오면 다시 연다
    expect(navigateAction(facts({ server: 'b3', tried: 'b2' }), false)).toEqual({ kind: 'reload', version: 'b3' });
  });
});

describe('서버에 묻는 때', () => {
  it('처음이면 묻고, 1분 안에는 다시 묻지 않는다', () => {
    expect(shouldCheck(null, 1000)).toBe(true);
    expect(shouldCheck(1000, 30_000)).toBe(false);
    expect(shouldCheck(1000, 61_000)).toBe(true);
  });
});
