'use client';

// 로드맵 찾기: 졸업 동문·학과 추천·다른 재학생의 공개 로드맵을 찾아보고, 내 기준으로 가져온다.
import { useMemo, useState } from 'react';
import { BundleError } from '@/lib/curriculum/load';
import { termLabel } from '@/lib/engine';
import { adoptRoadmap, loadSharedRoadmaps, searchShared, type AdoptResult, type SharedOrigin, type SharedRoadmap } from '@/lib/roadmap';
import { comboText, courseName, cur, newId, withMyTerms } from '@/features/demo/data';
import { reviewSummary } from '@/features/roadmap/review';
import { MapStrip } from '@/features/roadmap/components/MapStrip';
import { importCell, mapDiff, simpleMap, type LaneId } from '@/features/roadmap/map';
import { loadCertCatalog } from '@/lib/certifications';
import { useApp } from '@/features/demo/appContext';
import { useCenter, visibleShared } from '../center';
import { ko } from '@/content/ko';
import { Button, Card, Chip, FIELD, KindTag, Note, PageTitle, Tag } from '@/components/ui';
import { Basis } from '@/features/demo/Basis';

const ORIGIN_TEXT: Record<SharedOrigin, string> = { alumni: '졸업 동문', recommended: '센터 · 학과 추천', student: '재학생', self: '내 로드맵' };

export function Shared() {
  const { student, representative, roadmaps, updateRoadmap, addRoadmap, go, showToast, log } = useApp();
  const [text, setText] = useState('');
  const [origin, setOrigin] = useState<SharedOrigin | ''>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [result, setResult] = useState<{ title: string; kept: number; passed: number; dropped: string[] } | null>(null);
  // D-059: 센터가 올린 추천 로드맵을 앞에, 센터가 가린 것은 뺀다
  const center = useCenter();
  const all = visibleShared(center, loadSharedRoadmaps());
  const mineShared: SharedRoadmap[] = roadmaps
    .filter((r) => r.visibility === 'anonymous')
    .map((r) => ({ ...r, origin: { type: 'student', label: '재학생 · 익명(내가 공개)' }, stats: { views: 0, imports: 0, mentoring: false }, keywords: [] }));
  /** 가상 예시가 아닌 것(내가 공개한 것 · 센터가 체험에서 올린 것) */
  const isMine = (id: string | undefined) => mineShared.some((m) => m.id === id) || center.posted.some((r) => r.id === id);
  const list = useMemo(() => searchShared([...all, ...mineShared], { text, origin: origin || undefined }, cur), [text, origin, roadmaps, center]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = list.find((r) => r.id === openId) ?? list[0] ?? null;
  /** 가져오면 만들어질 로드맵: 지난 학기와 이번 학기는 내 것 그대로, 다음 학기부터 선배 과목(D-059) */
  const adoptMine = (src: SharedRoadmap, id: string) => {
    let courses: AdoptResult['courses'] = { kept: [], alreadyPassed: [], dropped: [] };
    const roadmap = withMyTerms(student, representative, (me) => {
      const r = adoptRoadmap(src, me, cur, id);
      courses = r.courses;
      return r.roadmap;
    });
    return { roadmap, courses };
  };
  // RM-2: 가져올 때와 공개할 때 같은 진단 요약("잘 짠 로드맵인지 아무도 모르는 문제"). 가져오면 만들어질 로드맵(내 학번·남은 학기에 맞춰 다시 놓은 것)을 같은 규칙으로 본다
  const openReview = useMemo(() => {
    if (!open) return null;
    try {
      return reviewSummary({ student, roadmap: adoptMine(open, 'preview').roadmap, cur });
    } catch {
      return null;
    }
  }, [open, student, representative]); // eslint-disable-line react-hooks/exhaustive-deps
  // RM-3 나란히 보기: 내 대표 로드맵과, 가져오면 만들어질 로드맵을 같은 모양의 작은 지도로. 다른 칸을 표시하고 칸 단위로 가져온다
  const side = useMemo(() => {
    if (!open) return null;
    try {
      const certNames = loadCertCatalog().certifications.map((c) => c.name);
      const theirs = adoptMine(open, 'preview').roadmap;
      const a = simpleMap(student, representative, cur, certNames);
      const b = simpleMap(student, theirs, cur, certNames);
      return { certNames, theirs, mine: a, other: b, diff: mapDiff(a, b, student.completedTerms + 1) };
    } catch {
      return null;
    }
  }, [open, student, representative]); // eslint-disable-line react-hooks/exhaustive-deps
  const takeCell = (term: number, lane: LaneId) => {
    if (!side) return;
    const r = importCell(representative, side.theirs, term, lane, side.certNames, student.completedTerms + 1);
    if (r.added.length === 0) return showToast(ko.roadmapSheet.side.takenNone);
    updateRoadmap(representative.id, () => r.roadmap);
    log('roadmap_import_cell', { source: open?.id ?? '', n: r.added.length });
    showToast(ko.roadmapSheet.side.taken(r.added.length));
  };

  const adopt = (src: SharedRoadmap) => {
    try {
      const { roadmap, courses } = adoptMine(src, newId());
      if (!addRoadmap(roadmap)) return;
      log('roadmap_import', { source: src.id, origin: src.origin.type });
      setResult({ title: roadmap.title, kept: courses.kept.length, passed: courses.alreadyPassed.length, dropped: courses.dropped.map(courseName) });
      showToast('내 로드맵으로 가져왔어요');
    } catch (e) {
      showToast(e instanceof BundleError ? e.message : '가져오지 못했어요');
    }
  };

  return (
    <div>
      <PageTitle title={ko.roadmapTools.shared} sub={ko.roadmapTools.sharedSub} />
      {result && (
        <Note title={`‘${result.title}’을 만들었어요`} tone="info">
          선배 과목 가운데 {result.kept}개를 내 남은 학기에 다시 넣었고, 이미 들은 {result.passed}개는 뺐어요.
          {result.dropped.length > 0 && ` 넣지 못한 과목: ${result.dropped.join(', ')}.`} 내 학번 교육과정과 학기별 개설에 맞췄어요.
          <div className="mt-2">
            <Button onClick={() => go('roadmap')}>가져온 로드맵 열기</Button>
          </div>
        </Note>
      )}
      <div className="mb-4 mt-4 flex flex-wrap items-end gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="희망 진로, 키워드, 트랙으로 찾기" className={`min-w-56 flex-1 ${FIELD}`} aria-label="로드맵 검색" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {(['', 'alumni', 'recommended', 'student'] as const).map((o) => (
          <Chip key={o || 'all'} on={origin === o} onClick={() => setOrigin(o)}>
            {o ? ORIGIN_TEXT[o] : '전체'}
          </Chip>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="min-w-0 space-y-2">
          {list.length === 0 && <p className="text-caption text-muted">맞는 로드맵이 없어요. 검색어를 바꿔 보세요.</p>}
          {list.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                setOpenId(r.id);
                log('search', { open: r.id });
              }}
              className={`hdh-lift hdh-card w-full rounded-card border bg-raised px-4 py-4 text-left ${open?.id === r.id ? 'border-blue' : 'border-edge'}`}
            >
              <span className="flex flex-wrap items-center gap-2">
                <Tag tone={r.origin.type === 'alumni' ? 'strong' : r.origin.type === 'recommended' ? 'blue' : 'gray'}>{isMine(r.id) ? ORIGIN_TEXT[r.origin.type] : ko.roadmapTools.sampleTag(ORIGIN_TEXT[r.origin.type])}</Tag>
              </span>
              <span className="mt-1 block text-section text-deep">{r.title}</span>
              <span className="block text-caption text-muted">
                {r.targetJob ? `${r.targetJob} · ` : ''}
                {r.origin.label}
              </span>
              <span className="mt-1 block text-caption text-ink">{comboText(r)}</span>
            </button>
          ))}
        </div>
        {/* min-w-0: 나란히 보기의 작은 지도(표)가 칸을 넓혀 휴대폰에서 가로 스크롤을 만들지 않게 */}
        <div className="min-w-0">
          {open ? (
            <Card strong>
              <p className="text-section text-deep">{open.title}</p>
              <p className="text-caption text-muted">
                {isMine(open.id) ? open.origin.label : ko.roadmapTools.sampleTag(open.origin.label ?? ORIGIN_TEXT[open.origin.type])} · {comboText(open)}
              </p>
              <div className="mt-4 space-y-2">
                {[...open.terms]
                  .sort((a, b) => a.term - b.term)
                  .map((t) => (
                    <div key={t.term} className="rounded-box bg-tint2 px-4 py-2">
                      <p className="text-caption font-bold text-deep">
                        {termLabel(t.term)}
                        {t.goal && <span className="ml-2 font-normal text-muted">{t.goal}</span>}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {t.items.map((i, k) => (
                          <span key={k} className="inline-flex items-center gap-1 rounded-box bg-card px-2 py-1 text-caption">
                            <KindTag kind={i.kind} />
                            {i.kind === 'course' ? courseName(i.code) : i.kind === 'credits' ? `${i.credits}학점` : i.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
              {open.afterGraduation.length > 0 && (
                <div className="mt-4">
                  <p className="text-section text-deep">졸업 후</p>
                  {open.afterGraduation.map((a) => (
                    <p key={a.year} className="text-caption">
                      <b>{a.year}년 차</b> {a.text}
                    </p>
                  ))}
                </div>
              )}
              <div data-review-adopt className="mt-4 rounded-box bg-tint2 p-2">
                <p className="text-caption font-bold text-deep">{ko.roadmapReview.shared.adoptTitle}</p>
                {openReview ? (
                  <>
                    <p className="text-body font-bold text-ink">{openReview.summary}</p>
                    {openReview.issues.slice(0, 3).map((x) => (
                      <p key={x} className="text-caption text-ink">
                        {x}
                      </p>
                    ))}
                    <p className="mt-1 text-small text-muted">{ko.roadmapReview.shared.adoptNote}</p>
                  </>
                ) : (
                  <p className="text-caption text-muted">{ko.roadmapReview.shared.none}</p>
                )}
              </div>
              {side && (
                <section data-side-by-side aria-label={ko.roadmapSheet.side.title} className="mt-4 space-y-2">
                  <p className="text-caption font-bold text-deep">{ko.roadmapSheet.side.title}</p>
                  <p className="text-small text-muted">{ko.roadmapSheet.side.sub}</p>
                  <MapStrip view={side.mine} caption={ko.roadmapSheet.side.mine} />
                  <MapStrip view={side.other} caption={`${ko.roadmapSheet.side.theirs} · ${ko.roadmapSheet.side.diff(side.diff.size)}`} diff={side.diff} onTake={takeCell} />
                </section>
              )}
              <div className="mt-4 space-y-2">
                <Button full onClick={() => adopt(open)}>
                  내 로드맵으로 가져오기
                </Button>
              </div>
              <p className="mt-2 text-caption text-muted">그대로 복사하지 않고, 이미 들은 과목은 빼고 내 학번 교육과정과 남은 학기에 맞춰 다시 배치해요.</p>
            </Card>
          ) : (
            <Card>
              <p className="text-body text-muted">왼쪽에서 로드맵을 고르면 학기별 계획과 졸업 후 계획이 보여요.</p>
            </Card>
          )}
        </div>
      </div>
      <Basis>예시 로드맵의 사람·회사·과목 구성은 모두 가상이에요</Basis>
    </div>
  );
}
