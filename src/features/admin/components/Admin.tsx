'use client';

// 관리자 대시보드(센터, D-059): 한눈에 네 칸 → 목표 진로 · 트랙 조합 → 과목별 계획 인원 → 추천 로드맵 올리기 → 사용 빈도와 시점.
// 학생 수는 가상 학생 60명의 로드맵에서 센 것, 사용 기록은 이 브라우저에 쌓인 것만 보인다(AN-4: 지어낸 이용 통계는 없다).
import { useApp } from '@/features/demo/appContext';
import { Button, PageTitle, Tag } from '@/components/ui';
import { AdminConsult, useConsultDays } from '@/features/consult/components/AdminConsult';
import { AdminFeedback, useFeedbackAdmin } from '@/features/feedback/components/AdminFeedback';
import { Section } from '@/components/page';
import { AdminDemand } from './AdminDemand';
import { AdminOverview } from './AdminOverview';
import { AdminRoadmaps } from './AdminRoadmaps';
import { AdminUsage } from './AdminUsage';
import { adminText } from '@/content/admin';
import { resetCenter } from '@/features/shared/center';
import { ko } from '@/content/ko';
import { comeBackTaps, returnRates } from '@/features/home/comeBack';

const u = ko.adminUsage;

export function Admin() {
  const { events, showToast, resetDemo } = useApp();
  const returns = returnRates(events);
  const taps = comeBackTaps(events);
  const cb = ko.comeBack.admin;

  const cannotSave = () => showToast(u.csvFail);
  // AL-4: 기록이 없는 구역은 그리지 않고 맨 아래 한 줄에 이름만 모은다
  const consultDays = useConsultDays();
  const feedback = useFeedbackAdmin();
  const sections: [boolean, string][] = [
    [consultDays.length === 0, ko.consult.adminTitle],
    [feedback.total === 0, ko.feedback.adminTitle],
    [returns.length === 0 && taps.length === 0, cb.title],
  ];
  const empty = sections.filter(([none]) => none).map(([, title]) => title);

  return (
    <div>
      <PageTitle title={adminText.title} sub={adminText.sub} right={<Tag tone="warn">{adminText.virtual}</Tag>} />
      <AdminOverview onFail={cannotSave} />
      <AdminDemand onFail={cannotSave} />
      <AdminRoadmaps />
      <AdminUsage events={events} onFail={cannotSave} />
      <div className="mt-4 space-y-2" data-admin-folds>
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
      </div>
      {empty.length > 0 && (
        <p className="mt-4 text-caption text-muted" data-admin-empty>
          {u.empty(empty)}
        </p>
      )}
      <div className="mt-2">
        <Button size="sm" kind="ghost"
          onClick={() => {
            resetCenter();
            resetDemo();
          }}
        >
          체험 데이터 처음으로
        </Button>
      </div>
      <p className="mt-2 text-caption text-muted" data-admin-usage-note>
        {u.later}
      </p>
    </div>
  );
}
