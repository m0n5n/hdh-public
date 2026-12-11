'use client';

// 첫 화면 "이런 걸 대신 해 줘요"의 실제 화면 조각(T-2). Landing.tsx가 조각이 화면에 들어올 때 이 파일을 따로 불러온다(next/dynamic).
// 값은 ../viewModel.ts buildLandingFragments(체험 학생 한 명의 실제 계산)이고, 여기서는 그리기만 한다.
// 상담 카드의 확인할 점 목록은 상담 준비 화면의 부품(SignalList)을 그대로 쓴다.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { Tag } from '@/components/ui';
import { Drum } from '@/components/motion';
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
    <div data-fragment={id} className="group relative rounded-card border border-line bg-raised p-4 transition-colors hover:border-blue lg:p-6">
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

/** 미리보기 카드의 작은 선 그래프(AE-3, 장식): 학기마다 쌓인 학점이 졸업 학점 선(점선)까지 그려진다. 값은 viewModel heroCurve */
function CurveArt({ curve }: { curve: { points: number[]; goal: number } }) {
  const n = curve.points.length;
  if (n < 2) return null;
  const top = Math.max(curve.goal, curve.points[n - 1]);
  const W = 72;
  const H = 28;
  const y = (v: number) => (H - 2 - (v / top) * (H - 4)).toFixed(1);
  const d = curve.points.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (n - 1)) * W).toFixed(1)} ${y(v)}`).join(' ');
  return (
    <svg aria-hidden focusable="false" viewBox={`0 0 ${W} ${H}`} className="ml-auto h-7 w-[72px] flex-none overflow-visible" data-hero-curve>
      <line x1="0" x2={W} y1={y(curve.goal)} y2={y(curve.goal)} className="stroke-line" strokeWidth="1" strokeDasharray="3 3" />
      <path d={d} pathLength={1} className="hdh-ae-curve stroke-blue" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 첫 장면 그림 위에 떠 있는 작은 화면 카드(W-2): 체험 학생의 실제 값 세 가지. 장식이 아니라 값이라 목록으로 읽힌다 */
export function HeroCards() {
  const v = useLandingView()?.hero;
  if (!v) return null;
  const cards = [
    { key: 'when', icon: 'target' as const, text: v.when },
    ...(v.next ? [{ key: 'next', icon: 'roadmap' as const, text: v.next }] : []),
    ...(v.deadline ? [{ key: 'deadline', icon: 'calendar' as const, text: v.deadline }] : []),
  ];
  return (
    <ul aria-label={ko.landing.heroCard.label} className="hdh-hero-cards" data-hero-cards>
      {cards.map((c, i) => (
        <li key={c.key} data-hero-card={c.key} style={{ '--card-delay': `${900 + i * 100}ms` } as CSSProperties} className="hdh-hero-card flex items-center gap-2 rounded-card bg-card px-4 py-3 text-caption font-bold text-deep shadow-e2">
          <Icon name={c.icon} size={20} className="flex-none text-blue" />
          {/* AE-3: 졸업 시기 숫자는 카드가 올라온 뒤 한 번 넘겨진다 */}
          <span className="min-w-0">{c.key === 'when' ? <Drum text={c.text} play={c.text} /> : c.text}</span>
          {c.key === 'when' && <CurveArt curve={v.curve} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * 학기 복도(AD-1): 한 화면 안에 학기 카드(1-1 … 4-2)가 원근감 있는 한 줄로 늘어서고 맨 끝에 졸업 문.
 * 구역이 화면에 들어오면 카드가 왼쪽부터 차례로 한 번 켜지고(약 1초) 마지막에 졸업 문이 밝아진다. 스크롤을 붙잡지 않는다.
 * 카드에 마우스를 올리거나(키보드 초점) 누르면 그 카드만 살짝 앞으로 나오며 과목 수·학점이 보인다.
 * 1280px 미만(휴대폰·태블릿·좁은 노트북)은 옆으로 넘기는 한 줄(가로 스크롤 스냅). 과목 이름은 두 줄까지(1280px 이상은 한 줄, 카드를 꺼내면 끝까지). 움직임 줄이기·스크립트 없음은 다 켜진 채로.
 * CSS transform·opacity와 perspective만 쓴다(globals.css hdh-corridor). 카드는 체험 학생의 기준 계획 그대로다(viewModel corridorTerms)
 */
export function Corridor() {
  const c = ko.landing.corridor;
  const view = useLandingView()?.corridor;
  const ref = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const ready = view !== undefined && view !== null;
  // 카드 줄이 화면에 절반쯤 들어오면 한 번 켠다
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready || lit) return;
    if (typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setLit(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLit(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ready, lit]);
  if (!view) return <div className="hdh-corridor-wait" role="status" aria-label={c.loading} />;
  const n = view.terms.length;
  return (
    <div ref={ref} className="hdh-corridor" data-corridor data-lit={lit ? '' : undefined} style={{ '--n': n } as CSSProperties}>
      {/* AE-3: 카드 사이를 잇는 선(1280px 이상 한 줄일 때만). 켜지면 왼쪽부터 졸업 문까지 한 번 그려진다(stroke-dashoffset) */}
      <svg aria-hidden className="hdh-ae-corridor-line" viewBox="0 0 100 2" preserveAspectRatio="none" focusable="false">
        <path d="M0 1H100" pathLength={1} vectorEffect="non-scaling-stroke" />
      </svg>
      <ol className="hdh-corridor-track">
        {view.terms.map((t, i) => (
          <li key={t.term} className="hdh-corridor-item" style={{ '--i': i } as CSSProperties}>
            <button
              type="button"
              className="hdh-corridor-card"
              data-corridor-card={t.short}
              data-state={t.state}
              data-open={open === i ? '' : undefined}
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <span className="block font-display text-section tabular-nums text-deep">{t.short}</span>
              <span className={`mt-1 self-start whitespace-nowrap rounded-chip px-2 py-0.5 text-small font-bold ${t.state === 'done' ? 'bg-success-bg text-success' : t.state === 'now' ? 'bg-info-bg text-info' : 'bg-band text-muted'}`}>{c.state[t.state]}</span>
              {t.names.map((name, k) => (
                <span key={`${name}-${k}`} data-course-name className="mt-1 line-clamp-2 break-keep text-caption text-ink xl:line-clamp-1" title={name}>
                  {name}
                </span>
              ))}
              <span className="hdh-corridor-detail mt-2 block text-small font-bold tabular-nums text-blue" data-corridor-detail>
                {t.detail}
              </span>
            </button>
          </li>
        ))}
        <li className="hdh-corridor-item" style={{ '--i': n } as CSSProperties}>
          <div className="hdh-corridor-card hdh-corridor-door" data-corridor-door>
            <Icon name="award" size={24} className="self-center text-needle" />
            <span className="mt-2 block break-keep font-display text-section tabular-nums text-on-night">{view.door}</span>
          </div>
        </li>
      </ol>
    </div>
  );
}
