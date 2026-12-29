// 운영 대시보드(D-059): 졸업 시기 · 진로 분야 · 조합을 센 저장본, 5명 미만 가림, 사용 빈도와 시점, 추천 로드맵 올리기.
import { describe, expect, it } from 'vitest';
import demandJson from '../src/data/dummy/demand.json';
import overviewJson from '../src/data/dummy/overview.json';
import { adminText } from '../src/content/admin';
import { buildOverviewView } from '../src/features/admin/overviewView';
import { draftOf, sharedOf } from '../src/features/admin/postView';
import { buildUsageView, usageGroupOf, USAGE_DAYS } from '../src/features/admin/usageView';
import { packageData } from '../src/features/career/packageData';
import { FIRST_PAIR, freshPairStudent, type PlaceOf } from '../src/features/explore/pairs';
import { freshCareerPlan } from '../src/features/explore/freshPlan';
import { visibleShared } from '../src/features/shared/center';
import { buildInitialRoadmap, cur, directory, withMyTerms } from '../src/features/demo/data';
import { demoStudents } from '../src/lib/school';
import { roadmapGoal } from '../src/lib/career';
import { MIN_GROUP } from '../src/lib/demand';
import { buildOverview } from '../src/lib/demand/overview';
import { buildOverviewSample, samplePlans, type DemandFile, type OverviewFile } from '../src/lib/demand/sample';
import { adoptRoadmap, checkRoadmap, loadSharedRoadmaps } from '../src/lib/roadmap';

const file = overviewJson as unknown as OverviewFile;
const o = file.overview;

describe('한눈에: 가상 학생 60명을 센 값', () => {
  it('저장본이 지금 자료로 다시 센 값과 같다(npm run dummy:demand -- --write)', () => {
    expect(JSON.parse(JSON.stringify(buildOverviewSample(packageData())))).toEqual(overviewJson);
  });
  it('졸업 시기 세 칸을 더하면 전체 학생이다', () => {
    const { onTime, oneLate, moreLate } = o.outlook;
    expect((onTime.value ?? 0) + (oneLate.value ?? 0) + (moreLate.value ?? 0)).toBe(o.count);
  });
  it('5명 미만인 분야와 조합은 이름도 내보내지 않는다', () => {
    expect(o.goals.fields.every((f) => f.students >= MIN_GROUP)).toBe(true);
    expect(o.combos.rows.every((r) => r.students >= MIN_GROUP)).toBe(true);
    expect(o.combos.kinds).toBe(o.combos.rows.length + o.combos.aloneKinds);
  });
  it('같은 조합은 제1 · 제2 순서가 달라도 하나로 센다', () => {
    const keys = o.combos.rows.map((r) => [...r.units].sort().join('+'));
    expect(new Set(keys).size).toBe(keys.length);
    const pairs = samplePlans(cur).filter((p) => p.roadmap.slots.secondary).length;
    expect(o.combos.pairs.value).toBe(pairs);
    expect(o.combos.rows.reduce((n, r) => n + r.students, 0) + (o.combos.alone.value ?? 0)).toBe(pairs);
  });
  it('목표가 없는 학생만 있으면 분야를 만들지 않고, 적은 수는 가린다', () => {
    const few = buildOverview(samplePlans(cur).slice(0, 3), packageData());
    expect(few.goals.fields).toEqual([]);
    expect(few.goals.set).toEqual({ value: 0, hidden: false });
    expect(few.combos.rows).toEqual([]);
  });
});

describe('화면 값', () => {
  const v = buildOverviewView(o, demandJson as unknown as DemandFile, cur);
  it('네 칸은 같은 기준의 숫자이고 누르면 그 구역으로 간다', () => {
    expect(v.tiles.map((t) => t.id)).toEqual(['onTime', 'noProgram', 'alone', 'busy']);
    expect(v.basis).toContain('가상 학생 60명');
    expect(v.tiles[0].value).toBe(adminText.people(o.outlook.onTime.value!));
  });
  it('비교과가 하나도 없는 분야가 있으면 그 분야를 먼저 말한다', () => {
    const none = o.goals.fields.find((f) => f.programs === 0);
    expect(v.field.lead).toBe(none ? adminText.field.lead(none.word) : adminText.field.leadOk);
  });
  it('CSV 첫 줄은 가상 학생 기준이고 줄 수가 화면과 같다', () => {
    for (const [csv, rows] of [[v.field.csv, v.field.rows.length], [v.combo.csv, v.combo.rows.length]] as const) {
      const lines = csv.split('\n');
      expect(lines[0]).toContain('가상 학생 60명 기준');
      expect(lines).toHaveLength(rows + 2);
    }
  });
});

describe('사용 빈도와 시점', () => {
  const at = (iso: string) => Date.parse(`${iso}T03:00:00Z`);
  it('기록이 없으면 null, 있으면 날짜와 기능별로 센다', () => {
    expect(buildUsageView([])).toBeNull();
    const v = buildUsageView([
      { name: 'roadmap_edit', at: at('2026-11-02') },
      { name: 'compare_add', at: at('2026-11-02') },
      { name: 'consult_card_create', at: at('2026-11-05') },
    ])!;
    expect(v.rows.map((r) => [r.day, r.total])).toEqual([['2026-11-05', 1], ['2026-11-02', 2]]);
    expect(v.rows[1].counts).toMatchObject({ roadmap: 1, combo: 1, ask: 0 });
    expect(v.csv).toContain('2026-11-02,2,1,1,0,0,0,0');
  });
  it('기능 이름은 한 묶음에만 든다', () => {
    expect(['roadmap_share_link', 'roadmap_create', 'change_check', 'program_add', 'qa_search', 'moment_card_tap'].map(usageGroupOf)).toEqual(['share', 'roadmap', 'combo', 'activity', 'ask', 'other']);
  });
  it('화면에는 7일까지, 나머지는 CSV에', () => {
    const v = buildUsageView(Array.from({ length: 10 }, (_, i) => ({ name: 'roadmap_edit', at: at(`2026-11-${String(i + 1).padStart(2, '0')}`) })))!;
    expect(v.rows).toHaveLength(USAGE_DAYS);
    expect(v.more).toBe(adminText.usage.more(3));
    expect(v.csv.split('\n')).toHaveLength(12);
  });
});

describe('추천 로드맵 올리기', () => {
  const placeOf: PlaceOf = (id) => directory.byUnit.get(id);
  it('졸업요건을 채우는 4년 계획을 만들어 올리고, 학생이 가져가면 목표도 따라간다', async () => {
    const student = freshPairStudent(FIRST_PAIR[0], FIRST_PAIR[1], 2027, placeOf);
    const roadmap = (await freshCareerPlan(student, '글로벌 데이터', []))!;
    const draft = draftOf(student, roadmap, '글로벌 데이터', cur);
    expect(draft.ok).toBe(true);
    const shared = sharedOf(draft, 'center-1', ' 글로벌 데이터 4년 계획 ');
    expect(shared).toMatchObject({ title: '글로벌 데이터 4년 계획', targetJob: '글로벌 데이터', origin: { type: 'recommended' }, stats: { views: 0, imports: 0 } });
    expect(JSON.stringify(shared)).not.toContain(student.name);
    const me = demoStudents().kim;
    const mine = adoptRoadmap(shared, me, cur, 'r-new').roadmap;
    expect(roadmapGoal(mine)).toMatchObject({ kind: 'job', job: { name: '글로벌 데이터' } });
    expect(checkRoadmap(me, mine, cur).combinationError).toBeNull();
  });
  it('센터가 올린 것이 먼저 보이고, 가린 것은 학생 화면에서 빠진다', () => {
    const samples = loadSharedRoadmaps();
    const posted = { ...samples[0], id: 'center-1' };
    expect(visibleShared({ posted: [posted], hidden: [samples[1].id] }, samples).map((r) => r.id)).toEqual(['center-1', ...samples.filter((_, i) => i !== 1).map((r) => r.id)]);
  });
});

describe('선배 · 추천 로드맵을 가져와도 내 지난 학기와 이번 학기는 그대로다', () => {
  for (const id of ['kim', 'song', 'han'] as const) {
    it(`${id}: 마친 학기와 수강 중 과목은 내 로드맵과 같고, 다음 학기부터 바뀐다`, () => {
      const me = demoStudents()[id];
      const mine = buildInitialRoadmap(id, me);
      const codes = (r: { terms: { term: number; items: { kind: string; code?: string; status?: string }[] }[] }, term: number) => (r.terms.find((t) => t.term === term)?.items ?? []).flatMap((i) => (i.kind === 'course' && i.status !== 'planned' ? [i.code] : [])).sort();
      const now = me.completedTerms + 1;
      for (const src of loadSharedRoadmaps()) {
        const got = withMyTerms(me, mine, (s) => adoptRoadmap(src, s, cur, 'r-x').roadmap);
        for (let t = 1; t <= now; t++) expect(codes(got, t), `${src.id} ${t}학기`).toEqual(codes(mine, t));
        expect(got.terms.map((t) => t.term)).toEqual([...new Set(got.terms.map((t) => t.term))].sort((a, b) => a - b));
        const check = checkRoadmap(me, got, cur);
        expect(check.combinationError).toBeNull();
        expect(check.shortfall?.credits, src.id).toBe(0);
        expect(check.shortfall?.units, src.id).toEqual([]);
      }
    });
  }
});
