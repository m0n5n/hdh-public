'use client';

// 관리자 대시보드(센터): 가상 학생 60명의 계획에서 센 과목별 인원과 조합, 이 브라우저에 쌓인 이용 기록만 보인다(AN-4: 지어낸 이용 통계는 뺐다).
import { useApp } from '@/features/demo/appContext';
import { Button, Lead, PageTitle, Tag } from '@/components/ui';
import { AdminConsult, useConsultDays } from '@/features/consult/components/AdminConsult';
import { AdminFeedback, useFeedbackAdmin } from '@/features/feedback/components/AdminFeedback';
import { DUMMY_META } from '@/lib/school/dummyData';
import { Section } from '@/components/page';
import { AdminDemand } from './AdminDemand';
import { AdminDummy } from './AdminDummy';
import { ko } from '@/content/ko';
import { comeBackTaps, returnRates } from '@/features/home/comeBack';

const u = ko.adminUsage;

export function Admin() {
  const { events, showToast, resetDemo } = useApp();
  const returns = returnRates(events);
  const taps = comeBackTaps(events);
  const cb = ko.comeBack.admin;
  const sessionCounts = Object.entries(events.reduce<Record<string, number>>((m, e) => ({ ...m, [e.name]: (m[e.name] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

  const cannotSave = () => showToast(u.csvFail);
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
      <p className="mt-2 text-caption text-muted" data-admin-usage-note>
        {u.later}
      </p>
    </div>
  );
}
