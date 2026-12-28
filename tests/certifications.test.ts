// 트랙 관련 자격증: 데이터 검사, 학생 조합에 맞는 자격증, 기준 날짜로 다음 접수 찾기.
// 앞부분 기대값은 아래 작은 가상 데이터(FIXTURE)로 손으로 계산했다. 날짜는 실제 시험 일정이 아니다.
import { describe, expect, it } from 'vitest';
import certificationsJson from '../src/data/certifications/certifications.json';
import { certificationsForUnits, loadCertCatalog, nextExam, parseCertCatalog } from '../src/lib/certifications';
import { buildCertificationsViewModel } from '../src/features/extracurricular/viewModel';
import { cur, han, kim, park } from './fixtures';

const SRC = 'https://example.com/source';
const FIXTURE = {
  checkedAt: '2026-11-26',
  scheduleCheckedAt: '2026-11-26',
  groups: [
    {
      id: 'engineer',
      name: '정기 기사',
      _source: SRC,
      sessions: [
        { year: 2026, round: '1회 필기', applyFrom: '2026-01-13', applyTo: '2026-01-16', examDate: '2026-02-07', _source: SRC },
        { year: 2026, round: '3회 필기', applyFrom: '2026-07-21', applyTo: '2026-07-24', examDate: '2026-08-09', _source: SRC },
        { year: 2026, round: '2회 필기', applyFrom: '2026-04-14', applyTo: '2026-04-17', examDate: '2026-05-10', _source: SRC },
      ],
    },
  ],
  certifications: [
    { id: 'engineer-a', name: '가기사', kind: 'national-technical', issuer: '가공단', applyUrl: SRC, scheduleGroup: 'engineer', _source: SRC },
    {
      id: 'invest',
      name: '나운용사',
      kind: 'national-accredited',
      issuer: '나협회',
      applyUrl: SRC,
      sessions: [{ year: 2026, round: '30회', applyFrom: '2026-03-02', applyTo: '2026-03-06', examDate: '2026-03-29', _source: SRC }],
      _source: SRC,
    },
    { id: 'no-schedule', name: '다관리사', kind: 'private', issuer: '다협회', applyUrl: SRC, _source: SRC },
    // 1회와 3회에만 시험이 있는 종목
    { id: 'engineer-b', name: '라기사', kind: 'national-technical', issuer: '가공단', applyUrl: SRC, scheduleGroup: 'engineer', scheduleRounds: ['1회 필기', '3회 필기'], _source: SRC },
    { id: 'by-course', name: '마사서', kind: 'national-professional', issuer: '마기관', applyUrl: SRC, route: 'coursework', _source: SRC },
  ],
  units: [
    { name: '경제금융투자트랙', college: '사회과학', kind: 'track', unit: 'track-econ-fin', listed: ['나운용사'], certifications: ['invest'], _source: SRC },
    { name: '빅데이터트랙', college: 'IT', kind: 'track', unit: 'track-bigdata', listed: ['가기사', '나운용사', '다관리사'], certifications: ['engineer-a', 'invest', 'no-schedule'], _source: SRC },
    { name: '저장소에 없는 트랙', college: 'IT', kind: 'track', listed: ['가기사'], certifications: ['engineer-a'], _source: SRC },
  ],
};
const cat = parseCertCatalog(FIXTURE, cur);
const broken = (patch: (f: typeof FIXTURE) => void) => {
  const f = structuredClone(FIXTURE);
  patch(f);
  return () => parseCertCatalog(f, cur);
};

describe('다음 접수 찾기(기준 날짜를 인자로 받는다)', () => {
  it('접수 기간 안이면 접수 중, 마감일 당일도 접수 중', () => {
    expect(nextExam(cat, 'engineer-a', '2026-01-14')).toMatchObject({ kind: 'apply-open', session: { round: '1회 필기' } });
    expect(nextExam(cat, 'engineer-a', '2026-01-16')).toMatchObject({ kind: 'apply-open', session: { round: '1회 필기' } });
  });

  it('마감 다음 날이면 접수 시작일 순으로 가장 가까운 회차(파일 순서와 상관없다)', () => {
    expect(nextExam(cat, 'engineer-a', '2026-01-17')).toMatchObject({ kind: 'upcoming', session: { round: '2회 필기', applyFrom: '2026-04-14' } });
  });

  it('남은 회차가 없으면 공고 전, 데이터의 마지막 연도를 알려 준다', () => {
    expect(nextExam(cat, 'engineer-a', '2026-07-25')).toEqual({ kind: 'not-announced', lastYear: 2026 });
    expect(nextExam(cat, 'no-schedule', '2026-01-01')).toEqual({ kind: 'not-announced', lastYear: null });
  });

  it('자기 회차를 쓰는 자격증', () => {
    expect(nextExam(cat, 'invest', '2026-02-01')).toMatchObject({ kind: 'upcoming', session: { round: '30회' } });
  });

  it('일부 회차에만 시험이 있으면 그 회차만 본다', () => {
    // 1회 마감 다음 날: 묶음으로는 2회가 다음이지만 라기사는 3회
    expect(nextExam(cat, 'engineer-b', '2026-01-17')).toMatchObject({ kind: 'upcoming', session: { round: '3회 필기' } });
  });

  it('과목 이수로 받는 자격은 시험 일정을 찾지 않는다', () => {
    expect(nextExam(cat, 'by-course', '2026-01-01')).toEqual({ kind: 'coursework' });
  });

  it('같은 입력에는 같은 결과', () => {
    expect(nextExam(cat, 'engineer-a', '2026-04-15')).toEqual(nextExam(cat, 'engineer-a', '2026-04-15'));
  });
});

describe('학생 조합에 맞는 자격증', () => {
  it('단위 순서대로, 겹치면 한 번만, 적은 단위를 모두 알려 준다', () => {
    const list = certificationsForUnits(cat, ['track-econ-fin', 'track-bigdata']);
    expect(list.map((x) => [x.certification.id, x.listedBy])).toEqual([
      ['invest', ['경제금융투자트랙', '빅데이터트랙']],
      ['engineer-a', ['빅데이터트랙']],
      ['no-schedule', ['빅데이터트랙']],
    ]);
  });

  it('저장소에 교육과정이 없는 단위는 고르지 않는다', () => {
    expect(certificationsForUnits(cat, ['dept-convergence-security'])).toEqual([]);
  });
});

describe('자격증 데이터 검사', () => {
  it('없는 단위·자격증·일정 묶음을 가리키면 멈춘다', () => {
    expect(broken((f) => (f.units[0].unit = 'track-none'))).toThrow('track-none');
    expect(broken((f) => (f.units[0].certifications = ['none']))).toThrow('"none"');
    expect(broken((f) => (f.certifications[0].scheduleGroup = 'none'))).toThrow('일정 묶음');
    expect(broken((f) => ((f.certifications[3] as { scheduleRounds: string[] }).scheduleRounds = ['9회 필기']))).toThrow('"9회 필기"');
  });

  it('과목 이수로 받는 자격에 시험 일정을 적으면 멈춘다', () => {
    expect(broken((f) => ((f.certifications[4] as { scheduleGroup?: string }).scheduleGroup = 'engineer'))).toThrow('과목 이수');
  });

  it('접수 기간과 시험일 순서가 틀리면 멈춘다', () => {
    expect(broken((f) => (f.groups[0].sessions[0].applyTo = '2026-03-01'))).toThrow('시험일보다 늦다');
    expect(broken((f) => (f.groups[0].sessions[0].applyFrom = '2026-01-20'))).toThrow('마감일보다 늦다');
  });

  it('출처 주소가 없으면 멈춘다', () => {
    expect(broken((f) => delete (f.units[0] as { _source?: string })._source)).toThrow('형식 오류');
  });
});

describe('자격증 데이터 만들기(scripts/certifications-build.mts)', () => {
  const pages = {
    checkedAt: '2026-11-26',
    units: [
      { name: '빅데이터트랙', college: 'IT', kind: 'track' as const, url: 'https://www.hansung.ac.kr/x', listed: ['가기사/산업기사', '포토샵', '옛자격'], careers: [] },
    ],
  };
  const aliases = { '가기사/산업기사': ['a', 'b'], 포토샵: { unmatched: '프로그램 이름' }, 옛자격: ['old'] };
  const ok = (id: string) => ({ id, status: 'active' as const, name: id, kind: 'private', issuer: '기관', applyUrl: SRC, _source: SRC });
  const meta = {
    checkedAt: '2026-11-26',
    groups: [],
    certifications: [
      ok('a'),
      { ...ok('b'), sessions: [{ year: 2026, round: '거꾸로', applyFrom: '2026-02-01', applyTo: '2026-01-01', examDate: '2026-03-01', _source: SRC }] },
      { id: 'old', status: 'abolished' as const, note: '2024년' },
    ],
  };

  it('묶음 표기는 나누고, 자격증이 아닌 표기와 폐지된 자격은 이유와 함께 unmatched로', async () => {
    const { build } = await import('../scripts/certifications-build.mjs');
    const { data, dropped, droppedSessions } = build(pages, aliases, meta);
    const unit = (data as { units: { unit?: string; certifications: string[]; unmatched: unknown[] }[] }).units[0];
    expect(unit.unit).toBe('track-bigdata');
    expect(unit.certifications).toEqual(['a', 'b']);
    expect(unit.unmatched).toEqual([
      { text: '포토샵', reason: '프로그램 이름' },
      { text: '옛자격', reason: '폐지된 자격(2024년)' },
    ]);
    expect(dropped).toEqual([{ id: 'old', reason: '폐지된 자격(2024년)' }]);
    // 접수 기간이 거꾸로인 회차는 빼고 알려 준다
    expect(droppedSessions).toEqual(['자격증 b 거꾸로']);
    expect(() => parseCertCatalog(data, cur)).not.toThrow();
  });

  it('대응표에 없는 표기가 있으면 멈춘다', async () => {
    const { build } = await import('../scripts/certifications-build.mjs');
    expect(() => build({ ...pages, units: [{ ...pages.units[0], listed: ['새 표기'] }] }, aliases, meta)).toThrow('새 표기');
  });
});

describe('자격증 데이터 살피기(scripts/certifications-watch.mts)', () => {
  // 학교 트랙 소개 페이지와 같은 짜임(제목 줄 → 자격 목록 → 쪽 아래)
  const page = (certs: string) =>
    `<html><script>var x = "자격증";</script><div><h4>필수 교과목</h4><p>금융통계학</p><h4>자격증</h4><dl><dt>직무역량 관련 자격</dt><dd>${certs}</dd></dl><!-- <p>숨은 글</p> --></div><footer><a>개인정보처리방침</a><p>주소</p></footer></html>`;

  it('보이는 글에서 자격증 부분만 자른다(스크립트·주석·쪽 아래는 뺀다)', async () => {
    const { certSection, visibleLines } = await import('../scripts/certifications-watch.mjs');
    expect(certSection(visibleLines(page('투자자산운용사, 관세사 등')))).toEqual(['자격증', '직무역량 관련 자격', '투자자산운용사, 관세사 등']);
  });

  it('자격증 부분이 바뀔 때만 지문이 달라진다', async () => {
    const { pageFingerprint } = await import('../scripts/certifications-watch.mjs');
    const a = pageFingerprint(page('투자자산운용사, 관세사 등'));
    expect(pageFingerprint(page('투자자산운용사, 관세사 등').replace('금융통계학', '금융수학')).hash).toBe(a.hash);
    expect(pageFingerprint(page('투자자산운용사, 관세사, 세무사 등')).hash).not.toBe(a.hash);
    expect(a.scope).toBe('section');
  });

  it('없어진 메뉴 안내를 알아본다', async () => {
    const { isMissingPage } = await import('../scripts/certifications-watch.mjs');
    expect(isMissingPage('<strong>메뉴이(가) 존재 하지 않습니다.</strong>')).toBe(true);
  });

  it('기준 날짜 뒤에 접수할 회차가 없는 시험 자격증을 모은다(과목 이수 자격은 뺀다)', async () => {
    const { staleCertifications } = await import('../scripts/certifications-watch.mjs');
    const data = FIXTURE as unknown as Parameters<typeof staleCertifications>[0];
    const ids = (today: string) => staleCertifications({ ...data, certifications: data.certifications.map((c) => ({ ...c, sessions: c.sessions ?? [] })) }, today).map((c) => c.id);
    // 7월 1일: 나운용사는 3월 회차뿐이라 지났고, 가기사·라기사는 3회(7월 21~24일 접수)가 남았다
    expect(ids('2026-07-01')).toEqual(['invest', 'no-schedule']);
    expect(ids('2026-07-25')).toEqual(['engineer-a', 'invest', 'no-schedule', 'engineer-b']);
  });
});

describe('저장소의 자격증 데이터', () => {
  const real = loadCertCatalog();

  it('형식 검사를 통과하고, 트랙 대응의 출처는 모두 학교 페이지다', () => {
    expect(real.units.length).toBeGreaterThan(10);
    for (const u of real.units) expect(u._source, u.name).toMatch(/^https:\/\/(www\.)?hansung\.ac\.kr\//);
  });

  it('가상 값 메모 없이 실제 출처만 쓴다', () => {
    expect((certificationsJson as { _note?: string })._note ?? '').not.toContain('가상');
  });

  it('저장소 교육과정 단위와 이어진 소개 페이지가 있다', () => {
    const linked = new Set(real.units.flatMap((u) => (u.unit ? [u.unit] : [])));
    for (const id of ['track-econ-fin', 'track-biz-econ', 'track-bigdata']) expect(linked, id).toContain(id);
  });

  it('김상상(기업ㆍ경제분석 + 경제금융투자)에게 보이는 자격증 26개(관세사·세무사·공인노무사·물류관리사는 2026-12-28 큐넷 공고로 확인)', () => {
    // 손으로 센 값: 두 소개 페이지 표기 40개 → 자격증 26개(겹침 정리, 판매관리사는 unmatched). 확인 필요로 숨기던 4개도 원문과 맞춰 봐서 모두 보인다.
    // 순서는 제1트랙(기업ㆍ경제분석) 페이지 순서, 그다음 제2트랙(경제금융투자)에만 있는 것.
    const ids = certificationsForUnits(real, ['track-biz-econ', 'track-econ-fin']).map((x) => x.certification.id);
    expect(ids).toEqual([
      'cpa', 'customs-broker', 'tax-accountant', 'labor-attorney', 'actuary', 'insurance-broker', 'loss-adjuster', 'logistics-manager',
      'distribution-manager', 'trade-english', 'ecommerce-manager', 'ecommerce-operator',
      'tax-accounting', 'computerized-accounting-operator', 'social-research-analyst', 'sas-certification', 'afpk',
      'investment-advisor-legacy', 'fund-solicitor', 'financial-risk-manager-kr', 'investment-manager', 'origin-manager', 'mos', 'computer-literacy', 'tesat', 'mk-test',
    ]);
    const vm = buildCertificationsViewModel(kim, '2026-11-26', real);
    expect(vm.items).toHaveLength(26);
  });
});

describe('확인 필요 자격증 숨기기', () => {
  it('needs-check는 데이터에 있어도 학생 조합에 고르지 않고, verified로 바꾸면 보인다', () => {
    const hidden = structuredClone(FIXTURE);
    Object.assign(hidden.certifications[2], { status: 'needs-check', _unverified: '시행기관 원문 확인 필요' });
    const ids = (raw: unknown) => certificationsForUnits(parseCertCatalog(raw, cur), ['track-bigdata']).map((x) => x.certification.id);
    expect(ids(hidden)).toEqual(['engineer-a', 'invest']);
    Object.assign(hidden.certifications[2], { status: 'verified' });
    expect(ids(hidden)).toEqual(['engineer-a', 'invest', 'no-schedule']);
  });

  it('needs-check에 확인할 내용이 없으면 형식 오류', () => {
    expect(broken((f) => Object.assign(f.certifications[2], { status: 'needs-check' }))).toThrow(/_unverified/);
  });
});

describe('비교과와 역량 화면의 자격증 값', () => {
  it('학생 조합의 자격증과 다음 접수 문장', () => {
    const vm = buildCertificationsViewModel(kim, '2026-11-26', cat);
    // 김상상: 기업ㆍ경제분석트랙(FIXTURE에 없음) + 경제금융투자트랙
    expect(vm.items.map((i) => i.name)).toEqual(['나운용사']);
    expect(vm.items[0]).toMatchObject({ issuer: '나협회', applyUrl: SRC, next: { tone: 'gray', text: '2027년 일정 발표 전' }, listedBy: '경제금융투자트랙 소개에 나와요' });
  });

  it('접수 중·접수 전 문장', () => {
    const vm = buildCertificationsViewModel(han, '2026-01-14', cat);
    // 한다온: 빅데이터트랙 + 웹공학트랙
    expect(vm.items.map((i) => [i.name, i.next])).toEqual([
      ['가기사', { tone: 'success', text: '접수 중 · 1월 16일까지' }],
      ['나운용사', { tone: 'info', text: '다음 접수 3월 2일 · 시험 3월 29일' }],
      ['다관리사', { tone: 'gray', text: '일정은 신청 사이트에서 확인해요' }],
    ]);
  });

  it('과목 이수로 받는 자격의 문장', () => {
    const one = { ...FIXTURE, units: [{ ...FIXTURE.units[0], listed: ['마사서'], certifications: ['by-course'] }] };
    const vm = buildCertificationsViewModel(kim, '2026-11-26', parseCertCatalog(one, cur));
    expect(vm.items[0].next).toEqual({ tone: 'info', text: '시험 없이 과목 이수로 받아요' });
  });

  it('소개 페이지에 자격증이 없으면 빈 목록과 안내', () => {
    const vm = buildCertificationsViewModel(park, '2026-11-26', cat);
    expect(vm.items).toEqual([]);
    expect(vm.empty).toBe('내 트랙 소개 페이지에 적힌 자격증이 없어요');
  });
});
