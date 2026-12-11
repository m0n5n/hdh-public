'use client';

// 자격증 시험 × 학사일정 충돌 경고(비교과·자격증 화면, 내 학사일정 화면). 판단은 lib/calendar/certs.ts, 문장은 certViewModel이 만든다.
import { useMemo } from 'react';
import { Card, Chip, SectionTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { calendar } from '@/features/consult/useConsult';
import { loadCertCatalog } from '@/lib/certifications';
import { buildCertScheduleView, pickedCerts, type CertScheduleView } from '../certViewModel';
import { calendarActions, useCalendarStore, useCalendarToday } from '../store';
import { FreshBadge } from '@/features/sources/components/FreshBadge';

const c = ko.certSchedule;
const certs = loadCertCatalog();

export function useCertSchedule(): CertScheduleView {
  const { student, representative } = useApp();
  const saved = useCalendarStore();
  const today = useCalendarToday();
  return useMemo(() => {
    const picks = pickedCerts(saved.certPicks, representative, certs);
    return buildCertScheduleView({ student, cur, cal: calendar, certs, picks, today });
  }, [student, representative, saved.certPicks, today]);
}

/** 자격증 카드의 "시험 일정 점검에 넣기" 칩 */
export function CertPickChip({ certId }: { certId: string }) {
  const saved = useCalendarStore();
  const on = saved.certPicks.includes(certId);
  return (
    <Chip on={on} onClick={() => calendarActions.toggleCert(certId)}>
      {on ? c.unpick : c.pick}
    </Chip>
  );
}

const TONE = { warn: 'warn', info: 'info', success: 'success', gray: 'gray' } as const;

export function CertScheduleCard({ className = '' }: { className?: string }) {
  const vm = useCertSchedule();
  return (
    <Card className={className}>
      <SectionTitle right={vm.warnCount > 0 ? <Tag tone="warn" icon="alert">{c.warnCount(vm.warnCount)}</Tag> : undefined}>{vm.title}</SectionTitle>
      <p className="text-caption text-muted">{c.sub}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <FreshBadge kind="cert" />
      </div>
      {vm.empty ? (
        <p className="mt-2 text-caption text-muted">{vm.empty}</p>
      ) : (
        <ul className="mt-2 space-y-4">
          {vm.items.map((it) => (
            <li key={it.certId}>
              <p className="flex flex-wrap items-center gap-2 text-body font-bold text-ink">
                {it.name}
                {it.fromRoadmap && <Tag tone="gray">{c.fromRoadmap}</Tag>}
              </p>
              {it.empty && <p className="text-caption text-muted">{it.empty}</p>}
              <ul className="mt-1 space-y-2">
                {it.sessions.map((s) => (
                  <li key={s.id} className={`rounded-box border px-2 py-2 ${s.warn ? 'border-warn-line bg-warn-bg' : 'border-line bg-card'}`}>
                    <p className="text-caption font-bold text-ink">{s.title}</p>
                    <p className="text-caption tabular-nums text-muted">
                      {s.exam} · {s.apply}
                    </p>
                    <ul className="mt-1 flex flex-wrap gap-1">
                      {s.lines.map((l) => (
                        <li key={l.text}>
                          <Tag tone={TONE[l.tone]} icon={l.tone === 'warn' ? 'alert' : undefined}>
                            {l.text}
                          </Tag>
                        </li>
                      ))}
                    </ul>
                    {s.alternative && (
                      <p className="mt-1 flex items-start gap-1 text-caption text-ink">
                        <Icon name="info" size={16} className="mt-1 text-info" />
                        {s.alternative}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-caption text-muted">
        {vm.calendarNote}
        {vm.calendarSource && (
          <>
            {' · '}
            <a href={vm.calendarSource} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 font-bold text-blue underline underline-offset-4">
              {c.calendarLink}
              <Icon name="external" size={16} />
              <span className="sr-only">{ko.ui.newWindow}</span>
            </a>
          </>
        )}
      </p>
      <p className="text-caption text-muted">{vm.scheduleNote}</p>
    </Card>
  );
}
