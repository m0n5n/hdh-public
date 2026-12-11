'use client';

// 학업 데이터 입력, 로그인(첫 화면 /는 T-2에서 features/landing으로 옮겼다)
import { GRADE_LABEL, schoolData, STUDENT_ORDER, STUDENTS, useApp } from '@/features/demo/state';
import { Button, Card, PageTitle, Row, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { CATEGORY_HUES } from '@/lib/curriculum/hues';

/** 가상 학생 고르기 카드의 학부 색 띠: 학부마다 다른 색(나오는 순서대로) */
const DEPARTMENTS = [...new Set(STUDENT_ORDER.map((id) => STUDENTS[id].affiliation))];
const departmentHue = (affiliation: string) => CATEGORY_HUES[Math.max(0, DEPARTMENTS.indexOf(affiliation)) % CATEGORY_HUES.length];
import { ko } from '@/content/ko';
import { offerWhereFirst } from '@/features/guide/entry';
import { coachActive } from '@/features/guide/coach/store';

/** 이수 내역 넣기(/input) = 처음 온 학생 시작 흐름(온보딩 4단계, M-1) */
export { Onboarding as Input } from './Onboarding';

export function Login() {
  const { signIn, signInAdmin, signInAdvisor, showToast, go, me, inScene } = useApp();
  // 체험 학생을 고른 직후 한 번 "어디부터 볼까요?"(G-3). 가이드 장면 안과 시연 중에는 띄우지 않는다
  const pick = (id: Parameters<typeof signIn>[0]) => {
    signIn(id);
    if (!inScene && !coachActive()) offerWhereFirst();
  };
  return (
    <div>
      <PageTitle title="로그인" />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card strong>
          <p className="flex items-center gap-2 text-section text-deep">
            한성대 계정으로 로그인 <Tag tone="warn">고도화 단계</Tag>
          </p>
          <p className="mt-1 text-caption text-ink">로그인하면 이수 과목과 비교과 현황을 자동으로 불러와요.</p>
          <div className="mt-4">
            <Button
              full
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
          <p className="mt-2 text-caption text-muted">{ko.entry.ssoNoPassword}</p>
          <div className="mt-4 border-t border-dashed border-line pt-4">
            <p className="text-caption font-bold">가져올 정보 선택</p>
            {[
              ['이수 과목과 성적', '종합정보시스템 · 필수', true],
              ['비교과 이수 내역과 포인트', '스마트자기관리시스템 · 선택', true],
              ['소속 학부·트랙과 학년', '선택', false],
            ].map(([t, s, on]) => (
              <label key={t as string} className="flex min-h-[44px] items-center gap-2 text-caption">
                <input type="checkbox" defaultChecked={on as boolean} className="h-5 w-5 accent-blue" />
                <span className="flex-1">{t}</span>
                <span className="text-muted">{s}</span>
              </label>
            ))}
            <p className="text-caption text-muted">연동은 언제든 해제할 수 있고, 해제하면 가져온 정보는 삭제돼요.</p>
          </div>
        </Card>
        <Card>
          <p className="flex items-center gap-2 text-section text-deep">
            가상 학생으로 체험 <Tag>프로토타입</Tag>
          </p>
          <p className="mb-2 mt-1 text-caption text-ink">준비된 시나리오로 로그인한 뒤의 화면을 미리 봐요.</p>
          <div className="space-y-2">
            {me && <Row title={`${ko.entry.loginMine} · ${me.student.affiliation}`} sub={ko.entry.loginMineSub} onClick={() => signIn('me')} right={<Tag tone="strong">{ko.entry.loginMine}</Tag>} />}
            {STUDENT_ORDER.map((id) => (
              <Row key={id} hue={departmentHue(STUDENTS[id].affiliation)} title={`${GRADE_LABEL[id]} · ${STUDENTS[id].name} · ${STUDENTS[id].affiliation}`} sub={ko.demoStudents[id]} onClick={() => pick(id)} guide={`pick-${id}`} />
            ))}
            <Row title="센터 운영자" sub="사용 통계, 조합 경향, 우수 로드맵 올리기" onClick={() => signInAdmin()} right={<Tag tone="warn">관리자</Tag>} />
            <Row title={ko.consult.advisorEnter} sub={ko.consult.advisorEnterSub} onClick={() => signInAdvisor()} right={<Tag tone="warn">{ko.consult.advisorUser}</Tag>} />
          </div>
          <button onClick={() => go('input')} className="mt-4 flex min-h-[44px] w-full items-center justify-end gap-1 text-caption font-bold text-blue">
            로그인 없이 계속하기 <Icon name="chevron-right" size={16} />
          </button>
        </Card>
      </div>
    </div>
  );
}
