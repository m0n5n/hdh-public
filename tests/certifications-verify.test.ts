// 자격증 확인(AF-3): 출처·확인일, 일정 날짜 순서, 충돌(같은 회차 두 번, 이름 겹침), 검정 중단 자격 빼기, 카드 값.
// 앞부분은 저장소 데이터 전체를 검사하고, 뒷부분은 아래 작은 가상 데이터(FIXTURE)로 손으로 정한 기대값을 쓴다.
import { describe, expect, it } from 'vitest';
import certificationsJson from '../src/data/certifications/certifications.json';
import { certificationsForUnits, loadCertCatalog, parseCertCatalog, type ExamSession } from '../src/lib/certifications';
import { buildCertificationsViewModel } from '../src/features/extracurricular/viewModel';
import { cur, kim } from './fixtures';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const real = loadCertCatalog();
const raw = certificationsJson as unknown as { groups: { id: string; sessions: ExamSession[] }[]; certifications: { id: string; sessions?: ExamSession[] }[] };

describe('저장소의 자격증 데이터: 출처와 확인일', () => {
  it('모든 자격증에 출처(_source)와 확인일(checkedAt)이 있고, 확인 필요면 무엇을 확인할지(_unverified)가 있다', () => {
    for (const c of real.certifications) {
      expect(c._source, c.id).toMatch(/^https?:\/\//);
      expect(c.checkedAt, c.id).toMatch(DATE);
      if (c.status === 'needs-check') expect(c._unverified, c.id).toBeTruthy();
      if (c.discontinued) expect(c.discontinued._source, c.id).toMatch(/^https?:\/\//);
    }
  });

  it('모든 회차는 접수 시작 ≤ 접수 마감 ≤ 시험일이고 회차마다 출처가 있다', () => {
    const all = [...raw.groups.flatMap((g) => g.sessions.map((s) => [g.id, s] as const)), ...raw.certifications.flatMap((c) => (c.sessions ?? []).map((s) => [c.id, s] as const))];
    expect(all.length).toBeGreaterThan(0);
    for (const [id, s] of all) {
      expect(s.applyFrom <= s.applyTo, `${id} ${s.round}`).toBe(true);
      expect(s.applyTo <= s.examDate, `${id} ${s.round}`).toBe(true);
      expect(s._source, `${id} ${s.round}`).toMatch(/^https?:\/\//);
    }
  });
});

describe('저장소의 자격증 데이터: 충돌', () => {
  it('한 자격증(일정 묶음 포함) 안에서 같은 연도·회차가 두 번 나오지 않는다', () => {
    for (const [id, list] of real.sessions) {
      const keys = list.map((s) => `${s.year}|${s.round}`);
      expect(new Set(keys).size, id).toBe(keys.length);
    }
  });

  it('다른 이름(aliases)이 다른 자격증의 이름·다른 이름과 겹치지 않는다', () => {
    const owner = new Map<string, string>();
    for (const c of real.certifications) {
      for (const name of [c.name, ...c.aliases]) {
        expect(owner.get(name) ?? c.id, name).toBe(c.id);
        owner.set(name, c.id);
      }
    }
  });

  it('이름이 바뀐 반도체커스텀레이아웃산업기사는 학교 표기(반도체설계산업기사)를 다른 이름으로 가진다', () => {
    expect(real.byId.get('semiconductor-design-industrial')?.aliases).toEqual(['반도체설계산업기사']);
  });
});

const SRC = 'https://example.com/source';
const FIXTURE = {
  checkedAt: '2026-11-26',
  scheduleCheckedAt: '2026-11-26',
  groups: [] as { id: string; name: string; _source: string; sessions: ExamSession[] }[],
  certifications: [
    {
      id: 'kept',
      name: '가관리사',
      kind: 'private',
      issuer: '가협회',
      applyUrl: SRC,
      sessions: [{ year: 2026, round: '1회', applyFrom: '2026-03-02', applyTo: '2026-03-06', examDate: '2026-03-29', _source: SRC }],
      _source: SRC,
      checkedAt: '2026-12-04',
      aliases: ['옛가관리사'],
    },
    { id: 'stopped', name: '나기능사', kind: 'national-technical', issuer: '나공단', applyUrl: SRC, _source: SRC },
    { id: 'partly', name: '다운용사', kind: 'private', issuer: '다협회', applyUrl: SRC, _source: SRC, _unverified: '2027 일정 공고 전', status: 'verified' },
  ],
  units: [{ name: '경제금융투자트랙', college: '사회과학', kind: 'track', unit: 'track-econ-fin', listed: ['가관리사', '나기능사', '다운용사'], certifications: ['kept', 'stopped', 'partly'], _source: SRC }],
};
const broken = (patch: (f: typeof FIXTURE) => void) => {
  const f = structuredClone(FIXTURE);
  patch(f);
  return () => parseCertCatalog(f, cur);
};

describe('검정 중단 자격은 추천하지 않는다', () => {
  it('discontinued가 있으면 학생 조합에 고르지 않는다', () => {
    const ids = (f: unknown) => certificationsForUnits(parseCertCatalog(f, cur), ['track-econ-fin']).map((x) => x.certification.id);
    expect(ids(FIXTURE)).toEqual(['kept', 'stopped', 'partly']);
    const f = structuredClone(FIXTURE);
    Object.assign(f.certifications[1], { discontinued: { _source: SRC, checkedAt: '2026-12-04' } });
    expect(ids(f)).toEqual(['kept', 'partly']);
  });

  it('검정 중단에는 출처와 확인일이 있어야 한다', () => {
    expect(broken((f) => Object.assign(f.certifications[1], { discontinued: { checkedAt: '2026-12-04' } }))).toThrow();
  });
});

describe('충돌 검사(형식 오류로 멈춘다)', () => {
  it('같은 회차가 날짜만 다르게 두 번 있으면 멈춘다', () => {
    expect(
      broken((f) => f.certifications[0].sessions!.push({ year: 2026, round: '1회', applyFrom: '2026-04-01', applyTo: '2026-04-03', examDate: '2026-04-20', _source: SRC })),
    ).toThrow('"1회" 회차가 두 번');
  });

  it('일정 묶음 안에서 같은 회차가 두 번 있으면 멈춘다', () => {
    const s = { year: 2026, round: '1회', applyFrom: '2026-03-02', applyTo: '2026-03-06', examDate: '2026-03-29', _source: SRC };
    expect(broken((f) => f.groups.push({ id: 'g', name: '묶음', _source: SRC, sessions: [s, { ...s, examDate: '2026-03-30' }] }))).toThrow('회차가 두 번');
  });

  it('다른 이름이 다른 자격증 이름과 겹치면 멈춘다', () => {
    expect(broken((f) => (f.certifications[0].aliases = ['나기능사']))).toThrow('"나기능사"');
  });
});

describe('자격증 카드 값: 기준일, 공식 링크, 확인 필요 표시', () => {
  const vm = buildCertificationsViewModel(kim, '2026-11-26', parseCertCatalog(FIXTURE, cur));
  it('자격증마다 원문과 맞춰 본 날(없으면 데이터 전체 일정 기준일)과 공식 안내 링크', () => {
    expect(vm.items.map((i) => [i.id, i.checkedAt, i.source])).toEqual([
      ['kept', '2026.12.04 시행기관 원문 기준', { url: SRC, label: '공식 안내' }],
      ['stopped', '2026.11.26 시행기관 원문 기준', { url: SRC, label: '공식 안내' }],
      ['partly', '2026.11.26 시행기관 원문 기준', { url: SRC, label: '공식 안내' }],
    ]);
  });

  it('확인하지 못한 내용이 남은 자격에만 "확인 필요", 다른 이름은 "옛 이름"으로', () => {
    expect(vm.items.map((i) => [i.id, i.needsCheck, i.aliases])).toEqual([
      ['kept', null, '옛 이름 옛가관리사'],
      ['stopped', null, null],
      ['partly', '확인 필요', null],
    ]);
  });
});

describe('자격증 데이터 만들기: 확인일과 다른 이름 옮기기', () => {
  it('자격마다 checkedAt이 없으면 meta.json의 checkedAt, aliases·discontinued는 그대로', async () => {
    const { build } = await import('../scripts/certifications-build.mjs');
    const pages = { checkedAt: '2026-11-26', units: [{ name: '경제금융투자트랙', college: '사회과학', kind: 'track' as const, url: SRC, listed: ['가', '나'], careers: [] }] };
    const meta = {
      checkedAt: '2026-11-26',
      groups: [],
      certifications: [
        { id: 'a', status: 'active' as const, name: '가', kind: 'private', issuer: '가협회', applyUrl: SRC, _source: SRC, aliases: ['옛가'], checkedAt: '2026-12-04' },
        { id: 'b', status: 'active' as const, name: '나', kind: 'private', issuer: '나협회', applyUrl: SRC, _source: SRC, discontinued: { _source: SRC, checkedAt: '2026-12-04' } },
      ],
    };
    const { data } = build(pages, { 가: ['a'], 나: ['b'] }, meta);
    const certs = (data as { certifications: Record<string, unknown>[] }).certifications;
    expect(certs.map((c) => [c.id, c.checkedAt, c.aliases ?? null, c.discontinued ?? null])).toEqual([
      ['a', '2026-12-04', ['옛가'], null],
      ['b', '2026-11-26', null, { _source: SRC, checkedAt: '2026-12-04' }],
    ]);
  });
});
