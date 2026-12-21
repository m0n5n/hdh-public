'use client';

// 학업 데이터 입력, 로그인(첫 화면 /는 T-2에서 features/landing으로 옮겼다)
import { GRADE_LABEL, schoolData, STUDENT_ORDER, STUDENTS, useApp } from '@/features/demo/state';
import { Button, PageTitle, Row, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { CATEGORY_HUES } from '@/lib/curriculum/hues';

/** 가상 학생 고르기 카드의 학부 색 띠: 학부마다 다른 색(나오는 순서대로) */
const DEPARTMENTS = [...new Set(STUDENT_ORDER.map((id) => STUDENTS[id].affiliation))];
const departmentHue = (affiliation: string) => CATEGORY_HUES[Math.max(0, DEPARTMENTS.indexOf(affiliation)) % CATEGORY_HUES.length];
import { ko } from '@/content/ko';
import { otherTrialStudents, TRIAL_TYPES } from '../trialTypes';

/** 이수 내역 넣기(/input) = 처음 온 학생 시작 흐름(온보딩 4단계, M-1) */
export { Onboarding as Input } from './Onboarding';

export function Login() {
  const { signIn, signInAdmin, signInAdvisor, showToast, go, me } = useApp();
  // AK-1: 체험 학생을 고른 뒤의 "어디부터 볼까요?" 시트는 뺐다(안내는 홈의 3단계 한 장과 사용법 한 페이지)
  // AK-2: 학생 고르기 대신 "어떤 학생인가요?" 카드 3장. 나머지는 "다른 학생 보기"에 접는다
  const pick = (id: Parameters<typeof signIn>[0]) => signIn(id);
  const t = ko.entry.trial;
  return (
    <div>
      <PageTitle title={t.title} />
      <p className="-mt-2 mb-4 text-body text-ink">{t.lead}</p>
      <ul className="grid gap-3 sm:grid-cols-3" data-trial-types>
        {TRIAL_TYPES.map(({ type, id }) => (
          <li key={type}>
            <button
              type="button"
              onClick={() => pick(id)}
              data-trial-type={type}
              data-guide={`pick-${id}`}
              className="hdh-press flex h-full min-h-[120px] w-full flex-col items-start gap-1 rounded-card border border-line bg-card p-4 text-left hover:border-blue hover:bg-tint"
            >
              <span className="text-section font-bold text-deep">{t.types[type].name}</span>
              <span className="text-body text-ink">{t.types[type].line}</span>
              <span className="mt-auto pt-2 text-caption text-muted">{t.who(STUDENTS[id].name, GRADE_LABEL[id])}</span>
            </button>
          </li>
        ))}
      </ul>
      <details className="group mt-6 rounded-card border border-line-soft" data-trial-others>
        <summary className="hdh-press flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-4 text-body font-bold text-deep">
          <span>
            {t.others} <span className="font-normal text-caption text-muted">{t.othersSub}</span>
          </span>
          <Icon name="chevron-down" size={16} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-2 px-4 pb-4">
          {me && <Row title={`${ko.entry.loginMine} · ${me.student.affiliation}`} sub={ko.entry.loginMineSub} onClick={() => signIn('me')} right={<Tag tone="strong">{ko.entry.loginMine}</Tag>} />}
          {otherTrialStudents(STUDENT_ORDER).map((id) => (
            <Row key={id} hue={departmentHue(STUDENTS[id].affiliation)} title={`${GRADE_LABEL[id]} · ${STUDENTS[id].name} · ${STUDENTS[id].affiliation}`} sub={ko.demoStudents[id]} onClick={() => pick(id)} guide={`pick-${id}`} />
          ))}
          <Row title="센터 운영자" sub="사용 통계, 조합 경향, 우수 로드맵 올리기" onClick={() => signInAdmin()} right={<Tag tone="warn">관리자</Tag>} />
          <Row title={ko.consult.advisorEnter} sub={ko.consult.advisorEnterSub} onClick={() => signInAdvisor()} right={<Tag tone="warn">{ko.consult.advisorUser}</Tag>} />
          <button onClick={() => go('input')} className="mt-2 flex min-h-[44px] w-full items-center justify-end gap-1 text-caption font-bold text-blue">
            로그인 없이 계속하기 <Icon name="chevron-right" size={16} />
          </button>
        </div>
      </details>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-card bg-band px-4 py-3" data-trial-sso>
        <p className="flex min-w-[12rem] flex-1 items-center gap-2 whitespace-nowrap text-caption text-ink">
          <span className="font-bold text-deep">{t.sso}</span> <Tag tone="warn">{t.ssoSoon}</Tag>
          <span className="max-sm:hidden">{t.ssoLine}</span>
        </p>
        <Button
          kind="secondary"
          size="sm"
          onClick={async () => {
            // 학교 데이터 연결 자리의 통합 로그인(AuthProvider). 체험 모드(demo)는 연결 전이라 안내만 보인다
            const start = await schoolData.auth.startLogin();
            if (start.kind === 'redirect') window.location.assign(start.url);
            else showToast(ko.entry.ssoNotConnected[start.reason]);
          }}
        >
          {ko.entry.ssoButton}
        </Button>
      </div>
    </div>
  );
}
