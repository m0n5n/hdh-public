'use client';

// 상담 카드 한 장(학생 화면·인쇄·공유받은 화면·교수님 화면이 같이 쓴다). 값은 viewModel이 만든다.
import type { ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Chip, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import type { CardViewModel, SignalView } from '../viewModel';

function Block({ title, children, hidden }: { title: string; children?: ReactNode; hidden?: boolean }) {
  return (
    <section className="break-inside-avoid border-t border-line-soft pt-2">
      <h3 className="text-caption font-bold text-muted">{title}</h3>
      {hidden ? <p className="text-caption text-muted">{ko.consult.notShared}</p> : <div className="mt-1 space-y-1">{children}</div>}
    </section>
  );
}

export function SignalList({ signals, onAsk }: { signals: SignalView[]; onAsk?: (s: SignalView) => void }) {
  if (signals.length === 0) return <p className="text-caption text-muted">{ko.consult.signalsNone}</p>;
  return (
    <ul className="space-y-1">
      {signals.map((s) => (
        <li key={s.key} className="flex flex-wrap items-center gap-x-2 rounded-box bg-tint2 px-2 py-1">
          <Icon name="alert" size={16} className="flex-none text-warn" />
          <span className="min-w-0 flex-1 basis-48 text-body text-ink">{s.text}</span>
          {onAsk ? (
            <span className="no-print">
              <Chip tone="action" onClick={() => onAsk(s)}>
                {s.chip}
              </Chip>
            </span>
          ) : (
            <span className="text-caption text-muted">{s.chip}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CardView({ vm, onAsk, questions, extra, name, preview = false }: { vm: CardViewModel; onAsk?: (s: SignalView) => void; /** 질문 칸을 고칠 수 있게 바꿔 넣을 때 */ questions?: ReactNode; extra?: ReactNode; name?: string; /** 내 카드 미리 보기. 공유할 범위는 아래에서 고르므로 여기 적지 않는다 */ preview?: boolean }) {
  const c = ko.consult;
  return (
    <div className="space-y-3">
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        {name && (
          <>
            <dt className="text-caption font-bold text-muted">{c.nameLabel}</dt>
            <dd className="text-body text-ink">{name}</dd>
          </>
        )}
        {vm.basics.map((b) => (
          <div key={b.label} className="contents">
            <dt className="text-caption font-bold text-muted">{b.label}</dt>
            <dd className="text-body text-ink">{b.value}</dd>
          </div>
        ))}
      </dl>
      <Block title={c.creditsTitle} hidden={!vm.credits}>
        {vm.credits && (
          <>
            <p className="text-body font-bold text-deep">{vm.credits.head}</p>
            <ul className="space-y-1">
              {vm.credits.rows.map((r) => (
                <li key={r.label} className="text-body">
                  <span className="flex justify-between gap-2">
                    <span>{r.label}</span>
                    <b className="flex-none tabular-nums text-deep">{r.value}</b>
                  </span>
                  {r.sub && <span className="block text-caption text-muted">{r.sub}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Block>
      <Block title={c.extraTitle} hidden={!vm.extracurricular}>
        <p className="text-body tabular-nums">{vm.extracurricular}</p>
      </Block>
      <Block title={c.roadmapTitle} hidden={!vm.roadmap}>
        {vm.roadmap && (
          <>
            <p className="text-body font-bold text-deep">{vm.roadmap.head}</p>
            {/* RM-3: 로드맵 범위는 한 장 지도처럼 길로 보인다(남은 학기 → 졸업). 요약판의 값(학기·과목 수·학점)은 그대로다 */}
            <ol data-card-path aria-label={ko.roadmapSheet.consultPath} className="mt-1 flex flex-wrap items-stretch gap-1">
              {vm.roadmap.rows.map((r) => (
                <li key={r.label} className="min-w-[96px] flex-1 rounded-box border border-line bg-card px-2 py-1">
                  <span className="flex items-center gap-1 text-caption font-bold text-deep">
                    <span aria-hidden className="h-2 w-2 rounded-full border-2 border-field" />
                    {r.label}
                  </span>
                  <span className="block text-caption tabular-nums text-muted">{r.value}</span>
                </li>
              ))}
              {vm.roadmap.rows.length > 0 && (
                <li className="flex min-w-[64px] items-center justify-center rounded-box bg-band px-2 py-1 text-caption font-bold text-deep">{ko.roadmapMap.graduation}</li>
              )}
            </ol>
          </>
        )}
      </Block>
      <Block title={c.signalsTitle}>
        <SignalList signals={vm.signals} onAsk={onAsk} />
      </Block>
      <Block title={c.questionsTitle} hidden={!questions && !vm.scopes.includes(c.scope.questions)}>
        {questions ?? (
          <ol className="list-decimal space-y-1 pl-6 text-body">
            {vm.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        )}
      </Block>
      {extra}
      <p className="text-caption text-muted">
        {!preview && <Tag tone="gray">{c.viewShared(vm.scopes)}</Tag>} {vm.basis}
      </p>
    </div>
  );
}
