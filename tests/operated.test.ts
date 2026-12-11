// 비교과 운영 기록(K-2): 스마트자기관리시스템 전체 목록 → operated.json 변환, 연간 목록 매칭, "내가 한 활동 기록하기", 포인트 6칸 요약.
// 기대값은 data-sources의 원자료(hdh_hsportal_all_2025-02_2026-11.json, 연간목록_실제역량_매칭_2026-11-27.csv)와
// 가상 학생 송바름(src/data/scenarios/song-bareum.json: 2026-1 운영 기록 3개, 누적 815점, 이번 학기 60점)을 보고 손으로 셌다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadExCatalog, talentProgress } from '../src/lib/extracurricular';
import { pointSummary, recordOperated, searchOperated, type Operated } from '../src/lib/extracurricular/operated';
import { loadOperated } from '../src/lib/extracurricular/operated-data';
import {
  buildMyActivitiesViewModel,
  buildOperatedSearchViewModel,
  buildPointSummaryViewModel,
  currentTermOf,
  pointRulesOf,
  recordOptionsFor,
  withOperatedLogs,
} from '../src/features/extracurricular/operatedViewModel';
import { buildActivitiesViewModel } from '../src/features/extracurricular/viewModel';
import { academicYearOf, buildOperated, operatedFile, operatedText, recurringKey, semesterOf, type PortalFile } from '../scripts/extracurricular/import-operated.mjs';
import { decode, parseCsv } from '../scripts/extracurricular/import-annual.mjs';
import { checkRoadmap } from '../src/lib/roadmap';
import { cur, kim, lee, roadmapFor, withStudent, song } from './fixtures';

const ROOT = join(__dirname, '..');
const PORTAL_PATH = 'data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json';
const MATCH_PATH = 'data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv';
const csvRecords = (path: string) => {
  const [head, ...body] = parseCsv(decode(readFileSync(join(ROOT, path))));
  const h = head.map((x: string) => x.trim());
  return body.map((cells: string[]) => Object.fromEntries(h.map((k: string, i: number) => [k, (cells[i] ?? '').trim()])));
};
const portal = JSON.parse(readFileSync(join(ROOT, PORTAL_PATH), 'utf8')) as PortalFile;
const match = csvRecords(MATCH_PATH);
const ex = loadExCatalog();
const catalog = loadOperated();
const op = (id: string): Operated => catalog.byId.get(id)!;
const rules = pointRulesOf(song, cur);

describe('운영 기록 import', () => {
  const result = buildOperated(portal, match, new Set(ex.programs.map((p) => p.id)));

  it('저장소 원자료를 다시 바꾸면 operated.json과 같다(CSV만 바꾸고 --write를 잊지 않게)', () => {
    const text = operatedText(operatedFile(portal, result, { portal: PORTAL_PATH, match: MATCH_PATH }));
    expect(text).toBe(readFileSync(join(ROOT, 'src/data/extracurricular/operated.json'), 'utf8').replace(/\r\n/g, '\n'));
  });

  it('1,110개 가운데 2025·2026학년도 1,079개(C-2 전체 역량 CSV와 같은 수·같은 학년도), 번호가 겹치지 않는다', () => {
    expect(portal.rows).toHaveLength(1110);
    expect(catalog.items).toHaveLength(1079);
    expect(catalog.items.filter((i) => i.year === 2025)).toHaveLength(588);
    expect(catalog.items.filter((i) => i.year === 2026)).toHaveLength(491);
    expect(new Set(catalog.items.map((i) => i.no)).size).toBe(1079);
    const full = csvRecords('data-sources/school/비교과프로그램/스마트자기관리시스템_2025-2026_전체_역량_2026-11-27.csv');
    const yearOf = new Map(full.map((r) => [r['프로그램번호'], Number(r['학년도'])]));
    expect(catalog.items.filter((i) => yearOf.get(i.no) !== i.year)).toEqual([]);
  });

  it('연간 목록과 중복을 만들지 않는다: 연간 목록은 336개 그대로, 운영 기록 id는 op-번호로 따로 둔다', () => {
    expect(ex.programs).toHaveLength(336);
    expect(catalog.items.every((i) => i.id === `op-${i.no}` && !ex.byId.has(i.id))).toBe(true);
  });

  it('학년도·학기 규칙: 제목 연도가 먼저, 학기는 제목 → 운영 시작일', () => {
    expect(academicYearOf('2025-동계 집단상담', '2026-01-05')).toBe(2025);
    expect(semesterOf('2025-동계 집단상담', '2026-01-05', 2025)).toBe(2);
    expect(semesterOf('26-2 동아리&학습 박람회', '2026-09-01', 2026)).toBe(2);
    expect(semesterOf('2026학년도 1학기 전공설계지도(AA) 상담', '2026-04-01', 2026)).toBe(1);
    expect(semesterOf('2026 신입생 오리엔테이션', '2026-02-20', 2026)).toBe(1);
    expect(semesterOf('2026 생명존중교육', '2026-04-27', 2026)).toBe(1);
    expect(academicYearOf('즐거운 첫걸음 수학', '2025-01-15')).toBe(2024);
  });
});

describe('연간 목록 매칭(C-2 매칭 표의 스마트자기관리시스템번호)', () => {
  it('매칭 표의 번호 323개가 모두 운영 기록과 이어진다', () => {
    const nos = new Set(match.flatMap((m) => m['스마트자기관리시스템번호'].split(/\s+/).filter(Boolean)));
    expect(nos.size).toBe(323);
    expect(catalog.items.filter((i) => i.programIds.length > 0)).toHaveLength(323);
    expect([...nos].every((no) => (catalog.byId.get(`op-${no}`)?.programIds.length ?? 0) > 0)).toBe(true);
  });

  it('J에서 이름·연도로 이은 송바름의 5개는 운영 기록으로도 같은 연간 목록 id', () => {
    expect(op('op-13701').programIds).toEqual(['p26-ca072dea']);
    expect(op('op-13821').programIds).toEqual(['p26-f36939f7']);
    expect(op('op-13841').programIds).toEqual(['p26-1cf32b7e']);
    expect(op('op-14098').programIds).toEqual(['p26-84ffb84a']);
    expect(op('op-14052').programIds).toEqual(['p26-ff2c40c4']);
  });

  it('제5회 리서치 경진 대회(참가)는 본선 참관이 아니라 "기업·금융 리서치 경진 대회"와 이어진다', () => {
    expect(op('op-14079').programIds).toEqual(['p26-cb6fff62']);
    expect(ex.byId.get('p26-cb6fff62')!.name).toBe('기업·금융 리서치 경진 대회');
  });

  it('연간 목록에 없는 2026 운영 프로그램(취업멘토링, Python 활용 실무교육)은 이어진 id가 없다', () => {
    expect(op('op-13756').programIds).toEqual([]);
    expect(op('op-14172').programIds).toEqual([]);
  });
});

describe('상시·반복 표시(운영 기록에서 확인한 것만)', () => {
  it('2025·2026학년도 모두 운영된 K-NSSE, 생명존중교육, 미디어 중독 예방, 학부생 온라인 폭력예방, 간부봉사, 동아리 박람회', () => {
    for (const id of ['op-13253', 'op-14052', 'op-13026', 'op-13821', 'op-13303', 'op-13841', 'op-13090', 'op-13879', 'op-13153', 'op-13856', 'op-12879', 'op-14039']) expect(op(id).recurring, id).toBe(true);
  });

  it('한 해만 운영된 것(교수-학습과정 설문 2025, 학생회 임원 대상 폭력예방 2025, 온라인 장애인식개선 2025)과 목록 밖 활동은 달지 않는다', () => {
    for (const id of ['op-13129', 'op-13096', 'op-13468', 'op-13756', 'op-13701']) expect(op(id).recurring, id).toBeUndefined();
    expect(catalog.items.filter((i) => i.recurring)).toHaveLength(21);
  });

  it('핵심 이름: 연도·학기·대상을 떼고, 동아리(&학습) 박람회는 하나로', () => {
    expect(recurringKey('2025-1학기 대학생 온라인 폭력예방교육')).toBe(recurringKey('2026년 학부생 온라인 폭력예방교육'));
    expect(recurringKey('25-1 동아리 박람회')).toBe(recurringKey('26-2 동아리&학습 박람회'));
    expect(recurringKey('2026-1학기 취업멘토링')).toBeNull();
  });
});

describe('운영 기록 찾기', () => {
  it('이름 낱말이 모두 든 것, 최근 운영분이 먼저', () => {
    const r = searchOperated(catalog, '독서클럽');
    expect(r.items.map((i) => i.id)).toEqual(['op-14067', 'op-13701', 'op-13261', 'op-12898']);
    expect(searchOperated(catalog, '제5회 리서치').items.map((i) => i.id)).toContain('op-14079');
    expect(searchOperated(catalog, '   ').total).toBe(0);
  });

  it('화면 값: 학년도·학기·포인트·운영부서, 인재인증·해마다·연간 목록 표시, 이미 기록함', () => {
    const vm = buildOperatedSearchViewModel(song, '취업멘토링', cur, catalog);
    const row = vm.rows.find((r) => r.id === 'op-13756')!;
    expect(row.meta).toBe('2026학년도 1학기 · 40점 · 대학일자리플러스센터 진로취업지원팀');
    expect(row).toMatchObject({ certified: true, recurring: false, annual: false, recorded: false, blocked: null });
    expect(buildOperatedSearchViewModel(song, 'K-NSSE', cur, catalog).rows.find((r) => r.id === 'op-14052')).toMatchObject({ recurring: true, annual: true, recorded: false });
    // 송바름이 이미 기록한 2026-1 학습컨설팅은 "이미 기록함"
    expect(buildOperatedSearchViewModel(song, '학습컨설팅', cur, catalog).rows.find((r) => r.id === 'op-13689')).toMatchObject({ recorded: true });
  });
});

describe('기록하기 → 포인트 반영', () => {
  const opts = recordOptionsFor(song, cur, catalog);
  /** 송바름(2026-2 Python 활용 실무교육은 아직 기록하지 않음, 누적 815점, 이번 학기 60점) */
  const before = song;

  it('지금 학기는 송바름 2026-2(6학기째)', () => {
    expect(currentTermOf(song)).toEqual({ no: 6, label: '2026-2' });
    expect(opts).toMatchObject({ currentTerm: '2026-2', currentTermNo: 6, annualYear: 2026 });
  });

  it('이번 학기 운영분(10점)을 기록하면 이번 학기 취득 60 → 70, 졸업 인정 815 → 825', () => {
    const r = recordOperated(before, op('op-14172'), opts);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r).toMatchObject({ points: 10, recognized: 10, current: true, certified: false });
    expect(r.student.extracurricularPoints).toBe(825);
    expect(r.student.currentTermPoints).toBe(70);
    expect(r.student.completedOperated).toContain('op-14172');
  });

  it('지난 학기 운영분(2026-1 취업멘토링 40점, 인재인증)은 이번 학기 칸을 건드리지 않고 그대로 더한다', () => {
    const r = recordOperated(before, op('op-13756'), opts);
    expect(r.ok && r.student.extracurricularPoints).toBe(855);
    expect(r.ok && r.student.currentTermPoints).toBe(60);
    expect(r.ok && r.certified).toBe(true);
  });

  it('이번 학기 한도(200)를 넘기면 넘는 만큼은 졸업 인정에 들어가지 않고 6칸 요약의 다음 학기 이월로', () => {
    const s = withStudent(before, { currentTermPoints: 195, extracurricularPoints: 600 });
    const r = recordOperated(s, op('op-14172'), opts);
    expect(r.ok && r.recognized).toBe(5);
    expect(r.ok && r.student.extracurricularPoints).toBe(605);
    if (!r.ok) return;
    expect(pointSummary(r.student, rules, 6)).toMatchObject({ earned: 205, carriedIn: 0, carriedOut: 5, lost: 0, total: 610, recognized: 605, cap: 200 });
  });

  it('연간 목록 학년도(2026) 운영분이면 이어진 연간 목록 id도 마친 것으로, 2025 운영분은 넣지 않는다', () => {
    const r = recordOperated(kim, op('op-14039'), recordOptionsFor(kim, cur, catalog));
    expect(r.ok && r.student.completedPrograms).toContain('p26-b33982cd');
    const old = recordOperated(kim, op('op-12876'), recordOptionsFor(kim, cur, catalog));
    expect(old.ok && old.student.completedPrograms).toEqual(kim.completedPrograms);
    expect(old.ok && old.student.extracurricularPoints).toBe(kim.extracurricularPoints + op('op-12876').points!);
  });

  it('넣지 못하는 경우: 이미 기록함, 앞으로의 학기, 입학 전, 포인트 없음, 포인트를 고르지 않음', () => {
    expect(recordOperated(song, op('op-13689'), opts)).toEqual({ ok: false, reason: 'already' });
    expect(recordOperated(before, op('op-14172'), { ...opts, currentTerm: '2026-1' })).toEqual({ ok: false, reason: 'future' });
    expect(recordOperated(lee, op('op-12876'), recordOptionsFor(lee, cur, catalog))).toEqual({ ok: false, reason: 'before-admission' });
    expect(recordOperated(kim, op('op-12868'), recordOptionsFor(kim, cur, catalog))).toEqual({ ok: false, reason: 'no-points' });
    expect(recordOperated(kim, op('op-12847'), recordOptionsFor(kim, cur, catalog))).toEqual({ ok: false, reason: 'pick-points' });
    const picked = recordOperated(kim, op('op-12847'), { ...recordOptionsFor(kim, cur, catalog), points: 10 });
    expect(picked.ok && picked.points).toBe(10);
  });

  it('체험 모드: 기록을 차례로 넣고, 지우면 처음 값으로 돌아간다', () => {
    const logs = [{ id: 'op-14172' }];
    expect(withOperatedLogs(before, logs, cur, catalog).extracurricularPoints).toBe(825);
    expect(withOperatedLogs(before, [], cur, catalog)).toBe(before);
    const mine = buildMyActivitiesViewModel(withOperatedLogs(before, logs, cur, catalog), logs, catalog);
    expect(mine.items[0]).toMatchObject({ id: 'op-14172', removable: true, note: null });
    expect(mine.items.filter((i) => i.removable)).toHaveLength(1);
  });

  it('한성인재인증: 기록한 운영 기록 이름도 지정 프로그램과 맞춘다(독서클럽)', () => {
    const without = talentProgress(kim, ex).flatMap((a) => a.matched);
    const withOp = talentProgress(kim, ex, [op('op-13701').name]).flatMap((a) => a.matched);
    expect(without).not.toContain('독서클럽');
    expect(withOp).toContain('독서클럽');
  });
});

describe('송바름(가상 학생) 처음부터 있던 운영 기록', () => {
  it('운영 기록 3개(2026-1 개강총회·한성토익강좌·학습컨설팅)는 모두 운영 기록 목록에 있다', () => {
    expect(song.completedOperated).toEqual(['op-13674', 'op-13675', 'op-13689']);
    expect(song.completedOperated.every((id) => catalog.byId.has(id))).toBe(true);
    expect(song.completedOperated.map((id) => op(id).year * 10 + op(id).semester)).toEqual([20261, 20261, 20261]);
  });

  it('마친 연간 목록 프로그램 3개는 연간 목록에 있다(추천에서 빠짐)', () => {
    for (const id of ['p26-ff00a883', 'p26-5c9414e6', 'p26-f0c64a27']) {
      expect(song.completedPrograms).toContain(id);
      expect(ex.byId.has(id)).toBe(true);
    }
  });

  it('내가 기록한 활동은 처음부터 있던 기록이라 지울 수 없다', () => {
    const mine = buildMyActivitiesViewModel(song, [], catalog);
    expect(mine.items.length).toBeGreaterThan(0);
    expect(mine.items.every((i) => !i.removable && i.note === '처음부터 있던 기록')).toBe(true);
  });
});

describe('비교과 포인트 6칸 요약', () => {
  it('송바름: 60 / 0 / 0 / 0 / 815 / 815(가상 값), 주의 칩 없음', () => {
    const vm = buildPointSummaryViewModel(song, cur);
    expect(vm.cells.map((c) => [c.label, c.value])).toEqual([
      ['이번 학기 취득', 60],
      ['지난 학기 이월', 0],
      ['다음 학기 이월', 0],
      ['소멸', 0],
      ['전체 누적', 815],
      ['졸업 인정', 815],
    ]);
    expect(vm.term).toBe('2026년 2학기 기준');
    expect(vm.warnings).toEqual([]);
  });

  it('이번 학기 450점(한도 200): 200점 이월, 50점 소멸 → 주의 칩', () => {
    const s = withStudent(kim, { currentTermPoints: 450, extracurricularPoints: 520 });
    const vm = buildPointSummaryViewModel(s, cur);
    expect(vm.cells.map((c) => c.value)).toEqual([450, 0, 200, 50, 770, 520]);
    expect(vm.cells.find((c) => c.key === 'lost')!.tone).toBe('warn');
    expect(vm.warnings).toEqual(['이번 학기 한도를 넘겨 50점이 사라져요']);
  });

  it('지난 학기 이월 250점은 이월 한도 200까지만 넘어온다(carry.ts)', () => {
    const vm = buildPointSummaryViewModel(withStudent(kim, { carryOverPoints: 250 }), cur);
    expect(vm.cells.find((c) => c.key === 'carriedIn')!.value).toBe(200);
  });

  it('계획에서 사라지는 포인트가 있으면 주의 칩(학기별 계획의 lost 합)', () => {
    expect(buildPointSummaryViewModel(song, cur, 30).warnings).toEqual(['30점이 한도를 넘겨 사라져요. 다른 학기로']);
    const r = roadmapFor(kim, [{ term: 6, items: [{ kind: 'activity', name: '비교과 활동', points: 450, status: 'planned' }] }]);
    const vm = buildActivitiesViewModel(kim, r, cur, ex, checkRoadmap(kim, r, cur));
    expect(vm.plan.lost).toBe(vm.plan.terms.reduce((a, t) => a + t.lost, 0));
    expect(vm.plan.lost).toBeGreaterThan(0);
  });
});
