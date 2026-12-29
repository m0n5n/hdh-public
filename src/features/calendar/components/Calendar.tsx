'use client';

// 내 학사일정(/calendar)과 이수 현황의 "곧 마감" 카드. 처음에는 앞으로의 일정과 내려받기 단추만 보이고, 나머지는 "더 보기" 한 칸에 접는다.
// 어느 일정이 해당하는지와 남은 날은 lib/calendar, 문장은 viewModel이 만든다.
// 브라우저 푸시 알림은 만들지 않는다(권한 요청 부담). 알림은 화면 안 카드로만 보인다.
import { useId, useMemo, type ReactNode } from 'react';
import { consultTodos } from '@/lib/consult';
import { ko } from '@/content/ko';
import { Button, Card, Chip, FIELD, MobileFold, Note, PageTitle, SectionTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { studentOf, useConsultStore } from '@/features/consult/store';
import { calendar, useAsk } from '@/features/consult/useConsult';
import { loadExCatalog } from '@/lib/extracurricular';
import { buildCalendarViewModel, calendarFile, myRecruits, recruitIcsItems, type CalendarItemView, type MineLink } from '../viewModel';
import { calendarActions, useCalendarStore, useCalendarToday } from '../store';
import { CertScheduleCard, useCertSchedule } from './CertSchedule';
import { FreshBadge } from '@/features/sources/components/FreshBadge';

const exCatalog = loadExCatalog();

function useCalendarVm() {
  const { student, representative, studentId } = useApp();
  const today = useCalendarToday();
  const saved = useConsultStore();
  const notes = studentOf(saved, studentId).notes;
  const vm = useMemo(
    () => buildCalendarViewModel({ student, cur, cal: calendar, today, roadmap: representative, consultTodos: consultTodos(notes, today) }),
    [student, representative, notes, today],
  );
  const recruits = useMemo(() => recruitIcsItems(myRecruits(student, cur, exCatalog, today)), [student, today]);
  return { vm, today, recruits };
}

/** 휴대폰 캘린더에 넣기(V-3): 아이폰·안드로이드 한 줄씩. 웹 푸시는 서버 키가 필요해 넣지 않는다(docs/web-push.md) */
function PhoneCalendarGuide({ className = '' }: { className?: string }) {
  const c = ko.calendar;
  return (
    <section aria-label={c.phoneTitle} className={className} data-phone-guide>
      <h3 className="text-caption font-bold text-deep">{c.phoneTitle}</h3>
      <ul className="mt-1 space-y-1 text-caption text-ink">
        {c.phone.map((p) => (
          <li key={p.os}>
            <span className="font-bold">{p.os}</span> {p.how}
          </li>
        ))}
      </ul>
    </section>
  );
}

function MineButton({ mine }: { mine: MineLink }) {
  const { go } = useApp();
  const ask = useAsk();
  return (
    <Chip tone="action" onClick={() => (mine.to === 'consult' && mine.topic ? ask(mine.topic) : go(mine.to))}>
      {mine.cta}
      <Icon name="chevron-right" size={16} />
    </Chip>
  );
}

function SoonCard({ item }: { item: CalendarItemView }) {
  const c = ko.calendar;
  return (
    <Card strong={item.urgent}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-section text-deep">{item.title}</p>
        <Tag tone={item.urgent ? 'warn' : 'blue'} icon="calendar">
          {item.left}
        </Tag>
      </div>
      <p className="text-caption tabular-nums text-muted">{item.period}</p>
      <p className="mt-2 text-caption font-bold text-muted">{c.mineLabel}</p>
      <p className="text-body text-ink">{item.mine.text}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        <MineButton mine={item.mine} />
        <Chip href={item.source}>
          {c.cta.source}
          <Icon name="external" size={16} />
        </Chip>
      </div>
    </Card>
  );
}

/** 이수 현황·할 일 위의 "곧 마감" 카드(D-7부터). 해당 일정이 없으면 그리지 않는다 */
export function SoonDeadlines({ className = '' }: { className?: string }) {
  const { vm } = useCalendarVm();
  const headingId = useId();
  const { go } = useApp();
  const c = ko.calendar;
  if (vm.soon.length === 0) return null;
  return (
    <section className={className} aria-labelledby={headingId}>
      <SectionTitle
        className="mb-2"
        right={
          <Chip tone="action" onClick={() => go('calendar')}>
            {c.soonAll}
            <Icon name="chevron-right" size={16} />
          </Chip>
        }
      >
        <span id={headingId}>{c.soonTitle}</span>
      </SectionTitle>
      <div className="grid gap-2 lg:grid-cols-3">
        {vm.soon.map((s) => (
          <SoonCard key={s.id} item={s} />
        ))}
      </div>
      <p className="mt-1 text-caption text-muted">
        {c.changeable}
        {vm.source && (
          <>
            {' · '}
            <a href={vm.source} target="_blank" rel="noopener noreferrer" className="font-bold text-blue underline underline-offset-4">
              {c.sourceLink}
              <span className="sr-only">{ko.ui.newWindow}</span>
            </a>
          </>
        )}
      </p>
    </section>
  );
}

function download(text: string, name: string) {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-[48px] cursor-pointer items-start gap-2 py-1">
      <input id={id} type="checkbox" checked={checked} onChange={onChange} className="mt-1 h-5 w-5 flex-none accent-[var(--color-blue)]" />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

export function CalendarScreen() {
  const { vm, today, recruits } = useCalendarVm();
  const { log } = useApp();
  const saved = useCalendarStore();
  const c = ko.calendar;
  const excluded = new Set(saved.excluded);
  const certs = useCertSchedule();
  const allIds = [...vm.items.map((i) => i.id), ...vm.consult.map((x) => x.id), ...certs.ics.map((x) => x.id), ...recruits.map((x) => x.id)];
  const selected = new Set(allIds.filter((id) => !excluded.has(id)));
  // 접힌 칸의 자격증·비교과 일정도 파일에 들어간다. 몇 개인지 단추 아래에 말한다
  const folded = [...certs.ics, ...recruits].filter((x) => selected.has(x.id)).length;
  const months = vm.items.reduce<{ month: string; items: CalendarItemView[] }[]>((acc, it) => {
    const last = acc[acc.length - 1];
    if (last && last.month === it.month) last.items.push(it);
    else acc.push({ month: it.month, items: [it] });
    return acc;
  }, []);
  const exportIcs = () => {
    const file = calendarFile(vm, selected, today, certs.ics, recruits);
    if (file.count === 0) return;
    download(file.text, c.fileName);
    log('calendar_export', { count: file.count, alarms: file.alarms });
  };
  return (
    <div className="lg:max-w-[760px]">
      <PageTitle title={c.title} sub={c.sub} />
      <div className="mb-3 flex flex-wrap gap-2">
        <FreshBadge kind="calendar" />
      </div>

      <SectionTitle className="mb-2">{c.listTitle}</SectionTitle>
      {months.length === 0 && <Note tone="info">{c.listEmpty}</Note>}
      <div className="space-y-4">
        {months.map((m) => (
          <section key={m.month}>
            <h3 className="text-caption font-bold text-muted">{m.month}</h3>
            <ul className="mt-1 divide-y divide-line rounded-card border border-edge bg-raised px-4">
              {m.items.map((it) => (
                <li key={it.id}>
                  <Check id={`cal-${it.id}`} checked={selected.has(it.id)} onChange={() => calendarActions.toggle(it.id)}>
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span className="text-body font-bold text-ink">{it.title}</span>
                      {it.info ? <Tag tone="gray">{c.info}</Tag> : it.ongoing ? <Tag tone="warn">{c.ongoing}</Tag> : null}
                    </span>
                    <span className="block text-caption tabular-nums text-muted">
                      {it.period}
                      {!it.info && ` · ${it.left}`}
                    </span>
                    <span className="block text-caption text-ink">{it.mine.text}</span>
                  </Check>
                  <div className="-mt-1 mb-2 flex flex-wrap gap-1 pl-7">
                    <MineButton mine={it.mine} />
                    <Chip href={it.source}>
                      {c.cta.source}
                      <Icon name="external" size={16} />
                    </Chip>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {vm.consult.length > 0 && (
        <section aria-label={c.consultTitle} className="mt-6">
          <SectionTitle className="mb-2">{c.consultTitle}</SectionTitle>
          <ul className="divide-y divide-line rounded-card border border-edge bg-raised px-4">
            {vm.consult.map((x) => (
              <li key={x.id}>
                <Check id={`cal-${x.id}`} checked={selected.has(x.id)} onChange={() => calendarActions.toggle(x.id)}>
                  <span className="block text-body font-bold text-ink">{x.title}</span>
                  <span className="block text-caption tabular-nums text-muted">
                    {x.period} · {x.left}
                  </span>
                </Check>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6" data-calendar-export>
        <Button full icon="download" disabled={selected.size === 0} onClick={exportIcs}>
          {selected.size === 0 ? c.exportNone : c.exportButton(selected.size)}
        </Button>
        {folded > 0 && <p className="mt-1 text-caption text-muted">{c.exportFolded(folded)}</p>}
      </div>

      <MobileFold always title={c.moreTitle} summary={c.moreSub} className="mt-4" data-calendar-more="">
        <div className="space-y-6">
          <section>
            <SectionTitle className="mb-2">{c.recruitTitle}</SectionTitle>
            <p className="mb-2 text-caption text-muted">{c.recruitSub}</p>
            {recruits.length === 0 ? (
              <p className="text-caption text-muted">{c.recruitEmpty}</p>
            ) : (
              <ul className="divide-y divide-line rounded-card border border-edge bg-raised px-4">
                {recruits.map((x) => (
                  <li key={x.id}>
                    <Check id={`cal-${x.id}`} checked={selected.has(x.id)} onChange={() => calendarActions.toggle(x.id)}>
                      <span className="block text-body font-bold text-ink">{x.title}</span>
                      <span className="block text-caption tabular-nums text-muted">{ko.calendar.period(x.start, x.end)}</span>
                    </Check>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <SectionTitle className="mb-2">{ko.certSchedule.icsTitle}</SectionTitle>
            <CertScheduleCard className="mb-2" />
            {certs.ics.length === 0 ? (
              <p className="text-caption text-muted">{certs.empty ?? ko.certSchedule.icsEmpty}</p>
            ) : (
              <ul className="divide-y divide-line rounded-card border border-edge bg-raised px-4">
                {certs.ics.map((x) => (
                  <li key={x.id}>
                    <Check id={`cal-${x.id}`} checked={selected.has(x.id)} onChange={() => calendarActions.toggle(x.id)}>
                      <span className="block text-body font-bold text-ink">{x.title}</span>
                      <span className="block text-caption tabular-nums text-muted">{ko.calendar.period(x.start, x.end)}</span>
                    </Check>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <SectionTitle className="mb-2">{c.exportTitle}</SectionTitle>
            <div className="flex flex-wrap gap-1">
              <Chip onClick={() => calendarActions.setExcluded([])}>{c.selectAll}</Chip>
              <Chip onClick={() => calendarActions.setExcluded(allIds)}>{c.selectNone}</Chip>
            </div>
            <PhoneCalendarGuide className="mt-2" />
            <p className="mt-2 text-caption text-ink">{c.exportHow}</p>
            <p className="mt-1 text-caption text-muted">{c.alarmNote}</p>
            <p className="mt-1 text-caption text-muted">{c.noPush}</p>
          </section>
          <Card>
            <label htmlFor="demo-today" className="text-caption font-bold text-muted">
              {c.demoDate}
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <input id="demo-today" type="date" value={today} onChange={(e) => calendarActions.setDemoToday(e.target.value || null)} className={FIELD} />
              {saved.demoToday && (
                <Button size="sm" kind="secondary" onClick={() => calendarActions.setDemoToday(null)}>
                  {c.demoDateReset}
                </Button>
              )}
            </div>
            <p className="mt-1 text-caption text-muted">{c.demoDateHelp}</p>
          </Card>
        </div>
      </MobileFold>

      <p className="mt-4 text-caption text-muted">
        {vm.basis} · {c.changeable}
        {vm.source && (
          <>
            {' · '}
            <a href={vm.source} target="_blank" rel="noopener noreferrer" className="font-bold text-blue underline underline-offset-4">
              {c.sourceLink}
              <span className="sr-only">{ko.ui.newWindow}</span>
            </a>
          </>
        )}
      </p>
    </div>
  );
}
