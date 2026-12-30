'use client';

// 진로 목표 패키지: 목표 직무 → 학교 자료에서 고른 과목·자격증·비교과·대학원 한 묶음, "패키지 담기"(미리보기·되돌리기).
// RM-1: 진로 로드맵의 목표 머리로 합쳤다. 로드맵 화면의 목표 시트가 GoalPackage를 그리고, 옛 주소(/career)는 로드맵의 목표 시트로 넘긴다.
// 직무 → 키워드 대응표는 HDH 추천(학교 공식 아님, src/data/career/jobs.json). 계산은 lib/career, 문장은 ../viewModel.ts.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ko } from '@/content/ko';
import { loadCalendar } from '@/lib/calendar';
import { careerGoal } from '@/content/careerGoal';
import { NO_GOAL, bookGoalId, bookGoalName, careerPackage, fitGoal, goalLinks, jobById, loadJobs } from '@/lib/career';
import { careerNameSource, loadPageCareers } from '@/lib/career/pageCareers';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { graduationCalendar, withCombination } from '@/lib/roadmap';
import type { Roadmap } from '@/lib/roadmap';
import { cur, todayIso } from '@/features/demo/data';
import { pathOf, useApp } from '@/features/demo/appContext';
import { requestGoalSheet } from '@/features/roadmap/goalRequest';
import { TabLoading } from '@/features/hub/components/TabLoading';
import { calendarProfile } from '@/features/calendar/viewModel';
import { GradLinks } from '@/features/grad/components/GradChip';
import { Button, Card, Mark, Note, SectionTitle, Select, Tag } from '@/components/ui';
import { Section } from '@/components/page';
import { usePackageData } from '../usePackageData';
import { buildCareerViewModel, buildPreview, type CareerItem } from '../viewModel';

const c = ko.careerPack;
const cal = loadCalendar();
const jobs = loadJobs();
/**
 * 로드맵의 두 트랙에 적힌 진로(적힌 순서, 겹치면 한 번): 책자의 진로와, 책자에 직업 이름이 없는 전공의 소개 페이지 진로.
 * 지금 목표가 목록에 없는 책자 진로(연계 추천의 진로 분야)면 맨 위에 넣는다
 */
function unitCareers(roadmap: Roadmap, jobId: string | null): { book: string[]; page: string[] } {
  const careers = loadTrackCareers();
  const pages = loadPageCareers();
  const now = bookGoalName(jobId);
  const ids = [roadmap.slots.primary, roadmap.slots.secondary].filter((id) => !!id) as string[];
  const inBook = (id: string) => careers.byUnit.get(id)?.jobs ?? [];
  const onPage = ids.flatMap((id) => (inBook(id).length > 0 ? [] : (pages.get(id)?.jobs ?? [])));
  const book = [...new Set([...(now && !onPage.includes(now) ? [now] : []), ...ids.flatMap(inBook)])];
  return { book, page: [...new Set(onPage)].filter((name) => !book.includes(name)) };
}

function ItemList({ title, sub, empty, items }: { title: string; sub: string; empty: string; items: CareerItem[] }) {
  return (
    <Card>
      <SectionTitle as="h3">{title}</SectionTitle>
      <p className="mb-2 text-caption text-muted">{sub}</p>
      {items.length === 0 && <p className="text-caption text-muted">{empty}</p>}
      <ul>
        {items.map((x) => (
          <li key={x.key} className="flex min-h-[44px] items-center justify-between gap-2 border-b border-line-soft py-1">
            <span className="min-w-0">
              <span className="block text-body text-ink">{x.name}</span>
              <span className="block text-caption text-muted">{x.sub}</span>
            </span>
            {x.mark && (
              <Mark tone="success" icon="check">
                {x.mark}
              </Mark>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** 놓아 본 안이 열리면 그 자리로: 단추는 아래에 있고 안은 위에 생긴다(D-056) */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'start' });

/** 옛 주소(/career): 진로 로드맵의 목표 시트로 넘긴다(RM-1). 기록에 칸을 남기지 않게 바꿔 끼운다 */
export function Career() {
  const router = useRouter();
  const { inScene, go } = useApp();
  useEffect(() => {
    requestGoalSheet();
    if (inScene) go('roadmap');
    else router.replace(pathOf('roadmap'));
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <TabLoading />;
}

const g = ko.roadmapGoal;
const f = ko.roadmapReview.fit;

/**
 * 목표 직무 고르기 + 그 목표의 패키지(로드맵의 목표 시트 안). roadmap은 지금 열어 둔 로드맵이고 목표는 로드맵마다 하나다(roadmap.goalJobId).
 * jobId가 없으면(목표 없음) 고르기 칸만 보인다. 패키지 담기는 그 로드맵에 넣는다(되돌리기는 화면의 되돌리기)
 */
export function GoalPackage({
  roadmap,
  jobId,
  onJob,
  startFit = false,
  onApplied,
}: {
  roadmap: Roadmap;
  jobId: string | null;
  onJob: (id: string) => void;
  /** "목표에 맞춰 놓아 본 안"을 편 채로 연다(RM-2: 진단·목표 머리의 "목표에 맞춰 정리하기") */
  startFit?: boolean;
  /** 받아들인 뒤: 바뀐 학기들 */
  onApplied?: (terms: number[]) => void;
}) {
  const { student, updateRoadmap, showToast, log } = useApp();
  const job = useMemo(() => jobById(jobId), [jobId]);
  const goalName = bookGoalName(jobId);
  const book = goalName !== null;
  const fromPage = useMemo(() => goalName !== null && careerNameSource(goalName, loadTrackCareers(), loadPageCareers()) === 'page', [goalName]);
  const careers = useMemo(() => unitCareers(roadmap, jobId), [roadmap, jobId]);
  const { data, failed } = usePackageData();
  const pkg = useMemo(() => (job && data ? careerPackage(job, student, roadmap, data) : null), [job, student, roadmap, data]);
  const vm = useMemo(() => (pkg ? buildCareerViewModel(pkg) : null), [pkg]);
  const links = useMemo(() => (pkg ? goalLinks(pkg, roadmap) : null), [pkg, roadmap]);
  const [preview, setPreview] = useState(startFit);
  // 목표에 맞춰 놓아 본 안(RM-2): 놓는 규칙은 패키지 담기와 같고, 졸업 시기가 늦어지면 먼저 알린다
  const fit = useMemo(
    () => (preview && pkg && data ? fitGoal(pkg, student, roadmap, data, { cal, profile: calendarProfile(student, cur), today: todayIso(), certPrep: careerGoal.certPrep }, cur) : null),
    [preview, pkg, student, roadmap, data],
  );
  const plan = fit?.plan ?? null;
  const lines = plan ? buildPreview(plan, student, roadmap) : null;
  /** 놓아 본 안의 졸업 연월(졸업 내비와 같은 달력 계산) */
  const degreeDate = (term: number) => {
    const d = graduationCalendar(withCombination(student, roadmap), term).degree;
    return ko.checkPanel.date(d.year, d.month);
  };

  const confirm = () => {
    if (!plan || plan.added === 0 || !job) return;
    updateRoadmap(roadmap.id, () => plan.roadmap);
    log('career_package_add', { job: job.id, n: plan.added });
    showToast(f.applied(plan.added));
    setPreview(false);
    onApplied?.(fit?.terms ?? []);
  };

  return (
    <div className="space-y-4 p-4" data-goal-package>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label={c.jobLabel}
          value={job?.id ?? NO_GOAL}
          onChange={(id) => {
            onJob(id);
            setPreview(false);
          }}
          className="w-full sm:w-auto sm:min-w-72"
        >
          <option value={NO_GOAL}>{g.jobNone}</option>
          {([[careerGoal.bookGroup, careers.book], [careerGoal.pageGroup, careers.page]] as const).map(
            ([label, names]) =>
              names.length > 0 && (
                <optgroup key={label} label={label}>
                  {names.map((name) => (
                    <option key={name} value={bookGoalId(name)}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              ),
          )}
          <optgroup label={careerGoal.jobGroup}>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </optgroup>
        </Select>
        <Tag tone="warn" icon="info">
          {fromPage ? careerGoal.pageBadge : book ? careerGoal.bookBadge : c.badge}
        </Tag>
      </div>
      <p className="text-caption text-muted">{pkg && pkg.fromTracks.length > 0 ? careerGoal.fromTracks(pkg.fromTracks) : book ? careerGoal.bookNote : c.badgeNote}</p>
      {!job && <p className="text-body text-ink">{g.emptyTitle}</p>}
      {job && !data && (failed ? <Note>{g.prepFailed}</Note> : <p className="text-body text-muted">{g.prepLoading}</p>)}
      {job && pkg && vm && links && (
        <>
          <p className="measure text-section text-deep">{links.total === 0 ? careerGoal.lane.prepNone : vm.lead}</p>
          {pkg.combinationError && <Note>{pkg.combinationError}</Note>}

          {/* 목표에 맞춰 놓아 본 안은 맨 위에(졸업 시기가 늦어지면 먼저 알린다) */}
          {preview && lines && plan && (
            <div ref={intoView} className="scroll-mt-4">
            <Card strong>
              <SectionTitle as="h3">{f.title}</SectionTitle>
              {fit && plan.added > 0 && (
                <p role="status" data-goal-fit-verdict className={`mb-2 flex items-start gap-1 text-body font-bold ${fit.delayedTerms > 0 ? 'text-warn' : 'text-ink'}`}>
                  {fit.delayedTerms > 0 ? f.delayed(fit.delayedTerms, degreeDate(fit.after.term)) : f.same}
                </p>
              )}
              <p className="mb-2 text-caption text-muted">{f.sub}</p>
              {lines.empty ? (
                <p className="text-caption text-muted">{c.nothing}</p>
              ) : (
                <ul className="space-y-1">
                  {lines.lines.map((l, i) => (
                    <li key={i} className={`text-body ${l.placed ? 'text-ink' : 'text-muted'}`}>
                      {l.text}
                      {l.notes.map((n) => (
                        <span key={n} className="ml-2 text-caption text-warn">
                          {n}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button disabled={plan.added === 0} onClick={confirm}>
                  {f.accept}
                </Button>
                <Button kind="ghost" onClick={() => setPreview(false)}>
                  {c.cancel}
                </Button>
              </div>
            </Card>
            </div>
          )}

          {links.total > 0 && (
            <Card>
              <SectionTitle as="h3">{g.prepTitle}</SectionTitle>
              <p className="mb-2 text-caption tabular-nums text-muted">
                {g.prep(links.total, links.done, links.planned, links.missing)}
              </p>
              <ul data-goal-prep>
                {links.items.map((x) => (
                  <li key={`${x.kind}:${x.key}`} className="flex min-h-[44px] items-center justify-between gap-2 border-b border-line-soft py-1 last:border-b-0">
                    <span className="min-w-0">
                      <span className="block text-body text-ink">{x.name}</span>
                      <span className="block text-caption text-muted">{g.kindName[x.kind]}</span>
                    </span>
                    {x.state === 'done' ? (
                      <Mark tone="success" icon="check">
                        {g.stateName.done}
                      </Mark>
                    ) : (
                      <span className={`flex-none text-caption font-semibold ${x.state === 'planned' ? 'text-blue' : 'text-muted'}`}>{g.stateName[x.state]}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* 목표를 고르거나 바꾸면 제안: 이 목표에 맞춰 로드맵 정리하기(놓아 본 안을 보고 받아들인다) */}
          {!preview && links.total > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-goal-fit-suggest>
              {links.missing > 0 && <p className="text-body font-semibold text-ink">{f.suggest(links.missing)}</p>}
              <Button icon="plus" kind="secondary" onClick={() => setPreview(true)}>
                {f.button}
              </Button>
            </div>
          )}

          <Section collapsible title={c.careersTitle}>
            <p className="text-caption text-muted">{vm.keywords}</p>
            {vm.careers.map((x) => (
              <div key={x.unitName} className="mt-2">
                <p className="text-caption font-bold text-deep">{x.unitName}</p>
                <p className="text-body text-ink">{x.lines.join(' · ')}</p>
                <a href={x.source} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center text-caption text-blue underline">
                  {c.careersSource}
                </a>
              </div>
            ))}
          </Section>

          <div className="grid gap-4 lg:grid-cols-2">
            <ItemList title={c.coursesTitle} sub={careerGoal.coursesSub} empty={c.coursesEmpty} items={vm.courses} />
            <ItemList title={c.certsTitle} sub={vm.certsSub} empty={vm.certsEmpty} items={vm.certs} />
            <ItemList title={c.programsTitle} sub={c.programsSub} empty={c.programsEmpty} items={[...vm.programs, ...vm.operated]} />
            <Card>
              <SectionTitle as="h3">{c.gradTitle}</SectionTitle>
              <p className="mb-2 text-caption text-muted">{c.gradSub}</p>
              {vm.grad.length === 0 ? (
                <p className="text-caption text-muted">{c.gradEmpty}</p>
              ) : (
                <ul>
                  {vm.grad.map((x) => (
                    <li key={x.key} className="flex min-h-[44px] items-center justify-between border-b border-line-soft text-body">
                      {x.name}
                      <span className="text-caption text-muted">{x.sub}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2">
                <GradLinks units={[student.slots.primary, student.slots.secondary, student.slots.minor]} />
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
