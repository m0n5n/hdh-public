// 전공 → 학교 소개 페이지 → 자격증 · 진로 이름. 전공을 고른 학생에게 자격증이나 진로가 빈칸으로 남지 않는지, 지어낸 이름이 없는지 본다.
import { describe, expect, it } from 'vitest';
import certJson from '../src/data/certifications/certifications.json';
import { careerGoal } from '../src/content/careerGoal';
import { buildCareerViewModel } from '../src/features/career/viewModel';
import { packageData } from '../src/features/career/packageData';
import { jobGroups } from '../src/features/entry/viewModel';
import { bookGoalId, careerPackage, jobById, loadJobs, type PackageCert } from '../src/lib/career';
import { careerNameSource, loadPageCareers } from '../src/lib/career/pageCareers';
import { careerStartPlan } from '../src/lib/career/startPlan';
import { topicsIn } from '../src/lib/career/topics';
import { loadTrackCareers } from '../src/lib/career/trackCareers';
import { certificationsForUnits, loadCertCatalog } from '../src/lib/certifications';
import { draftPlan } from '../src/lib/roadmap';
import { cur, han, roadmapFor } from './fixtures';

const data = packageData();
const certs = loadCertCatalog();
const book = loadTrackCareers();
const pages = loadPageCareers();
const majors = [...cur.units.values()].filter((u) => u.kind !== 'md');
/** 그 전공만 듣는 학생의 목표 패키지 */
const pkgOf = (unit: string, career: string) => careerPackage(jobById(bookGoalId(career))!, { ...han, program: 'deep', slots: { primary: unit }, additions: [] }, null, data);

/** 모든 전공 × 그 전공의 모든 진로의 자격증. 자격증은 비교과와 상관없어 비교과 자료를 비우고 한 번만 센다(CI에서 느리지 않게) */
const certsOnly = { ...data, ex: { ...data.ex, programs: [] }, operated: { ...data.operated, items: [] } };
let every: PackageCert[][] | null = null;
const allCerts = (): PackageCert[][] =>
  (every ??= majors.flatMap((u) =>
    [...(book.byUnit.get(u.id)?.jobs ?? []), ...(pages.get(u.id)?.jobs ?? [])].map(
      (career) => careerPackage(jobById(bookGoalId(career))!, { ...han, program: 'deep', slots: { primary: u.id }, additions: [] }, null, certsOnly).certs,
    ),
  ));

describe('전공과 소개 페이지 잇기', () => {
  it('소개 페이지가 없는 예술학부 다섯 전공을 빼고 모든 전공이 이어져 있다', () => {
    const linked = new Set(certs.units.flatMap((u) => (u.unit ? [u.unit] : [])));
    expect(majors.filter((u) => !linked.has(u.id)).map((u) => u.name).sort()).toEqual(['동양화전공', '발레전공', '서양화전공', '한국무용전공', '현대무용전공']);
  });
  it('이은 단위의 이름은 소개 페이지 이름과 같다(띄어쓰기와 끝의 "학과"만 다를 수 있다)', () => {
    const bare = (s: string) => s.replace(/\s+/g, '').replace(/학과$/, '');
    for (const u of certs.units) if (u.unit) expect(bare(u.name), u.name).toBe(bare(cur.units.get(u.unit)!.name));
  });
  it('비교과 화면의 자격증: 웹공학트랙 · 뷰티디자인매니지먼트학과 학생에게도 보인다', () => {
    expect(certificationsForUnits(certs, ['dept-design-5182']).map((x) => x.certification.name)).toContain('미용사(메이크업)');
    const web = majors.find((u) => u.name === '웹공학트랙')!.id;
    expect(certificationsForUnits(certs, [web]).map((x) => x.certification.name)).toContain('정보보안기사');
  });
});

describe('소개 페이지의 진로 이름', () => {
  const pageOf = new Map(certJson.units.flatMap((u) => ('unit' in u && u.unit ? [[u.unit, u] as const] : [])));
  it('모두 소개 페이지에 글자 그대로 있고, 책자에 직업 이름이 있는 전공은 넣지 않았다', () => {
    expect(pages.size).toBe(14);
    for (const [id, { jobs, url }] of pages) {
      const page = pageOf.get(id)!;
      expect(url, id).toBe(page._source);
      for (const name of jobs) expect(page.careers.join('\n'), `${id} ${name}`).toContain(name);
      expect(new Set(jobs).size, id).toBe(jobs.length);
      expect(book.byUnit.get(id)?.jobs ?? [], id).toEqual([]);
    }
  });
  it('직업 이름도 진출 분야도 보이지 않는 전공은 소개 페이지에도 이름이 없는 세 곳뿐', () => {
    const empty = majors.filter((u) => jobGroups(cur, book, loadJobs(), [u.id], pages).length === 1).map((u) => u.name);
    expect(empty.sort()).toEqual(['사물인터넷트랙', '사이버보안트랙', '스마트제조혁신컨설팅학과(계약학과)']);
  });
  it('목표 직무 고르기: 어디에 적힌 이름인지 제목에 적는다', () => {
    const [robot] = jobGroups(cur, book, loadJobs(), ['track-engineering-4938'], pages);
    expect(robot.title).toBe('AI로봇융합트랙 진로(학교 소개 페이지)');
    expect(robot.jobs.map((j) => j.name)).toContain('지능형 로봇 설계자');
    expect(jobGroups(cur, book, loadJobs(), ['dept-convergence-security'], pages)[0].title).toBe('융합보안학과 진로(트랙가이드북)');
  });
  it('이름이 적힌 곳: 책자가 먼저, 없으면 소개 페이지', () => {
    expect(careerNameSource('시스템 보안 전문가', book, pages)).toBe('book');
    expect(careerNameSource('지능형 로봇 설계자', book, pages)).toBe('page');
    expect(careerNameSource('없는 진로', book, pages)).toBeNull();
  });
  it('이름이 맞는 과목이 없으면 그 진로를 소개한 전공의 전공필수(근거는 소개 페이지)', () => {
    const pkg = pkgOf('track-hmnart-5572', '방송인');
    expect(pkg.fromTracks).toEqual([{ unitName: '영미문학문화트랙', page: null }]);
    expect(pkg.courses.length).toBeGreaterThan(0);
    expect(careerGoal.fromTracks(pkg.fromTracks)).toBe('이 진로를 소개한 영미문학문화트랙(소개 페이지)의 전공필수예요');
  });
});

describe('목표에 맞는 자격증', () => {
  it('융합보안학과: 소개 페이지에 자격증이 없어 다른 전공 소개에서 찾고, 어디 것인지 적는다', () => {
    const pkg = pkgOf('dept-convergence-security', '시스템 보안 전문가');
    expect(pkg.certs.map((c) => [c.name, c.elsewhere])).toEqual([['정보보안기사', true], ['정보보안산업기사', true]]);
    // 소개 페이지 다섯 곳에 "정보보안기사"가 적혀 있다(certifications.json의 listed와 대조)
    expect([...pkg.certs[0].listedBy].sort()).toEqual(['AI·소프트웨어학과', '사물인터넷트랙', '사이버보안트랙', '웹공학트랙', '정보시스템트랙']);
    const vm = buildCareerViewModel(pkg);
    expect(vm.certsSub).toBe('내 전공 소개에는 없어서, 다른 전공 소개에 적힌 것을 보여 드려요');
    expect(vm.certs[0].sub).toBe(`${pkg.certs[0].listedBy.slice(0, 2).join(', ')} 외 3곳 소개`);
  });
  it('내 전공 소개에 맞는 것이 있으면 그것만', () => {
    const pkg = pkgOf('track-sclscn-5290', '보험계리인');
    for (const c of pkg.certs) if (!c.elsewhere) expect(c.listedBy).toEqual(['금융·데이터분석트랙']);
    const mixed = allCerts().filter((l) => l.some((c) => c.elsewhere) && l.some((c) => !c.elsewhere));
    expect(mixed).toEqual([]);
  });
  it('다른 전공 소개에서 찾을 때: 뜻이 넓은 낱말만 맞은 것, 경력이 있어야 보는 기술사는 권하지 않는다', () => {
    const found = allCerts().flatMap((l) => l.filter((c) => c.elsewhere).map((c) => c.name));
    expect(found.length).toBeGreaterThan(50);
    expect(found.filter((n) => n.endsWith('기술사'))).toEqual([]);
    expect(pkgOf('dept-convergence-security', '정보관리전문가').certs).toEqual([]);
  });
  it('글자만 겹치는 다른 말로 잇지 않는다: 무역사 · 통역사의 "역사", 방송통신의 "방송"', () => {
    expect(topicsIn('통역사')).toEqual([]);
    expect(topicsIn('역사 전문가').map((t) => t.word)).toEqual(['역사']);
    expect(pkgOf('track-hmnart-5601', '역사 전문가').certs).toEqual([]);
    expect(pkgOf('track-hmnart-5572', '방송인').certs).toEqual([]);
  });
  it('진로 이름이 곧 자격증 이름이면 그 자격증', () => {
    expect(pkgOf('track-engineering-4945', '변리사').certs.map((c) => c.name)).toEqual(['변리사']);
    expect(pkgOf('track-sclscn-5290', '감정평가사').certs.map((c) => c.name)).toEqual(['감정평가사']);
  });
  it('맞는 것이 없으면 내 전공 소개에 적힌 자격증을 알려 주기만 한다(준비한 것으로 세지 않는다)', () => {
    const unit = majors.find((u) => u.name === '한국어교육트랙')!.id;
    const pkg = pkgOf(unit, '해외 파견 교원');
    expect(pkg.certs).toEqual([]);
    expect(pkg.listedCerts).toContain('한국어교원 자격 2급');
    expect(buildCareerViewModel(pkg).certsEmpty).toContain('내 전공 소개에 적힌 자격증: ');
    expect(pkgOf('dept-convergence-security', '시스템 보안 전문가').listedCerts).toEqual([]);
  });
  it('신입생 계획에 저절로 놓는 자격증은 내 전공 소개에 적힌 것만', () => {
    const fresh = { ...han, program: 'deep', slots: { primary: 'dept-convergence-security' }, additions: [], completedTerms: 0, courses: [] };
    const goal = jobById(bookGoalId('시스템 보안 전문가'))!;
    const plan = careerStartPlan(fresh, roadmapFor(fresh, draftPlan(fresh, cur).terms), goal, data, { certPrep: careerGoal.certPrep, finalYear: careerGoal.finalYear, trackSelect: careerGoal.trackSelect });
    expect(plan.terms.flatMap((t) => t.items).filter((i) => i.kind === 'external' && i.name.includes('정보보안'))).toEqual([]);
  });
});
