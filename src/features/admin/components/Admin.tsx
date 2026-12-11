'use client';

// 관리자 대시보드(센터): 모아 센 숫자로 사용 현황, 조합 경향, 계획 오류를 보고 우수 로드맵을 올린다.
import { useState } from 'react';
import { loadSharedRoadmaps } from '@/lib/roadmap';
import { ADMIN_COMBOS, ADMIN_DAILY, ADMIN_FEATURES, ADMIN_PROBLEMS, comboText } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { Bar, Button, Card, Lead, Note, PageTitle, Tag } from '@/components/ui';
import { AdminConsult } from '@/features/consult/components/AdminConsult';
import { AdminFeedback } from '@/features/feedback/components/AdminFeedback';
import { AdminDummy } from './AdminDummy';
import { ko } from '@/content/ko';
import { comeBackTaps, returnRates } from '@/features/home/comeBack';

export function Admin() {
  const { events, showToast, resetDemo } = useApp();
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const maxUsers = Math.max(...ADMIN_DAILY.map((d) => d.users));
  const totals = ADMIN_FEATURES.map((f) => ({ ...f, total: ADMIN_DAILY.reduce((s, d) => s + d.byFeature[f.key], 0) }));
  const maxTotal = Math.max(...totals.map((t) => t.total));
  const avgUsers = Math.round(ADMIN_DAILY.reduce((s, d) => s + d.users, 0) / ADMIN_DAILY.length);
  const returns = returnRates(events);
  const taps = comeBackTaps(events);
  const cb = ko.comeBack.admin;
  const sessionCounts = Object.entries(events.reduce<Record<string, number>>((m, e) => ({ ...m, [e.name]: (m[e.name] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

  const exportCsv = () => {
    const rows = [['day', 'users', ...ADMIN_FEATURES.map((f) => f.key)], ...ADMIN_DAILY.map((d) => [d.day, d.users, ...ADMIN_FEATURES.map((f) => d.byFeature[f.key])])];
    try {
      const blob = new Blob(['﻿' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hdh-usage-daily.csv';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      showToast('이 화면에서는 내려받기를 할 수 없어요');
    }
  };

  return (
    <div>
      <PageTitle title="운영 대시보드" sub="학생성공·전공설계센터 · 개인 기록이 아니라 모아 센 숫자만 보여요" right={<Tag tone="warn">가상 데이터</Tag>} />
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          ['하루 평균 사용자', `${avgUsers.toLocaleString()}명`],
          ['만든 로드맵', '3,412개'],
          ['대표 로드맵 정한 학생', '78%'],
          ['공개 로드맵', '214개'],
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
          <div className="mt-2 flex h-40 items-end gap-1" role="img" aria-label="날짜별 사용자 막대그래프">
            {ADMIN_DAILY.map((d, i) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                <div className={`w-full rounded-t-chip ${i >= 9 ? 'bg-blue' : 'bg-blue-soft'}`} style={{ height: `${(d.users / maxUsers) * 130}px` }} title={`${d.day} ${d.users}명`} />
                <span className="text-caption text-muted">{d.day.split('/')[1]}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-caption text-muted">주황: 트랙 선택 주간. 접속이 평소의 1.8배로 몰려요.</p>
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
          <p className="mb-2 text-caption text-muted">파랑: 로드맵으로 시뮬레이션한 학생 · 초록: 트랙 선택에서 고른 학생</p>
          {ADMIN_COMBOS.map((c) => (
            <div key={c.primary + c.secondary} className="mb-2">
              <p className="text-caption font-semibold">
                {c.primary} + {c.secondary}
                <span className="ml-2 text-muted">선택률 {Math.round((c.chosen / c.simulated) * 100)}%</span>
              </p>
              <div className="mt-1 space-y-1">
                <Bar value={c.simulated} max={300} />
                <Bar value={c.chosen} max={300} />
              </div>
            </div>
          ))}
          <Note>기업ㆍ경제분석 + 빅데이터는 286명이 해 봤지만 74명만 골랐어요. 트랙기초 조건이나 수업 부담 때문인지 상담·특강을 검토할 수 있어요.</Note>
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
      <AdminDummy />
      <AdminConsult />
      <AdminFeedback />
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-section text-deep">공개 로드맵 관리</p>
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
      </Card>
      <Card className="mt-4">
        <p className="text-section text-deep">{cb.title}</p>
        <p className="mb-2 text-caption text-muted">{cb.sub}</p>
        {returns.length === 0 ? (
          <p className="text-caption text-muted">{cb.empty}</p>
        ) : (
          <div className="flex flex-wrap gap-2" data-return-rates>
            {returns.map((r) => (
              <Tag key={r.screen}>{cb.rate(r.screen, r.percent, r.days)}</Tag>
            ))}
          </div>
        )}
        <p className="mb-2 mt-4 text-caption font-bold text-muted">{cb.taps}</p>
        {taps.length === 0 ? (
          <p className="text-caption text-muted">{cb.tapsEmpty}</p>
        ) : (
          <div className="flex flex-wrap gap-2" data-come-back-taps>
            {taps.map((t) => (
              <Tag key={t.kind}>{cb.tap(cb.kinds[t.kind], t.count)}</Tag>
            ))}
          </div>
        )}
      </Card>
      <Card className="mt-4">
        <p className="text-section text-deep">이 체험에서 쌓인 사용 기록</p>
        <p className="mb-2 text-caption text-muted">학생 화면에서 누른 것이 이렇게 기록돼요. 실제로는 usage_events 표에 쌓이고, 운영자는 admin_usage_daily()로 모은 값만 봐요.</p>
        {sessionCounts.length === 0 ? (
          <p className="text-caption text-muted">아직 기록이 없어요. 학생으로 들어가 로드맵을 고쳐 보세요.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {sessionCounts.map(([name, n]) => (
              <Tag key={name}>{`${name} ${n}`}</Tag>
            ))}
          </div>
        )}
        <div className="mt-4">
          <Button kind="ghost" onClick={resetDemo}>
            체험 데이터 처음으로
          </Button>
        </div>
      </Card>
      <Lead tag="시스템 활용 방안" detail="1학년 전공탐색 길라잡이 수업에서 조합 3개로 로드맵 만들기 → 11월 트랙 선택 전 상담 자료(포트폴리오) → 학기 초 이번 학기 점검 → 학기 말 센터가 조합 경향과 자주 틀리는 계획을 보고 안내·프로그램을 고쳐요.">
        학생이 쓰는 흔적이 곧 다음 학기 <span className="text-blue">학사 안내의 근거</span>가 돼요
      </Lead>
      <p className="mt-4 text-caption text-muted">통계 숫자는 화면 설명을 위한 가상 값이에요 · 실제로는 admin_usage_daily(), admin_combo_trends() 결과를 그려요</p>
    </div>
  );
}
