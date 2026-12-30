'use client';

// 학업 데이터 입력, 로그인(첫 화면 /는 T-2에서 features/landing으로 옮겼다)
import { GRADE_LABEL, STUDENT_ORDER, STUDENTS, useApp } from '@/features/demo/state';
import { PageTitle, Row, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { CATEGORY_HUES } from '@/lib/curriculum/hues';

/** 가상 학생 고르기 카드의 학부 색 띠: 학부마다 다른 색(나오는 순서대로) */
const DEPARTMENTS = [...new Set(STUDENT_ORDER.map((id) => STUDENTS[id].affiliation))];
const departmentHue = (affiliation: string) => CATEGORY_HUES[Math.max(0, DEPARTMENTS.indexOf(affiliation)) % CATEGORY_HUES.length];
import { ko } from '@/content/ko';
import { TRIAL_TYPES } from '../trialTypes';

/** 이수 내역 넣기(/input) = 처음 온 학생 시작 흐름(온보딩 4단계, M-1) */
export { Onboarding as Input } from './Onboarding';

export function Login() {
  const { signIn, startTrial, signInAdmin, signInAdvisor, go, me, signedIn, role, student } = useApp();
  // AK-1: 체험 학생을 고른 뒤의 "어디부터 볼까요?" 시트는 뺐다(안내는 홈의 3단계 한 장과 사용법 한 페이지)
  // AK-2: 학생 고르기 대신 "어떤 학생인가요?" 카드 3장. 나머지는 "다른 학생 보기"에 접는다
  // AO-1: 카드는 늘 빈 로드맵(마친 학기만 채움)에서 처음부터 시작한다. 하던 것은 카드 아래 한 줄에서 이어서 본다
  const t = ko.entry.trial;
  const viewing = signedIn && role === 'student';
  return (
    <div>
      <PageTitle title={t.title} />
      <p className="-mt-2 mb-4 text-body text-ink">{t.lead}</p>
      <ul className="grid gap-3 sm:grid-cols-3" data-trial-types>
        {TRIAL_TYPES.map(({ type, id }) => (
          <li key={type}>
            <button
              type="button"
              onClick={() => startTrial(id)}
              data-trial-type={type}
              className="hdh-press flex h-full min-h-[120px] w-full flex-col items-start gap-1 rounded-card border border-line bg-card p-4 text-left hover:border-blue hover:bg-tint"
            >
              <span className="text-section font-bold text-deep">{t.types[type].name}</span>
              <span className="text-body text-ink">{t.types[type].line}</span>
              <span className="mt-auto pt-2 text-caption text-muted">{id ? t.who(STUDENTS[id].name, GRADE_LABEL[id]) : t.whoNew}</span>
            </button>
          </li>
        ))}
      </ul>
      {(viewing || me) && (
        <button type="button" onClick={() => (viewing ? go('roadmap') : signIn('me', 'roadmap'))} data-trial-resume className="hdh-press mt-3 inline-flex min-h-[44px] items-center gap-1 text-body font-bold text-blue">
          {t.resume} · {viewing ? student.name : ko.entry.meName}
          <Icon name="chevron-right" size={16} />
        </button>
      )}
      <details className="group mt-6 rounded-card border border-line-soft" data-trial-others>
        <summary data-guide="trial-examples" className="hdh-press flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-4 text-body font-bold text-deep">
          <span>
            {t.others} <span className="font-normal text-caption text-muted">{t.othersSub}</span>
          </span>
          <Icon name="chevron-down" size={16} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-2 px-4 pb-4">
          {me && <Row title={`${ko.entry.loginMine} · ${me.student.affiliation}`} sub={ko.entry.loginMineSub} onClick={() => signIn('me')} right={<Tag tone="strong">{ko.entry.loginMine}</Tag>} />}
          {STUDENT_ORDER.map((id) => (
            <Row key={id} hue={departmentHue(STUDENTS[id].affiliation)} title={`${GRADE_LABEL[id]} · ${STUDENTS[id].name} · ${STUDENTS[id].affiliation}`} sub={ko.demoStudents[id]} onClick={() => startTrial(id, 'example')} guide={`pick-${id}`} />
          ))}
          <Row title="센터 운영자" sub="다음 학기에 몰릴 과목 보기" onClick={() => signInAdmin()} right={<Tag tone="warn">관리자</Tag>} />
          <Row title={ko.consult.advisorEnter} sub={ko.consult.advisorEnterSub} onClick={() => signInAdvisor()} right={<Tag tone="warn">{ko.consult.advisorUser}</Tag>} />
          <button onClick={() => go('input')} className="mt-2 flex min-h-[44px] w-full items-center justify-end gap-1 text-caption font-bold text-blue">
            로그인 없이 계속하기 <Icon name="chevron-right" size={16} />
          </button>
        </div>
      </details>
      {/* AN-4: 안내만 뜨던 통합 로그인 단추를 한 줄로. 학교와 연결하면 lib/school의 auth.startLogin()을 부르는 단추로 바꾼다 */}
      <p className="mt-4 text-caption text-muted" data-trial-sso>
        <span className="font-bold text-ink">{t.sso}</span> · {t.ssoLine}
      </p>
    </div>
  );
}
