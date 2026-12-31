// 로그인 전 첫 화면과 소개의 숫자(빌드 때 센 값), 기능 한눈에(이럴 때 써요), 사용법 세 단계.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko } from '../src/content/ko';
import sources from '../src/data/sources/sources.json';
import { HOW_TO_STEPS } from '../src/features/howto/steps';
import { HUB_GROUPS, SCREEN_GROUP, groupFeatures } from '../src/features/hub/groups';
import { siteMenu } from '../src/features/hub/siteMenu';
import { featureUses, filterUses, usesFeatureCount } from '../src/features/hub/uses';
import { landingStatsOf, passedTests, sourceNumbers } from '../src/features/landing/stats';
import { TEST_COUNT_FILE, landingStats, readPassedTests } from '../src/features/landing/stats.server';
import { featureCount } from '../src/features/landing/features';
import { DEMO_STUDENT_IDS, demoStudents } from '../src/lib/school';
import { cur } from './fixtures';

describe('기능 수 · 신뢰 숫자', () => {
  it('전체 기능 수 = 묶음 첫 화면 목록의 기능 이름 수(같은 기능은 한 번). 화면을 합쳐도(V-2) 줄지 않고, 내린 기능(AN-4)만 빠진다', () => {
    const keys = new Set(Object.values(groupFeatures(false)).flatMap((list) => list.filter((f) => f.screen).map((f) => f.key)));
    expect(featureCount()).toBe(keys.size);
    // AN-4: 여덟 기능을 내려 39 → 31개(내린 것은 docs/feature-audit.md "AN-4")
    expect(featureCount()).toBe(31);
  });

  it('학교 공개 자료 = 자료 신뢰 목록에서 학교 출처 주소가 있는 자료, 규칙 = 규칙 판 + 교육과정 단위', () => {
    const n = sourceNumbers(sources.datasets);
    expect(n.sources).toBe(sources.datasets.filter((d) => d.links.length > 0).length);
    const count = (id: string) => sources.datasets.find((d) => d.id === id)!.count;
    expect(n.rules).toBe(count('rules') + count('units'));
    // HDH 추천만 있는 자료(직무 대응표·공개 로드맵 예시)는 세지 않는다
    expect(sourceNumbers([{ id: 'career', count: 7, links: [] }]).sources).toBe(0);
  });

  // AA: 첫 화면 숫자는 docs/measure/numbers.md의 정의대로 센 값이다
  it('자동 테스트 수 = 빌드 때 실제로 돌려 통과한 수(.test-count.json). 파일이 없거나 실패가 있으면 지어내지 않고 null', () => {
    expect(passedTests({ passed: 1950, failed: 0, files: 90 })).toBe(1950);
    expect(passedTests({ passed: 1949, failed: 1, files: 90 })).toBeNull();
    expect(passedTests({ passed: 0, failed: 0, files: 0 })).toBeNull();
    expect(passedTests({ passed: '1950', failed: 0 })).toBeNull();
    expect(passedTests(null)).toBeNull();
    const root = mkdtempSync(join(tmpdir(), 'hdh-landing-stats-'));
    try {
      // 결과 파일이 없으면 테스트 칸은 null(첫 화면이 숨긴다), 나머지 숫자는 그대로
      expect(readPassedTests(root)).toBeNull();
      expect(landingStats(root)).toEqual({ ...landingStatsOf(null), tests: null });
      writeFileSync(join(root, TEST_COUNT_FILE), JSON.stringify({ passed: 1234, failed: 0, files: 80 }));
      expect(readPassedTests(root)).toBe(1234);
      expect(landingStats(root).tests).toBe(1234);
      writeFileSync(join(root, TEST_COUNT_FILE), '깨진 파일');
      expect(readPassedTests(root)).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('첫 화면 숫자 = 정의대로 센 값: 학교 공개 자료·교육과정 규칙·체험 학생·기능 수', () => {
    const stats = landingStatsOf(1234);
    expect(stats).toEqual({ ...sourceNumbers(sources.datasets), tests: 1234, students: DEMO_STUDENT_IDS.length, features: featureCount() });
    // 체험 학생 수 = 체험 학생 목록(학생 고르기 화면에 나오는 사람 수)
    expect(stats.students).toBe(Object.keys(demoStudents()).length);
    expect(stats.students).toBe(8);
  });

  it('자주 묻는 것의 트랙·학과 수는 규칙 데이터의 트랙 + 학과 단위 수와 같다(AL-1: 57로 남아 있던 것)', () => {
    const n = [...cur.units.values()].filter((u) => u.kind === 'track' || u.kind === 'department').length;
    expect(ko.landing.faq.at(-1)!.a).toBe(`트랙·학과 ${n}개 단위가 들어 있어요.`);
  });

  it('같은 숫자를 적은 문서(README·발표 요약·숫자 정의)는 첫 화면과 같은 값', () => {
    const stats = landingStatsOf(null);
    const readme = readFileSync('README.md', 'utf8');
    const pitch = readFileSync('docs/pitch.md', 'utf8');
    expect(readme).toContain(`기능은 모두 ${stats.features}개다`);
    expect(pitch).toContain(`| 메뉴의 기능 | ${stats.features}개 |`);
    expect(pitch).toContain(`| 학교 공개 자료 | ${stats.sources}종 |`);
    expect(pitch).toContain(`| 교육과정 규칙 | ${stats.rules}개 |`);
    expect(pitch).toMatch(new RegExp(`\\| 체험 학생 \\| ${stats.students}명`));
    // 테스트 수는 PR마다 바뀌어 문서에 정확한 값을 적지 않는다: 옛 값(선언 수 1,418·실행 수 1,781·1,793)이 남아 있지 않다
    for (const doc of [readme, pitch]) expect(doc).not.toMatch(/1,418개|1,781개|1,793개/);
  });
});

describe('도움 › 기능 한눈에(이럴 때 써요)', () => {
  it('모든 기능(메뉴·탭·내린 기능)에 "이럴 때 써요" 문장이 하나 이상 있고, 기능 한눈에는 도움 묶음(/help/features)', () => {
    const groups = featureUses(false);
    const keys = new Set<string>(Object.values(groupFeatures(false)).flatMap((list) => list.filter((f) => f.screen).map((f) => f.key)));
    expect(new Set(groups.flatMap((g) => g.rows.map((r) => r.key)))).toEqual(keys);
    for (const g of siteMenu(false)) for (const i of g.items) expect(keys.has(i.key), i.key).toBe(true);
    expect(usesFeatureCount(groups)).toBe(featureCount());
    expect(SCREEN_GROUP['help-features']).toBe('help');
    expect(groupFeatures(false).help[0]).toMatchObject({ key: 'features', screen: 'help-features' });
    expect(HUB_GROUPS).toEqual(groups.map((g) => g.id));
  });

  it('"휴학하면 졸업이 얼마나 밀릴까?" → 휴학 타임머신(문장 그대로·한 낱말·띄어쓰기 없이)', () => {
    const groups = featureUses(false);
    for (const q of ['휴학하면 졸업이 얼마나 밀릴까?', '휴학', '휴학하면졸업이']) {
      const hit = filterUses(groups, q).flatMap((g) => g.rows);
      expect(hit[0], q).toMatchObject({ key: 'timemachine', screen: 'timemachine', name: '휴학 타임머신' });
    }
    // AN-4: 해외 프로그램 화면은 내렸다. 상담의 공식 링크가 대신한다
    expect(filterUses(groups, '교환학생').flatMap((g) => g.rows).map((r) => r.key)).not.toContain('overseas');
    expect(filterUses(groups, '자격증').flatMap((g) => g.rows).map((r) => r.key)).toContain('activities');
    expect(filterUses(groups, '없는말없는말')).toEqual([]);
    expect(filterUses(groups, '  ')).toEqual(groups);
  });
});

describe('처음이에요 안내(AK-1: 홈 위 한 장 = 사용법의 앞 세 단계)', () => {
  it('화면 위 단계 줄과 같은 순서: 내 정보 → 목표 → 로드맵 → 이번 학기(D-082)', () => {
    expect(HOW_TO_STEPS.map((s) => ko.howTo.steps[s.id].title)).toEqual(['내 정보 넣기', '목표 고르기', '로드맵 맞추기', '이번 학기 할 일']);
    expect(HOW_TO_STEPS.map((s) => s.to)).toEqual(['input', 'explore', 'roadmap', 'home']);
  });
});

describe('첫 화면 제목', () => {
  it('두 톤 제목을 이어 읽으면 약속 한 문장 그대로', () => {
    expect(`${ko.landing.promiseTone.soft} ${ko.landing.promiseTone.strong}`).toBe(ko.landing.promise);
  });
});

describe('저사양 판정(AA: 학기 복도·움직이는 바탕을 가볍게 바꾸는 기준)', () => {
  it('코어 4개 이하 또는 기기 메모리 4GB 이하면 저사양. 값을 모르면 저사양이 아니다', async () => {
    const { lowEndOf } = await import('../src/components/motion');
    expect(lowEndOf(4, 8)).toBe(true);
    expect(lowEndOf(8, 4)).toBe(true);
    expect(lowEndOf(8, 8)).toBe(false);
    expect(lowEndOf(8, undefined)).toBe(false);
    expect(lowEndOf(undefined, undefined)).toBe(false);
    expect(lowEndOf(0, 0)).toBe(false);
  });
});
