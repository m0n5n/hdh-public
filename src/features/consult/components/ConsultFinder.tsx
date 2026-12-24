'use client';

// "누구에게 물어보지?" 상담 길찾기: 주제 카드를 고르면 창구·방법·근거, 지금 신청할 수 있는 상담 프로그램, 가까운 신청 기간.
// 모든 주제를 같은 모양·같은 무게로 보인다(마음·심리도 다른 주제와 똑같이, 판단하는 말 없이 안내만).
import { PageInfoPortal } from '@/components/pageInfo';
import { useEffect, useMemo, useState } from 'react';
import { guideFor, TOPIC_IDS, type TopicId } from '@/lib/consult';
import { ko } from '@/content/ko';
import { Button, Card, Chip, IconBadge, Note, PageTitle, SectionTitle, SURFACE } from '@/components/ui';
import { SourceBadge } from '@/components/source';
import { datasetHref } from '@/features/sources/viewModel';
import { Icon, type IconName } from '@/components/icons';
import { todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { buildFinderViewModel } from '../viewModel';
import { calendar, consultData, usePrepare } from '../useConsult';
import { consultActions, useConsultStore } from '../store';

/** 주제 카드의 아이콘 배지(D-013). 모든 주제를 같은 색·같은 크기로 둔다 */
const TOPIC_ICON: Record<TopicId, IconName> = {
  'course-plan': 'list',
  category: 'credits',
  track: 'swap',
  multi: 'plus',
  transfer: 'swap',
  registration: 'calendar',
  graduation: 'award',
  design: 'compass',
  study: 'portfolio',
  career: 'target',
  mind: 'community',
  writing: 'portfolio',
  extracurricular: 'star',
  exchange: 'compass',
  internship: 'target',
  leave: 'calendar',
  international: 'community',
};

/** 먼저 보이는 고민 여섯(AN-4). 나머지는 "다른 고민"을 눌러 편다 */
const COMMON: readonly TopicId[] = ['course-plan', 'track', 'registration', 'graduation', 'career', 'leave'];
const REST = TOPIC_IDS.filter((t) => !COMMON.includes(t));
/** 해외 프로그램 화면을 내리고(AN-4) 학교 공식 안내로 보낸다(국제교류지원팀, src/data/overseas/programs.json _source) */
const OVERSEAS_URL = 'https://hansung.ac.kr/international/4483/subview.do';

export function ConsultFinder() {
  const { log, role, go } = useApp();
  const { focusTopic } = useConsultStore();
  const topic: TopicId | null = focusTopic;
  const [more, setMore] = useState(false);
  // 다른 화면에서 고른 고민이 접힌 목록에 있으면 펴서 보인다
  const all = more || (topic !== null && !COMMON.includes(topic));
  const today = todayIso();
  const vm = useMemo(() => (topic ? buildFinderViewModel(consultData, guideFor(consultData, calendar, topic, today)) : null), [topic, today]);
  const prepare = usePrepare();
  const c = ko.consult;
  useEffect(() => {
    if (topic) document.getElementById('consult-guide')?.scrollIntoView({ block: 'nearest' });
  }, [topic]);
  const pick = (t: TopicId) => {
    consultActions.focus(t);
    log('consult_topic_view', { topic: t });
    // AF-2(휴대폰): 고르면 아래 안내 카드로 옮겨 간다(목록이 길어 고른 결과가 화면 밖에 열리므로)
    if (window.matchMedia?.('(max-width: 767.98px)').matches) requestAnimationFrame(() => document.getElementById('consult-guide')?.scrollIntoView({ block: 'start' }));
  };
  return (
    <div>
      <PageTitle title={c.finderTitle} sub={c.finderSub} />
      <SectionTitle className="mb-2">{c.finderPick}</SectionTitle>
      {/* D-016 P-5: 고민 카드 12장 → 면 하나 안의 한 줄 목록(아이콘·이름·언제). 고른 줄은 옅은 파랑 */}
      {/* AF-2(휴대폰): 큰 단추 두 칸(아이콘 위, 이름 아래) */}
      <ul className={`grid grid-cols-2 gap-1 rounded-card p-2 sm:gap-x-4 lg:grid-cols-3 ${SURFACE[1]}`} data-guide="consult-topics">
        {(all ? [...COMMON, ...REST] : COMMON).map((t) => {
          const d = consultData.desks.get(t)!;
          const on = t === topic;
          return (
            <li key={t} data-list-row>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => pick(t)}
                title={d.when}
                className={`hdh-press flex min-h-[56px] w-full items-center gap-2 rounded-box border px-2 py-2 text-left ${on ? 'border-blue bg-tint' : 'border-transparent'}`}
              >
                <IconBadge icon={TOPIC_ICON[t]} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-bold text-ink">{d.title}</span>
                  <span className="sr-only">{d.when}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!all && (
        <button type="button" onClick={() => setMore(true)} className="hdh-press mt-1 inline-flex min-h-[44px] items-center gap-1 px-2 text-caption font-bold text-ink" data-topic-more>
          {c.finderMore(REST.length)}
          <Icon name="chevron-down" size={16} />
        </button>
      )}
      {vm && (
        <div id="consult-guide" className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card strong>
            <SectionTitle>{vm.title}</SectionTitle>
            <p className="text-caption text-muted">{vm.when}</p>
            <p className="mt-4 text-caption font-bold text-muted">{c.desk}</p>
            <p className={`text-section ${vm.deskKnown ? 'text-deep' : 'text-muted'}`}>{vm.desk}</p>
            <p className="mt-4 text-caption font-bold text-muted">{c.how}</p>
            <p className="text-body text-ink">{vm.how}</p>
            {vm.mind && <p className="mt-2 text-body text-ink">{c.mindNote}</p>}
            <p className="mt-4 text-caption font-bold text-muted">{c.sources}</p>
            <ul className="mt-1 flex flex-wrap gap-1">
              {vm.sources.map((s) =>
                s.href ? (
                  <li key={s.text}>
                    <Chip href={s.href}>
                      {s.text}
                      <Icon name="external" size={16} />
                    </Chip>
                  </li>
                ) : (
                  <li key={s.text} className="text-caption text-muted">
                    {s.text}
                  </li>
                ),
              )}
            </ul>
            {vm.unverified.length > 0 && (
              <div className="mt-4">
                <Note title={c.unverifiedTitle} tone="info">
                  {vm.unverified.map((u) => (
                    <p key={u}>{u}</p>
                  ))}
                </Note>
              </div>
            )}
          </Card>
          <div className="space-y-4">
            <Card>
              <SectionTitle>{c.programsTitle}</SectionTitle>
              {vm.programs.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {vm.programs.map((p) => (
                    <li key={p.url} className="rounded-box bg-tint2 p-2">
                      <p className="text-body font-bold text-ink">{p.name}</p>
                      <p className="text-caption text-muted">
                        {p.department} · {p.when}
                      </p>
                      <Chip href={p.url} tone="action">
                        {c.programApply}
                        <Icon name="external" size={16} />
                      </Chip>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-body text-ink">{vm.programNote}</p>
              )}
              <PageInfoPortal><p>{c.programsBasis(consultData.collectedAt)}</p></PageInfoPortal>
            </Card>
            <Card>
              <SectionTitle>{c.periodsTitle}</SectionTitle>
              {vm.periods.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {vm.periods.map((p) => (
                    <li key={p} className="text-body text-ink">
                      {p}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-body text-muted">{c.periodNone}</p>
              )}
            </Card>
            {role === 'student' && (
              <Button full icon="list" onClick={() => prepare(null)}>
                {c.makeCard}
              </Button>
            )}
          </div>
        </div>
      )}
      {role === 'student' && (
        <button type="button" data-ask-community onClick={() => go('community')} className={`hdh-press mt-4 flex min-h-[64px] w-full items-center gap-3 rounded-card p-4 text-left ${SURFACE[1]}`}>
          <IconBadge icon="community" size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block text-body font-bold text-ink">{ko.community.askTitle}</span>
            <span className="block text-caption text-muted">{ko.community.askSub}</span>
          </span>
          <Icon name="chevron-right" size={16} className="flex-none text-muted" />
        </button>
      )}
      <a href={OVERSEAS_URL} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-[44px] items-center gap-1 px-2 text-caption font-bold text-ink underline-offset-4 hover:underline" data-overseas-link>
        {c.overseasLink}
        <Icon name="external" size={16} />
      </a>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-caption text-muted">
        <SourceBadge kind="school" date={consultData.checkedAt} href={datasetHref('consult')} />
        <span className="min-w-0">{c.finderBasisShort(consultData.checkedAt)}</span>
        <PageInfoPortal><p>{c.finderBasis(consultData.checkedAt)}</p></PageInfoPortal>
      </p>
    </div>
  );
}
