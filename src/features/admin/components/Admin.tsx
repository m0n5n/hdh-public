'use client';

// 관리자 대시보드(센터): 모아 센 숫자로 사용 현황, 조합 경향, 계획 오류를 보고 우수 로드맵을 올린다.
import { useState } from 'react';
import { loadSharedRoadmaps } from '@/lib/roadmap';
import { ADMIN_COMBOS, ADMIN_DAILY, ADMIN_FEATURES, ADMIN_PROBLEMS, ADMIN_TOTALS, comboText } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { Bar, Button, Card, Lead, Note, PageTitle, Tag } from '@/components/ui';
import { AdminConsult, useConsultDays } from '@/features/consult/components/AdminConsult';
import { AdminFeedback, useFeedbackAdmin } from '@/features/feedback/components/AdminFeedback';
import { buildDailyView, comboNote } from '@/features/admin/usageView';
import { CATEGORY } from '@/components/palette';
import { DUMMY_META } from '@/lib/school/dummyData';
import { Section } from '@/components/page';
import { saveCsv } from '../csv';
import { AdminDemand } from './AdminDemand';
import { AdminDummy } from './AdminDummy';
import { ko } from '@/content/ko';
import { comeBackTaps, returnRates } from '@/features/home/comeBack';

const u = ko.adminUsage;

/** 막대 색의 뜻: 색 점 + 글자(색만으로 나누지 않는다) */
function Legend({ items }: { items: { label: string; className: string }[] }) {
  return (
    <ul className="my-2 flex flex-wrap gap-4 text-caption text-ink">
      {items.map((x) => (
        <li key={x.label} className="flex items-center gap-2">
          <span aria-hidden className={`h-3 w-3 rounded-full ${x.className}`} />
          {x.label}
        </li>
      ))}
    </ul>
  );
}

export function Admin() {
  const { events, showToast, resetDemo } = useApp();
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const daily = buildDailyView(ADMIN_DAILY);
  const totals = ADMIN_FEATURES.map((f) => ({ ...f, total: ADMIN_DAILY.reduce((s, d) => s + d.byFeature[f.key], 0) }));
  const maxTotal = Math.max(...totals.map((t) => t.total));
  const maxCombo = Math.max(...ADMIN_COMBOS.map((c) => c.simulated));
  const note = comboNote(ADMIN_COMBOS);
  const returns = returnRates(events);
  const taps = comeBackTaps(events);
  const cb = ko.comeBack.admin;
  const sessionCounts = Object.entries(events.reduce<Record<string, number>>((m, e) => ({ ...m, [e.name]: (m[e.name] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

  const cannotSave = () => showToast(u.csvFail);
  const exportCsv = () => {
    const rows = [['day', 'users', ...ADMIN_FEATURES.map((f) => f.key)], ...ADMIN_DAILY.map((d) => [d.day, d.users, ...ADMIN_FEATURES.map((f) => d.byFeature[f.key])])];
    if (!saveCsv('hdh-usage-daily.csv', rows.map((r) => r.join(',')).join('\n'))) cannotSave();
  };
  // AL-4: 기록이 없는 구역은 그리지 않고 맨 아래 한 줄에 이름만 모은다
  const consultDays = useConsultDays();
  const feedback = useFeedbackAdmin();
  const sections: [boolean, string][] = [
    [consultDays.length === 0, ko.consult.adminTitle],
    [feedback.total === 0, ko.feedback.adminTitle],
    [returns.length === 0 && taps.length === 0, cb.title],
    [sessionCounts.length === 0, u.session],
  ];
  const empty = sections.filter(([none]) => none).map(([, title]) => title);

  return (
    <div>
      <PageTitle title="운영 대시보드" sub="학생성공·전공설계센터 · 개인 기록이 아니라 모아 센 숫자만 보여요" right={<Tag tone="warn">가상 데이터</Tag>} />
      <AdminDemand onFail={cannotSave} />
      <div className="space-y-2" data-admin-folds>
      <Section collapsible compact title={u.usage} summary={u.usageSummary(daily.average)}>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          ['하루 평균 사용자', `${daily.average.toLocaleString()}명`],
          ['만든 로드맵', `${ADMIN_TOTALS.roadmaps.toLocaleString()}개`],
          ['대표 로드맵 정한 학생', `${ADMIN_TOTALS.representativePercent}%`],
          ['공개 로드맵', `${ADMIN_TOTALS.published}개`],
        ].map(([k, v]) => (
          <Card key={k}>
            <p className="text-caption text-muted">{k}</p>
            <p className="text-title text-deep">{v}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <p className="text-section text-deep">날짜별 사용자(최근 14일)</p>
            <Button kind="ghost" onClick={exportCsv}>
              CSV 내려받기
            </Button>
          </div>
          <div className="mt-2 flex h-40 items-end gap-1" role="img" aria-label="날짜별 사용자 막대그래프" data-admin-days>
            {daily.bars.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={d.title}>
                <div className={`w-full rounded-t-chip ${d.peak ? CATEGORY.orange.solid : 'bg-blue-soft'}`} style={{ height: `${d.percent * 1.3}px` }} />
                <span className={`text-caption ${d.peak ? 'font-bold text-ink' : 'text-muted'}`}>{d.day}</span>
              </div>
            ))}
          </div>
          <Legend items={[{ label: u.normal, className: 'bg-blue-soft' }, { label: u.peak, className: CATEGORY.orange.solid }]} />
          <p className="text-caption text-muted">{daily.caption}</p>
        </Card>
        <Card>
          <p className="mb-2 text-section text-deep">기능별 사용 횟수(14일 합계)</p>
          {totals.map((t) => (
            <div key={t.key} className="flex min-h-[44px] items-center gap-4 text-caption">
              <span className="w-32">{t.label}</span>
              <div className="flex-1">
                <Bar value={t.total} max={maxTotal} />
              </div>
              <b className="w-14 text-right">{t.total.toLocaleString()}</b>
            </div>
          ))}
        </Card>
        <Card>
          <p className="mb-1 text-section text-deep">해 본 조합 vs 실제로 고른 조합</p>
          <Legend items={[{ label: u.simulated, className: 'bg-blue' }, { label: u.chosen, className: CATEGORY.green.solid }]} />
          {ADMIN_COMBOS.map((c) => (
            <div key={c.primary + c.secondary} className="mb-2">
              <p className="text-caption font-semibold">
                {c.primary} + {c.secondary}
                <span className="ml-2 text-muted">선택률 {Math.round((c.chosen / c.simulated) * 100)}%</span>
              </p>
              <div className="mt-1 space-y-1">
                {[
                  { label: u.simulated, value: c.simulated, hue: undefined },
                  { label: u.chosen, value: c.chosen, hue: CATEGORY.green },
                ].map((x) => (
                  <div key={x.label} className="flex items-center gap-2 text-caption">
                    <span className="w-20 text-muted">{x.label}</span>
                    <div className="flex-1">
                      <Bar value={x.value} max={maxCombo} label={x.label} hue={x.hue} />
                    </div>
                    <b className="w-12 text-right tabular-nums">{u.people(x.value)}</b>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {note && <Note>{note}</Note>}
        </Card>
        <Card>
          <p className="mb-2 text-section text-deep">학생들이 자주 틀리는 계획</p>
          {ADMIN_PROBLEMS.map((p) => (
            <div key={p.kind} className="flex min-h-[44px] items-center gap-4 text-caption">
              <span className="w-40">{p.label}</span>
              <div className="flex-1">
                <Bar value={p.count} max={ADMIN_PROBLEMS[0].count} />
              </div>
              <b className="w-12 text-right">{p.count.toLocaleString()}</b>
            </div>
          ))}
          <p className="mt-2 text-caption text-muted">“열리지 않는 학기에 넣음”이 가장 많아요. 수강신청 안내에 학기별 개설 표를 더 크게 넣는 근거가 돼요.</p>
        </Card>
      </div>
      </Section>
      <Section collapsible compact title={ko.adminDummy.title(DUMMY_META.count)}>
        <AdminDummy />
      </Section>
      {consultDays.length > 0 && (
        <Section collapsible compact title={ko.consult.adminTitle}>
          <AdminConsult days={consultDays} />
        </Section>
      )}
      {feedback.total > 0 && (
        <Section collapsible compact title={ko.feedback.adminTitle}>
          <AdminFeedback view={feedback} />
        </Section>
      )}
      <Section collapsible compact title={u.shared} summary={u.sharedCount(loadSharedRoadmaps().length)}>
        <div>
          <Button kind="secondary" icon="plus" onClick={() => showToast('졸업 동문 동의서와 로드맵을 올리는 화면이 열려요(운영자 전용)')}>
            졸업 동문·학과 추천 로드맵 올리기
          </Button>
        </div>
        <ul className="mt-2 divide-y divide-tint">
          {loadSharedRoadmaps().map((r) => (
            <li key={r.id} className="flex min-h-[56px] flex-wrap items-center gap-2 py-2">
              <Tag tone={r.origin.type === 'alumni' ? 'strong' : r.origin.type === 'recommended' ? 'blue' : 'gray'}>{{ alumni: '졸업 동문', recommended: '학과 추천', student: '재학생', self: '' }[r.origin.type]}</Tag>
              <span className="min-w-0 flex-1 basis-48 text-body">
                {r.title}
                <span className="block text-caption text-muted">
                  {comboText(r)} · 가져감 {r.stats.imports}
                </span>
              </span>
              <Button kind="ghost" onClick={() => setHidden((h) => ({ ...h, [r.id]: !h[r.id] }))}>
                {hidden[r.id] ? '다시 보이기' : '숨기기'}
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {(returns.length > 0 || taps.length > 0) && (
        <Section collapsible compact title={cb.title}>
          <p className="mb-2 text-caption text-muted">{cb.sub}</p>
          {returns.length > 0 && (
            <div className="flex flex-wrap gap-2" data-return-rates>
              {returns.map((r) => (
                <Tag key={r.screen}>{cb.rate(r.screen, r.percent, r.days)}</Tag>
              ))}
            </div>
          )}
          {taps.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-caption font-bold text-muted">{cb.taps}</p>
              <div className="flex flex-wrap gap-2" data-come-back-taps>
                {taps.map((t) => (
                  <Tag key={t.kind}>{cb.tap(cb.kinds[t.kind], t.count)}</Tag>
                ))}
              </div>
            </>
          )}
        </Section>
      )}
      {sessionCounts.length > 0 && (
        <Section collapsible compact title={u.session}>
          <p className="mb-2 text-caption text-muted">학생 화면에서 누른 것이 이렇게 기록돼요. 실제로는 usage_events 표에 쌓이고, 운영자는 admin_usage_daily()로 모은 값만 봐요.</p>
          <div className="flex flex-wrap gap-2">
            {sessionCounts.map(([name, n]) => (
              <Tag key={name}>{`${name} ${n}`}</Tag>
            ))}
          </div>
        </Section>
      )}
      <Section collapsible compact title={u.howUsed}>
      <Lead tag="시스템 활용 방안" detail="1학년 전공탐색 길라잡이 수업에서 조합 3개로 로드맵 만들기 → 11월 트랙 선택 전 상담 자료(포트폴리오) → 학기 초 이번 학기 점검 → 학기 말 센터가 조합 경향과 자주 틀리는 계획을 보고 안내·프로그램을 고쳐요.">
        학생이 쓰는 흔적이 곧 다음 학기 <span className="text-blue">학사 안내의 근거</span>가 돼요
      </Lead>
      </Section>
      </div>
      {empty.length > 0 && (
        <p className="mt-4 text-caption text-muted" data-admin-empty>
          {u.empty(empty)}
        </p>
      )}
      <div className="mt-2">
        <Button size="sm" kind="ghost" onClick={resetDemo}>
          체험 데이터 처음으로
        </Button>
      </div>
      <p className="mt-2 text-caption text-muted">통계 숫자는 화면 설명을 위한 가상 값이에요 · 실제로는 admin_usage_daily(), admin_combo_trends() 결과를 그려요</p>
    </div>
  );
}
