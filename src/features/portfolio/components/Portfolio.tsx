'use client';

// 포트폴리오: 대표 로드맵과 이수 내역을 한 장으로. 상담용(계획 단계)과 최종(졸업 시), 그리고 진로 로드맵 한 장(RM-3: 목표·줄 4개 지도·졸업 후 5년·진단 요약, A4 가로).
// 로드맵은 세 보기 모두 같은 작은 지도(MapStrip)로 그린다(따로 그리지 않는다). 한 장 보기의 이름은 학생이 적을 때만 인쇄에 들어간다.
import { useMemo, useState } from 'react';
import { buildTalentViewModel, competencyRows } from '@/features/extracurricular/viewModel';
import { buildRoadmapViewModel } from '@/features/roadmap/viewModel';
import { termLabel } from '@/lib/engine';
import { gpaText } from '@/features/gpa';
import { creditPair } from '@/features/numbers';
import { checkRoadmap, roadmapProgress, withCombination } from '@/lib/roadmap';
import { basisAssessment } from '@/features/status/basis';
import { JOB_OF, comboText, courseName, cur, todayIso, todosFor } from '@/features/demo/data';
import { loadCertCatalog } from '@/lib/certifications';
import { MapStrip } from '@/features/roadmap/components/MapStrip';
import { buildOnePage, onePageSvg } from '@/features/roadmap/onePage';
import { takeOnePageRequest } from '@/features/roadmap/onePageRequest';
import type { PackageData } from '@/lib/career';
import { usePackageData } from '@/features/career/usePackageData';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { savePng } from '@/features/shared/svgImage';
import { afterRoad } from '@/content/afterRoad';
import { ko } from '@/content/ko';
import { FIELD } from '@/components/ui';
import { gradeLabelOf, useApp } from '@/features/demo/appContext';
import { Bar, Button, Chip, Gauge, Note, PageTitle } from '@/components/ui';

/** 진로 자료(비교과 운영 기록 · 수업 스타일)는 화면을 연 뒤에 받는다: 처음 받는 파일을 줄인다(D-054) */
export function Portfolio() {
  const { data, failed } = usePackageData();
  if (data) return <PortfolioSheet data={data} />;
  return failed ? <Note>{ko.ui.errorText}</Note> : <TabLoading />;
}

function PortfolioSheet({ data }: { data: PackageData }) {
  const { student, studentId, assessment, representative, log, showToast, me } = useApp();
  // 로드맵의 "한 장으로 내보내기"에서 왔으면 한 장 보기로 연다(한 번만)
  const [mode, setMode] = useState<'consult' | 'final' | 'map'>(() => (takeOnePageRequest() ? 'map' : 'consult'));
  const [name, setName] = useState('');
  const sh = ko.roadmapSheet;
  const page = useMemo(
    () => buildOnePage({ student, roadmap: representative, cur, certNames: loadCertCatalog().certifications.map((c) => c.name), data, fallbackJobId: JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined) }),
    [student, representative, studentId, me, data],
  );
  const saveImage = async () => {
    const { svg, width, height } = onePageSvg(page.map, page.text);
    const ok = await savePng(svg, width, height, `${sh.fileName}.png`);
    log('roadmap_onepage_image');
    showToast(ok ? sh.imageDone : sh.imageFail);
  };
  const [memo, setMemo] = useState('');
  // 학점은 홈 · 졸업요건 · 상담 카드와 같은 기본 기준(이번 학기 포함)으로 센다. 평점은 성적이 나온 학기까지(assessment)
  const basis = useMemo(() => basisAssessment(withCombination(student, representative), representative, cur), [student, representative]);
  const r = basis.assessment.report;
  const check = useMemo(() => checkRoadmap(student, representative, cur), [student, representative]);
  const vm = useMemo(() => buildRoadmapViewModel(check, representative, cur, data.styles), [check, representative, data]);
  const progress = useMemo(() => roadmapProgress(student, representative, cur), [student, representative]);
  const comps = useMemo(() => competencyRows(student), [student]);
  const talent = useMemo(() => buildTalentViewModel(student), [student]);
  const maxP = Math.max(1, ...comps.map((c) => c.points));
  const terms = [...representative.terms].sort((a, b) => a.term - b.term);
  const experiences = terms.flatMap((t) =>
    t.items.flatMap((i) => (i.kind === 'activity' || i.kind === 'program' || i.kind === 'external' ? [{ term: t.term, name: i.name, kind: i.kind, done: i.status === 'done' }] : [])),
  );
  const capstones = terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && /캡스톤/.test(courseName(i.code)) ? [{ term: t.term, name: courseName(i.code) }] : [])));

  return (
    <div>
      <div className="no-print">
        <PageTitle title={ko.hub.features.portfolio.name} />
      </div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Chip on={mode === 'consult'} onClick={() => setMode('consult')}>
          상담용(계획 단계)
        </Chip>
        <Chip on={mode === 'final'} onClick={() => setMode('final')}>
          최종 포트폴리오(졸업 시)
        </Chip>
        <Chip on={mode === 'map'} onClick={() => setMode('map')}>
          {sh.title}
        </Chip>
        <span className="ml-auto" />
        <Button
          onClick={() => {
            log('portfolio_export', { mode });
            try {
              window.print();
            } catch {
              showToast('인쇄 창을 열 수 없어요. 브라우저 메뉴에서 인쇄를 눌러 주세요');
            }
          }}
        >
          PDF로 저장·인쇄
        </Button>
        {mode === 'map' && (
          <Button kind="secondary" onClick={() => void saveImage()}>
            {sh.image}
          </Button>
        )}
      </div>
      {mode === 'map' && (
        <>
          <label className="no-print mb-4 block max-w-[420px] text-caption text-muted">
            {sh.name}
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 30))} placeholder={sh.namePlaceholder} className={`mt-1 w-full ${FIELD}`} />
          </label>
          <article data-one-page className="print-sheet print-landscape mx-auto rounded-card border border-edge bg-raised p-4 lg:p-8">
            <header className="border-b-2 border-blue pb-3">
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-caption font-bold text-blue">
                <span>{sh.title}</span>
                {name.trim() && <span className="text-ink">{name.trim()}</span>}
              </p>
              <h1 className="text-title text-deep">{page.text.title}</h1>
              <p className="text-body font-semibold text-ink">{page.text.conclusion}</p>
              <p className="text-caption text-muted">{page.text.combo}</p>
            </header>
            <div className="mt-3">
              <MapStrip view={page.map} caption={representative.title} detail after />
            </div>
            {page.review && (
              <section className="mt-3 rounded-box bg-tint2 p-3" data-one-page-review>
                <p className="text-caption font-bold text-deep">
                  {ko.roadmapReview.title} {page.review.summary}
                </p>
                {page.review.issues.map((x) => (
                  <p key={x} className="text-caption text-ink">
                    {x}
                  </p>
                ))}
              </section>
            )}
            <p className="mt-3 text-small text-muted">
              {page.text.basis} · {sh.note}
            </p>
          </article>
        </>
      )}
      {mode !== 'map' && (
      <article className="print-sheet mx-auto max-w-[900px] rounded-card border border-edge bg-raised p-4 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-blue pb-4">
          <div>
            <p className="text-caption font-bold text-blue">{mode === 'consult' ? '전공·진로 상담 기초자료' : '대학생활 포트폴리오'}</p>
            <h1 className="text-title text-deep">
              {student.name} <span className="text-section text-muted">{student.admissionYear}학번 · {gradeLabelOf(studentId, student)} · {student.affiliation}</span>
            </h1>
            <p className="text-caption text-ink">
              {comboText(representative)} · 희망 진로 {representative.targetJob ?? '-'}
            </p>
          </div>
          <p className="text-caption text-muted">HDH · {todayIso().split('-').map(Number).join('. ')}. 기준{studentId !== 'me' && ' · 가상 학생'}</p>
        </header>

        <section className="mt-4 grid gap-4 md:grid-cols-[1.3fr_1fr]">
          <div>
            <h2 className="text-section text-deep">지금까지</h2>
            <p className="mt-1 text-caption">
              이수 {r.total.earned}/{r.total.required}학점 · 평점 {gpaText(assessment.report.gpaExact)} · 비교과 {r.extracurricular.earned}/{r.extracurricular.target}점
            </p>
            <p className="text-caption text-muted" data-portfolio-basis>
              {ko.requirementsBasis.caption[basis.mode]}
            </p>
            {r.slots.map((s) => (
              <div key={s.role} className="mt-2">
                <p className="flex justify-between text-caption font-bold">
                  <span>{s.unitName}</span>
                  <span>
                    {s.earned}/{s.required}
                  </span>
                </p>
                <Bar value={s.earned} max={s.required} />
              </div>
            ))}
            <div className="mt-2">
              <p className="flex justify-between text-caption font-bold">
                <span>교양</span>
                <span>
                  {creditPair(r.liberal.earned, r.liberal.required).text}
                </span>
              </p>
              <Bar value={r.liberal.earned} max={r.liberal.required} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <Gauge size={70} percent={creditPair(r.total.earned, r.total.required).percent} label="졸업 학점" />
            <Gauge size={70} percent={progress.points.percent} label="비교과" />
            <Gauge size={70} percent={progress.kept.percent} label="계획 달성" />
          </div>
        </section>

        <section className="mt-4">
          <h2 className="text-section text-deep">역량별 활동과 한성인재인증</h2>
          <div className="mt-1 grid gap-x-6 gap-y-1 md:grid-cols-2">
            {comps.map((c) => (
              <div key={c.name} className="flex items-center gap-2 text-caption">
                <span className="w-28">{c.name}</span>
                <div className="flex-1">
                  <Bar value={c.points} max={maxP} label={`${c.name} ${c.points}점`} />
                </div>
                <b className="w-8 text-right">{c.points}</b>
              </div>
            ))}
          </div>
          <p className="mt-1 text-caption text-muted">{talent.areas.map((a) => `${a.label} ${a.pointsText}·${a.programsText}`).join(' · ')}</p>
        </section>

        <section className="mt-4">
          <h2 className="text-section text-deep">대표 로드맵 · {representative.title}</h2>
          <p className="text-caption text-ink">{vm.lead.text}</p>
          <div className="mt-2">
            <MapStrip view={page.map} caption={representative.title} detail />
          </div>
        </section>

        {representative.afterGraduation.length > 0 && (
          <section className="mt-4">
            <h2 className="text-section text-deep">졸업 후 5년{representative.afterRoad && ` · ${afterRoad.name[representative.afterRoad]}`}</h2>
            <ul className="mt-1 text-caption">
              {representative.afterGraduation.map((a) => (
                <li key={a.year}>
                  <b>{a.year}년 차</b> {a.text}
                </li>
              ))}
            </ul>
          </section>
        )}

        {mode === 'consult' ? (
          <section className="mt-4 rounded-box bg-tint2 p-4">
            <h2 className="text-section text-deep">상담 때 이야기할 것</h2>
            <ul className="mt-1 list-disc pl-4 text-caption">
              {todosFor(studentId, student, assessment, undefined, representative).map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
              {vm.shortfall.length > 0 && <li>계획을 다 마쳐도 모자란 것: {vm.shortfall.join(', ')}</li>}
            </ul>
            <textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={2} placeholder="묻고 싶은 것을 적어 가세요" className="mt-2 w-full rounded-box border border-field bg-card p-2 text-caption text-ink" aria-label="상담 메모" />
          </section>
        ) : (
          <section className="mt-4 rounded-box bg-tint2 p-4">
            <h2 className="text-section text-deep">자기소개서에 쓸 경험</h2>
            <ul className="mt-1 list-disc pl-4 text-caption">
              {capstones.map((c) => (
                <li key={c.name}>
                  {termLabel(c.term)} {c.name} · 팀 프로젝트로 문제 정의부터 발표까지
                </li>
              ))}
              {experiences.slice(0, 8).map((e, i) => (
                <li key={i}>
                  {termLabel(e.term)} {e.name}
                  {e.done ? '' : ' (계획)'}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-caption text-muted">학기마다 마친 활동이 쌓여 졸업할 때 이 목록이 완성돼요.</p>
          </section>
        )}
      </article>
      )}
    </div>
  );
}
