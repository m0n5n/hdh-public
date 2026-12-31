'use client';

// 맞춤 비교과 추천 카드와 졸업 기준(800점)까지 학기별 계획 카드. 값은 viewModel에서만 받는다.
import { useRailFocus } from '@/components/rail';
import { useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { openMajor } from '@/content/openMajor';
import { PointsBars } from '@/components/charts';
import {
  buildActivitiesViewModel,
  buildCertificationsViewModel,
  buildOutsideViewModel,
  buildRecruitingViewModel,
  buildTalentViewModel,
  type ActivitiesViewModel,
} from '@/features/extracurricular/viewModel';
import { cur, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { notYetEnrolled } from '@/features/home/enrolled';
import { termLabel } from '@/lib/engine';
import { addProgramToRoadmap, autoPlanActivities } from '@/lib/roadmap';
import { Bar, Button, Card, Chip, Details, Dot, SectionTitle, StatusPill, Tag } from '@/components/ui';
import { SourceBadge } from '@/components/source';
import { datasetHref } from '@/features/sources/viewModel';
import { Icon } from '@/components/icons';
import { competencyHue } from '@/components/palette';
import { CertPickChip } from '@/features/calendar/components/CertSchedule';
import { operatedNames } from '@/features/extracurricular/operatedViewModel';
import { useOperatedCatalog } from './OperatedLog';
import { FreshBadge } from '@/features/sources/components/FreshBadge';
import { Section } from '@/components/page';
import { PageInfoPortal } from '@/components/pageInfo';

const x = ko.extracurricular;

/** 핵심역량 칩(D-011): 한성인재인증 세 영역 계열 색. 이름을 늘 함께 적는다 */
export function CompetencyChips({ tags }: { tags: { id: string; name: string }[] }) {
  if (tags.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {tags.map((t) => {
        const h = competencyHue(t.id);
        return (
          <span key={t.id} data-competency={t.id} className={`inline-flex min-h-8 items-center gap-1 rounded-chip border px-2 text-caption font-semibold ${h.border} ${h.bg} ${h.text}`}>
            <span aria-hidden className={`h-2 w-2 rounded-full ${h.solid}`} />
            {t.name}
          </span>
        );
      })}
    </span>
  );
}

/** 학생과 대표 로드맵으로 비교과 화면 값을 만든다 */
export function useActivities(): ActivitiesViewModel {
  const { student, representative } = useApp();
  return useMemo(() => buildActivitiesViewModel(student, representative, cur), [student, representative]);
}

export function Recommendations({ vm }: { vm: ActivitiesViewModel }) {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  const add = (id: string, name: string) => {
    const res = addProgramToRoadmap(representative, student, cur, id);
    if (!res.ok) {
      showToast(res.reason === 'no-term' ? x.addFail['no-term'](vm.perTermCap) : x.addFail[res.reason]);
      return;
    }
    updateRoadmap(representative.id, () => res.roadmap);
    log('program_add', { program: id, term: res.term });
    showToast(res.carriedOut > 0 ? x.addedCarry(name, termLabel(res.term), res.carriedOut) : x.added(name, termLabel(res.term)));
  };
  // AC-3 글 규칙: 목록은 3줄까지, 나머지는 "+n"
  const [allRecs, setAllRecs] = useState(false);
  const recs = allRecs ? vm.recommendations : vm.recommendations.slice(0, 3);
  const restRecs = vm.recommendations.length - recs.length;
  return (
    <Section card title={vm.recommendTitle} guide="act-recommend">
      <ol>
        {recs.map((r, i) => (
          <li key={r.id} className="border-b border-line-soft py-2 last:border-b-0">
            <div className="flex items-start gap-2">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-tint text-caption font-bold tabular-nums text-deep">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-body font-bold text-ink">{r.name}</p>
                    <p className="text-caption text-muted">{r.meta}</p>
                    {/* AO-2: 역량 배지는 하나만 보이고 나머지는 "자세히" 안 */}
                    <CompetencyChips tags={r.competencyTags.slice(0, 1)} />
                    {r.competenciesNote && <p className="sr-only">{r.competenciesNote}</p>}
                  </div>
                  {r.inRoadmap ? (
                    <span className="flex-none whitespace-nowrap pt-1">
                      <Tag tone="success">{x.inRoadmap}</Tag>
                    </span>
                  ) : (
                    // U-2: "로드맵에 넣기"가 두 줄로 꺾이지 않게 칩 칸은 줄어들지 않는다
                    <span className="flex-none whitespace-nowrap">
                      <Chip tone="action" onClick={() => add(r.id, r.name)}>
                        {x.add}
                      </Chip>
                    </span>
                  )}
                </div>
                {r.unverified.length > 0 && (
                  <p className="mt-1">
                    <SourceBadge kind="unverified" href={datasetHref('extracurricular')} />
                  </p>
                )}
                {/* 추천 이유와 참여 시작 학기는 기본으로 숨긴다(D-008) */}
                <Details>
                  <CompetencyChips tags={r.competencyTags.slice(1)} />
                  {r.reasons.map((t) => (
                    <p key={t}>· {t}</p>
                  ))}
                  <p>{r.when}</p>
                  {r.department && <p>{x.department(r.department)}</p>}
                  {r.unverified.map((t) => (
                    <p key={t}>
                      {x.unverified.tag}: {t}
                    </p>
                  ))}
                </Details>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {restRecs > 0 && (
        <button type="button" data-rec-more onClick={() => setAllRecs(true)} title={ko.ui.plusMoreAria(restRecs)} className="hdh-press mt-1 inline-flex min-h-[44px] items-center rounded-pill px-3 text-chip font-bold text-blue">
          {ko.ui.plusMore(restRecs)}
          <span className="sr-only"> {ko.ui.plusMoreAria(restRecs)}</span>
        </button>
      )}
    </Section>
  );
}

/** 트랙 관련 자격증: 이름, 다음 접수(또는 공고 전), 신청 사이트 칩 */
export function Certifications() {
  const { student } = useApp();
  const vm = useMemo(() => buildCertificationsViewModel(student, todayIso()), [student]);
  const c = ko.certifications;
  return (
    <Card>
      <SectionTitle className="mb-2">{c.title}</SectionTitle>
      {vm.items.length === 0 ? (
        <p className="text-caption text-muted">{vm.empty}</p>
      ) : (
        <ul className="space-y-2">
          {vm.items.map((it) => (
            <li key={it.id} className="rounded-box border border-line px-4 py-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-body font-bold text-ink">{it.name}</p>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Tag tone={it.next.tone === 'gray' ? 'gray' : it.next.tone}>{it.next.text}</Tag>
                    <Tag tone={it.pointsCheck ? 'gray' : 'blue'}>{it.points}</Tag>
                    {it.needsCheck && <Tag tone="warn">{it.needsCheck}</Tag>}
                  </span>
                </div>
                <span className="flex flex-col items-end gap-1">
                  <Chip tone="action" href={it.applyUrl}>
                    {it.applyLabel} <Icon name="external" size={16} />
                  </Chip>
                  {it.scheduleHint && <span className="text-caption text-muted">{it.scheduleHint}</span>}
                  <CertPickChip certId={it.id} />
                </span>
              </div>
              <Details>
                <p>{c.issuer(it.issuer)}</p>
                <p>{it.listedBy}</p>
                {it.pointsNote && <p>{it.pointsNote}</p>}
                {it.aliases && <p>{it.aliases}</p>}
                <p>
                  {it.checkedAt} ·{' '}
                  <a className="font-semibold text-deep underline" href={it.source.url} target="_blank" rel="noreferrer">
                    {it.source.label}
                  </a>
                </p>
              </Details>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-caption text-ink">
        {vm.claim.text}{' '}
        <a className="font-semibold text-deep underline" href={vm.claim.url} target="_blank" rel="noreferrer">
          {vm.claim.link}
        </a>
      </p>
      <Details className="mt-1">
        <p className="font-semibold">{vm.language.title}</p>
        <p>{vm.language.rule}</p>
        {vm.language.rows.map((r) => (
          <p key={r.name}>
            · {r.name}: {r.levels}
            {r.check ? ` (${c.check})` : ''}
          </p>
        ))}
        <p>{vm.pointsBasis}</p>
      </Details>
      <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
    </Card>
  );
}

/** 스마트자기관리시스템에서 지금 신청할 수 있는 프로그램(마감이 가까운 순) */
export function Recruiting() {
  const vm = useMemo(() => buildRecruitingViewModel(todayIso()), []);
  // 처음 3개만, 나머지는 "더 보기"(D-016 P-5). 기준일 배지·목록 기준 문장은 화면 머리 ⓘ → 기준·출처 시트
  const [all, setAll] = useState(false);
  const items = all ? vm.items : vm.items.slice(0, FIRST_RECRUITS);
  const rail = useRailFocus();
  const { student } = useApp();
  // 입학 전 학생은 지금 모집에 신청할 수 없어 마감을 보이지 않는다
  if (notYetEnrolled(student, todayIso()))
    return (
      <Section card title={vm.title} guide="act-open">
        <p className="text-caption text-muted" data-recruit-later>{openMajor.recruitLater}</p>
      </Section>
    );
  return (
    <Section card title={vm.title} guide="act-open">
      <PageInfoPortal>
        <p className="flex flex-wrap items-center gap-2">
          <FreshBadge kind="recruit" />
          <span>
            {vm.basis}{' '}
            <a className="font-semibold text-deep underline" href={vm.listUrl} target="_blank" rel="noreferrer">
              {vm.listLink}
            </a>
          </span>
        </p>
      </PageInfoPortal>
      {vm.empty ? (
        <p className="text-caption text-muted">{vm.empty}</p>
      ) : (
        // AF-2(휴대폰): 옆으로 넘기는 카드 한 줄
        <ul className="hdh-m-rail" {...rail} data-m-rail="recruiting" data-rail-one>
          {items.map((it) => (
            <li key={it.no} className="border-b border-line-soft py-2 last:border-b-0 max-md:rounded-card max-md:border max-md:border-line max-md:bg-card max-md:p-3 max-md:last:border-b">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-body font-bold text-ink">{it.name}</p>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Tag tone={it.urgent ? 'warn' : 'info'}>{it.deadline}</Tag>
                    {it.certified && <Tag tone="blue">{x.recruiting.certified}</Tag>}
                  </span>
                </div>
                <Chip tone="action" href={it.url}>
                  {x.recruiting.open} <Icon name="external" size={16} />
                </Chip>
              </div>
              <Details>
                <p>{it.meta}</p>
                <CompetencyChips tags={it.competencyTags} />
                <p>{it.run}</p>
              </Details>
            </li>
          ))}
        </ul>
      )}
      {vm.items.length > FIRST_RECRUITS && !all && (
        <Button size="sm" kind="secondary" onClick={() => setAll(true)}>
          {ko.board.showMore(vm.items.length - FIRST_RECRUITS)}
        </Button>
      )}
    </Section>
  );
}

/** 지금 모집 중 처음 보일 개수 */
const FIRST_RECRUITS = 3;

/** 한성인재인증 영역별 비교과 진행과 한성도전장학금 */
export function Talent() {
  const { student } = useApp();
  const operated = useOperatedCatalog();
  const vm = useMemo(() => buildTalentViewModel(student, undefined, operated ? operatedNames(student, operated) : []), [student, operated]);
  const t = x.talent;
  return (
    <Card>
      <SectionTitle className="mb-2" right={<Tag tone="gray">{t.optional}</Tag>}>
        {t.title}
      </SectionTitle>
      <div className="space-y-2">
        {vm.areas.map((a) => (
          <div key={a.id} className="rounded-box border border-line p-2">
            <p className="flex flex-wrap items-baseline justify-between gap-2 text-body">
              {/* U-2: 역량 색은 왼쪽 띠 대신 이름 앞 작은 점(막대도 같은 색) */}
              <b className="inline-flex items-center gap-2">
                <Dot className={competencyHue(a.id).solid} />
                {a.label}
              </b>
              <span className="text-caption tabular-nums text-muted">
                {a.pointsText} · {a.programsText}
              </span>
            </p>
            <div className="mt-1">
              <Bar value={a.points} max={a.pointsNeeded} label={`${a.label} ${a.pointsText}`} hue={competencyHue(a.id)} />
            </div>
            <p className={`mt-1 text-caption ${a.done ? 'font-semibold text-ink' : 'text-muted'}`}>{a.status}</p>
            {a.matched && <p className="text-caption text-muted">{a.matched}</p>}
            <Details>
              <p>{a.designated}</p>
              <p>{a.courses}</p>
            </Details>
          </div>
        ))}
      </div>
      <Details className="mt-1">
        <p>{vm.rule}</p>
        <p>{vm.countNote}</p>
        <p>
          <a className="underline" href={vm.source.url} target="_blank" rel="noreferrer">
            {vm.source.text}
          </a>
        </p>
      </Details>
      <div className="mt-2 rounded-box bg-tint p-2 text-caption text-ink">
        <p className="font-semibold">{vm.scholarship.title}</p>
        <p>{vm.scholarship.text}</p>
        {vm.scholarship.status && <p className="mt-1 text-muted">{vm.scholarship.status}</p>}
      </div>
    </Card>
  );
}

/** 대외활동: 목록은 아직 없고, 공모전·대회와 그 밖의 활동 포인트를 보여 준다 */
export function OutsideActivities() {
  const vm = useMemo(() => buildOutsideViewModel(), []);
  return (
    <Card>
      <SectionTitle className="mb-2">{vm.title}</SectionTitle>
      <p className="text-caption text-muted">{vm.empty}</p>
      <p className="mt-2 text-caption font-semibold text-ink">{vm.contest.title}</p>
      <table className="mt-1 w-full text-caption tabular-nums">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 font-normal" />
            {vm.contest.columns.map((col) => (
              <th key={col} className="py-1 text-right font-normal">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {vm.contest.rows.map((r) => (
            <tr key={r.scope} className="border-t border-line">
              <td className="py-1 pr-2 text-ink">{r.scope}</td>
              {r.points.map((p, i) => (
                <td key={vm.contest.columns[i]} className="py-1 text-right text-ink">
                  {p}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-2 space-y-1 text-caption text-ink">
        {vm.other.map((t) => (
          <li key={t}>· {t}</li>
        ))}
      </ul>
      <p className="mt-2 text-caption text-ink">
        {vm.claim.text}{' '}
        <a className="font-semibold text-deep underline" href={vm.claim.url} target="_blank" rel="noreferrer">
          {vm.claim.link}
        </a>
      </p>
      <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
    </Card>
  );
}


export function PointPlan({ vm }: { vm: ActivitiesViewModel }) {
  const { student, representative, updateRoadmap, showToast, log, go } = useApp();
  const { plan } = vm;
  const run = (mode: 'fill' | 'replace') => {
    updateRoadmap(representative.id, (r) => autoPlanActivities(r, student, cur, mode));
    log('activities_autoplan', { mode });
    showToast(x.filled);
  };
  return (
    <Card>
      <SectionTitle className="mb-2">{plan.title}</SectionTitle>
      <p className="mb-2">
        <Tag tone={plan.tone === 'warn' ? 'warn' : 'info'} icon={plan.tone === 'warn' ? 'alert' : 'info'}>
          {plan.status}
        </Tag>
      </p>
      {/* 학기별 인정 포인트(D-014): 누적 막대 + 이월(화살표)·사라짐(빗금) + 졸업 기준선 */}
      {plan.terms.length > 0 && (
        <figure className="mb-4">
          <figcaption className="text-caption font-bold text-ink">{ko.charts.pointsTitle}</figcaption>
          <p className="mb-2 text-small text-muted">{ko.charts.pointsSub(vm.target)}</p>
          <PointsBars
            target={vm.target}
            targetLabel={ko.charts.pointsTarget(vm.target)}
            lostLabel={ko.charts.pointsLost}
            carryLabel={ko.charts.pointsCarry}
            bars={[
              { key: 'now', label: ko.charts.pointsNow, cumulative: vm.earned, recognized: 0, lost: 0, carriedOut: 0, now: true, aria: ko.charts.pointsAria(ko.charts.pointsNow, vm.earned, 0, 0, 0) },
              ...plan.terms.map((t) => ({ key: String(t.term), label: t.label, cumulative: t.cumulative, recognized: t.recognized, lost: t.lost, carriedOut: t.carriedOut, aria: ko.charts.pointsAria(t.label, t.cumulative, t.recognized, t.lost, t.carriedOut) })),
            ]}
          />
        </figure>
      )}
      <ul className="space-y-2">
        {plan.terms.map((t) => (
          <li key={t.term} className="rounded-box border border-line px-4 py-2">
            <div className="flex items-center gap-2 text-body">
              <b className="w-24 flex-none">{t.label}</b>
              <div className="flex-1">
                <Bar value={t.recognized} max={t.cap} label={`${t.label} 비교과 인정 ${x.termPoints(t.recognized, t.cap)}`} />
              </div>
              <span className="w-20 flex-none text-right text-caption tabular-nums text-muted">{x.termPoints(t.recognized, t.cap)}</span>
            </div>
            {t.notes.length > 0 && (
              <p className="mt-1 flex items-start gap-1 text-caption font-semibold text-ink">
                <Icon name={t.lost > 0 ? 'alert' : 'info'} size={16} className={`mt-1 ${t.lost > 0 ? 'text-danger' : 'text-info'}`} />
                {t.notes.join(' · ')}
              </p>
            )}
            {t.items.length === 0 ? (
              <p className="mt-1 text-caption text-muted">{x.emptyTerm}</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {t.items.map((it, i) => (
                  <li key={`${it.name}-${i}`} className="flex min-h-[44px] items-center gap-2 text-caption">
                    <span className={`min-w-0 flex-1 ${it.programId ? 'text-ink' : 'text-muted'}`}>{it.name}</span>
                    <b className="tabular-nums text-ink">{it.points}점</b>
                    <StatusPill status={it.status} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {/* 큰 버튼은 하나만: 채우기가 먼저, 없으면 다시 짜기. 나머지는 칩 */}
      {plan.action !== null && (
        <div className="mt-4">
          <Button full onClick={() => run(plan.action === 'fill' ? 'fill' : 'replace')}>
            {plan.action === 'fill' ? x.fill : x.replace}
          </Button>
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-x-2">
        {plan.action === 'fill' && (
          <Chip tone="action" onClick={() => run('replace')}>
            {x.replace}
          </Chip>
        )}
        <Chip tone="action" onClick={() => go('roadmap')}>
          {x.editInRoadmap}
        </Chip>
      </div>
      {plan.deadline && (
        <p className="mt-2 flex items-start gap-1 text-caption font-semibold text-ink">
          <Icon name="info" size={16} className="mt-1 text-info" />
          {plan.deadline}
        </p>
      )}
      <Details>
        <p>{x.planSub}</p>
        {plan.action !== null && <p>{x.replaceNote}</p>}
        {vm.notes[0] && <p>{vm.notes[0]}</p>}
      </Details>
    </Card>
  );
}
