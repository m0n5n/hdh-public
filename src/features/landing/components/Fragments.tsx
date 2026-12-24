'use client';

// 첫 화면 "이런 걸 대신 해 줘요"의 실제 화면 조각(T-2). Landing.tsx가 조각이 화면에 들어올 때 이 파일을 따로 불러온다(next/dynamic).
// 값은 ../viewModel.ts buildLandingFragments(체험 학생 한 명의 실제 계산)이고, 여기서는 그리기만 한다.
// 상담 카드의 확인할 점 목록은 상담 준비 화면의 부품(SignalList)을 그대로 쓴다.
import type { ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Tag } from '@/components/ui';
import { useApp } from '@/features/demo/appContext';
import { SignalList } from '@/features/consult/components/CardView';
import { CORE_FEATURES, LANDING_STUDENT, type CoreId } from '../features';
import type { LandingFragments } from '../viewModel';
import { useLandingView } from '../view';

function PlanPeek({ v }: { v: LandingFragments['plan'] }) {
  return (
    <div>
      <p className="text-section font-bold text-deep">{v.when}</p>
      {v.way && <p className="mt-1 text-caption font-semibold text-blue">{v.way}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {v.terms.map((t) => (
          <section key={t.title} aria-label={t.title}>
            <h4 className="text-caption font-bold text-muted">{t.title}</h4>
            <ul className="mt-1 space-y-1 text-body text-ink">
              {t.names.map((n, i) => (
                <li key={`${n}-${i}`} className="truncate">
                  {n}
                </li>
              ))}
              {t.more && <li className="text-caption text-muted">{t.more}</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function LeftPeek({ v }: { v: LandingFragments['left'] }) {
  const t = ko.statusScreen.table.cols;
  return (
    <div>
      <p className="text-caption font-bold tabular-nums text-muted">{v.total}</p>
      <table className="mt-2 w-full text-left">
        <caption className="sr-only">{ko.statusScreen.table.caption}</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">{t.name}</th>
            <th scope="col">{t.left}</th>
          </tr>
        </thead>
        <tbody>
          {v.rows.map((r) => (
            <tr key={r.name} className="border-b border-line-soft last:border-b-0">
              <th scope="row" className="py-2 pr-2 text-body font-semibold text-ink">
                {r.name}
              </th>
              <td className={`whitespace-nowrap py-2 text-right text-body font-bold tabular-nums ${r.done ? 'text-success' : 'text-deep'}`}>{r.left}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChangePeek({ v }: { v: LandingFragments['change'] }) {
  return (
    <div>
      <p className="text-caption font-bold text-muted">{v.question}</p>
      <p className="mt-2 text-section font-bold text-deep">{v.answer}</p>
    </div>
  );
}

function MissPeek({ v }: { v: LandingFragments['miss'] }) {
  return (
    <div>
      <p className="flex items-center gap-2 text-section font-bold text-deep">
        <Icon name="alert" size={20} className="flex-none text-warn" />
        {v.title}
      </p>
      <ul className="mt-2">
        {v.rows.map((r) => (
          <li key={r.name} className="flex min-h-[44px] items-center gap-2 border-b border-line-soft py-1 last:border-b-0">
            <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{r.name}</span>
            <span className="flex-none text-caption text-muted">{r.when}</span>
          </li>
        ))}
        {v.more && <li className="pt-1 text-caption text-muted">{v.more}</li>}
      </ul>
      {v.deadline && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-box bg-tint2 px-2 py-2">
          <Icon name="calendar" size={16} className="flex-none text-blue" />
          <span className="min-w-0 flex-1 text-body font-semibold text-ink">{v.deadline.title}</span>
          <Tag tone="warn">{v.deadline.dday}</Tag>
        </p>
      )}
    </div>
  );
}

function ConsultPeek({ v }: { v: LandingFragments['consult'] }) {
  const c = ko.consult;
  return (
    <div className="space-y-3">
      <p className="text-section font-bold text-deep">{v.title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {v.basics.map((b) => (
          <div key={b.label} className="contents">
            <dt className="text-caption font-bold text-muted">{b.label}</dt>
            <dd className="min-w-0 truncate text-caption text-ink">{b.value}</dd>
          </div>
        ))}
      </dl>
      <SignalList signals={v.signals} />
      {v.questions.length > 0 && (
        <div>
          <p className="text-caption font-bold text-muted">{c.questionsTitle}</p>
          <ol className="mt-1 list-decimal space-y-1 pl-6 text-body text-ink">
            {v.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** 조각 하나: 내용 + 맨 아래 "○○ 체험으로 열기"(카드 전체가 눌리는 영역). 누르면 체험 학생으로 그 화면을 연다 */
export default function Fragment({ id, fallback }: { id: CoreId; /** 값을 세는 동안 보일 자리 표시 */ fallback?: ReactNode }) {
  const { signIn } = useApp();
  const view = useLandingView();
  const core = CORE_FEATURES.find((c) => c.id === id)!;
  // 값은 워커가 센다(../view.ts). 오기 전에는 Landing의 자리 표시(뼈대)가 그대로 보인다
  if (!view) return fallback ?? null;
  const body =
    id === 'plan' ? <PlanPeek v={view.plan} /> : id === 'left' ? <LeftPeek v={view.left} /> : id === 'change' ? <ChangePeek v={view.change} /> : id === 'miss' ? <MissPeek v={view.miss} /> : <ConsultPeek v={view.consult} />;
  return (
    <div data-fragment={id} className="group relative rounded-card border border-line bg-raised p-4 transition-colors hover:border-blue lg:px-5">
      {/* AD-2: "체험 학생 … 값으로 계산했어요"는 첫 조각에만(다섯 번 되풀이하지 않게) */}
      {id === CORE_FEATURES[0].id && <p className="mb-2 text-small font-semibold text-muted">{view.who}</p>}
      {body}
      <button
        type="button"
        onClick={() => signIn(LANDING_STUDENT, core.to)}
        className="hdh-press mt-4 inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue after:absolute after:inset-0 after:content-['']"
      >
        {ko.landing.open(ko.hub.features[core.feature].name)}
        <Icon name="chevron-right" size={16} />
      </button>
    </div>
  );
}
