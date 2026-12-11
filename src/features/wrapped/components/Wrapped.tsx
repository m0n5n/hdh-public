'use client';

// 한성 Wrapped(/wrapped): 한 학기를 카드로 넘겨 본다(스와이프, 화살표 버튼, 키보드 좌우). 값은 ../viewModel.ts, 이미지 그리기는 ../share.ts.
// 움직임(F, D-011): 카드 넘김(가로 scroll-snap, 움직임 줄이기면 바로 넘어감), 숫자 올라가기(CountUp), 막대 채우기(Bar). 움직임 줄이기면 바로 최종 값.
// 디자인(D-012): 카드마다 토큰 그러데이션 바탕, 큰 숫자(display), 위쪽 이야기형 진행 막대, 휴대폰은 손가락으로 밀어 넘김.
// 카드 더미(D-013 L-2): 다음 두 장이 뒤에 조금 작게·아래로 겹쳐 보이고, 넘기면 앞 카드가 옆으로 빠지며 살짝 돈다(globals.css hdh-deck).
//   손가락(또는 마우스)으로 끌면 따라오다가, 놓을 때 카드 폭의 절반을 넘었으면 넘기고 아니면 스프링으로 돌아온다. 버튼·키보드도 같은 움직임.
//   (D-017: 포인터를 따라 기우는 효과는 뺐다.) 움직임 줄이기면 바로 바뀌고, 끄는 동안 따라오지 않는다.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { Bar, Button, Card, Chip, EmptyState, PageTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { CountUp, motionMs, useReducedMotion } from '@/components/motion';
import { tokenNumber } from '@/components/depth';
import { competencyHue } from '@/components/palette';
import { ko } from '@/content/ko';
import { Basis } from '@/features/demo/Basis';
import { cur, todosFor } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { useConsultTodos } from '@/features/consult/components/ConsultTodos';
import { calendar } from '@/features/consult/useConsult';
import { useCalendarToday } from '@/features/calendar/store';
import { shareSvg } from '../share';
import { buildWrappedViewModel, shareCards, type WrappedCard, type WrappedCardId } from '../viewModel';
import { GuideLink } from '@/features/guide/components/GuideLink';

const w = ko.wrapped;

function useWrapped(term: number | undefined, showGpa: boolean) {
  const { student, representative, studentId, assessment } = useApp();
  const today = useCalendarToday();
  const consult = useConsultTodos();
  return useMemo(() => {
    const todos = [...consult.map((t) => ({ title: t.title })), ...todosFor(studentId, student, assessment, today, representative).map((t) => ({ title: t.title }))];
    return buildWrappedViewModel({ student, roadmap: representative, cur, today, cal: calendar, term, showGpa, todos });
  }, [student, representative, studentId, assessment, today, consult, term, showGpa]);
}

/** SVG → PNG(canvas). 실패하면 false. 진로 로드맵 한 장 그림 저장도 쓴다(RM-3) */
export async function savePng(svg: string, width: number, height: number, fileName: string): Promise<boolean> {
  try {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  } catch {
    return false;
  }
}

/** 카드마다 토큰으로 만든 그러데이션 바탕과 제목 색(D-012, design/tokens.json color.wrapped). 글자 대비는 contrast-check가 확인한다 */
const FACE: Record<WrappedCardId, { bg: string; accent: string }> = {
  term: { bg: 'from-wr-term-from to-wr-term-to', accent: 'text-wr-term-accent' },
  competency: { bg: 'from-wr-competency-from to-wr-competency-to', accent: 'text-wr-competency-accent' },
  style: { bg: 'from-wr-style-from to-wr-style-to', accent: 'text-wr-style-accent' },
  points: { bg: 'from-wr-points-from to-wr-points-to', accent: 'text-wr-points-accent' },
  bingo: { bg: 'from-wr-bingo-from to-wr-bingo-to', accent: 'text-wr-bingo-accent' },
  nav: { bg: 'from-wr-nav-from to-wr-nav-to', accent: 'text-wr-nav-accent' },
  todo: { bg: 'from-wr-todo-from to-wr-todo-to', accent: 'text-wr-todo-accent' },
};

function CardFace({ card, active }: { card: WrappedCard; /** 보고 있는 카드만 숫자가 올라간다 */ active: boolean }) {
  return (
    <div>
      <p className={`text-body font-bold ${FACE[card.id].accent}`}>{card.title}</p>
      {card.count ? (
        <p className="mt-4 flex items-baseline gap-1 font-display text-deep">
          <span className="text-display-lg">{active ? <CountUp key="on" value={card.count.value} /> : card.count.value}</span>
          <span className="text-section">{card.count.unit}</span>
        </p>
      ) : null}
      <p className={`${card.count ? 'mt-2 text-section' : 'mt-4 font-display text-title lg:text-display'} font-bold text-deep`}>{card.headline}</p>
      {card.lines.length > 0 && (
        <ul className="mt-4 space-y-1 text-body text-ink">
          {card.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {card.bars.length > 0 && (
        <div className="mt-4 space-y-1">
          {card.bars.map((b) => (
            <div key={b.id} className="flex min-h-[44px] items-center gap-2 text-caption">
              <span className="w-28 flex-none text-ink">{b.label}</span>
              <div className="flex-1">
                <Bar value={b.value} max={b.max} label={`${b.label} ${b.text}`} hue={card.id === 'competency' ? competencyHue(b.id) : undefined} />
              </div>
              <b className="w-20 flex-none text-right tabular-nums text-ink">{b.text}</b>
            </div>
          ))}
        </div>
      )}
      {card.notes.length > 0 && (
        <div className="mt-4 space-y-1 text-caption text-muted">
          {card.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}
    </div>
  );
}

export function Wrapped() {
  const { log, showToast } = useApp();
  const [term, setTerm] = useState<number | undefined>(undefined);
  const [showGpa, setShowGpa] = useState(false);
  const [index, setIndex] = useState(0);
  const vm = useWrapped(term, showGpa);
  const count = vm.cards.length;
  const at = Math.min(index, Math.max(0, count - 1));
  const [picked, setPicked] = useState<WrappedCardId[]>(['term', 'style', 'nav']);
  const deck = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  // 카드 넘기기: 보고 있는 카드 번호만 바꾸면 더미의 자리(globals.css)가 움직인다
  const show = (i: number) => setIndex(Math.max(0, Math.min(count - 1, i)));
  const go = (d: number) => show(Math.min(index, count - 1) + d);

  // 끌어서 넘기기: 가로로 8px 넘게 움직이면 시작(세로면 화면 스크롤에 맡긴다). 위치는 requestAnimationFrame마다 앞 카드의 transform에만 적는다
  const drag = useRef<{ id: number; x0: number; y0: number; dx: number; w: number; on: boolean; frame: number; rot: number; card: HTMLElement | null } | null>(null);
  const release = useRef(0);
  const paint = () => {
    const d = drag.current;
    if (!d || !d.card) return;
    d.frame = 0;
    const k = Math.max(-1, Math.min(1, d.dx / Math.max(1, d.w)));
    d.card.style.transform = `translateX(${d.dx.toFixed(1)}px) rotateY(${(k * d.rot).toFixed(2)}deg)`;
  };
  const clearDrag = (el: HTMLDivElement, card: HTMLElement | null) => {
    if (card) card.style.transform = '';
    delete el.dataset.dragging;
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, w: e.currentTarget.clientWidth, on: false, frame: 0, rot: 0, card: null };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    let dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      if (Math.abs(dx) <= 8) return;
      d.on = true;
      d.card = e.currentTarget.querySelector<HTMLElement>('[data-deck="front"]');
      d.rot = tokenNumber('--deck-rotate', 12);
      e.currentTarget.setPointerCapture(e.pointerId);
      window.clearTimeout(release.current);
      delete e.currentTarget.dataset.release;
      e.currentTarget.dataset.dragging = '';
    }
    // 처음·마지막 카드에서 더 넘기려 하면 덜 따라온다
    if ((at === 0 && dx > 0) || (at >= count - 1 && dx < 0)) dx *= 0.3;
    d.dx = dx;
    if (!reduced && !d.frame) d.frame = requestAnimationFrame(paint);
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.on || e.pointerId !== d.id) return;
    cancelAnimationFrame(d.frame);
    const el = e.currentTarget;
    // 움직임 줄이기면 카드가 따라오지 않으므로 짧게 밀어도(폭의 1/4) 넘긴다
    const enough = Math.abs(d.dx) > d.w / (reduced ? 4 : 2);
    clearDrag(el, d.card);
    if (enough) {
      go(d.dx < 0 ? 1 : -1);
      return;
    }
    // 돌아올 때만 스프링(놓은 자리에서 제자리로 한 번 살짝 튄다)
    el.dataset.release = '';
    release.current = window.setTimeout(() => delete el.dataset.release, motionMs('spring-release'));
  };
  useEffect(() => () => window.clearTimeout(release.current), []);
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') goRef.current(1);
      if (e.key === 'ArrowLeft') goRef.current(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (vm.empty) {
    return (
      <div className="lg:max-w-[720px]" data-tour="wrapped">
        <PageTitle title={w.screenTitle} />
        <EmptyState art="calendar" guide={<GuideLink chapter="activities" />} title={w.screenTitle} text={vm.empty} />
        <Basis />
      </div>
    );
  }
  const card = vm.cards[at];
  const save = async (ids: WrappedCardId[]) => {
    const cards = shareCards(vm, ids);
    if (cards.length === 0) return;
    const { svg, width, height } = shareSvg(cards, { heading: cards.length === 1 ? w.title(vm.termLabel) : w.share.summaryTitle(vm.termLabel), footer: w.share.footer });
    const ok = await savePng(svg, width, height, w.share.fileName(vm.termLabel.replace(/[^0-9-]/g, '')));
    log('wrapped_share', { cards: ids.join(',') });
    showToast(ok ? w.share.saved : w.share.failed);
  };
  const togglePick = (id: WrappedCardId) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="lg:max-w-[720px]" data-tour="wrapped">
      <PageTitle title={w.title(vm.termLabel)} sub={w.lead} crumb={w.screenTitle} />
      {vm.terms.length > 1 && (
        <label className="mb-2 flex items-center gap-2 text-caption text-ink">
          {w.termPick}
          <select
            className="min-h-[44px] rounded-box border border-line bg-card px-2 text-body"
            value={vm.term ?? ''}
            onChange={(e) => {
              setTerm(Number(e.target.value));
              setIndex(0);
            }}
          >
            {vm.terms.map((t) => (
              <option key={t.term} value={t.term}>
                {w.termOption(t.label)}
              </option>
            ))}
          </select>
        </label>
      )}
      {vm.pending && (
        <p className="mb-2">
          <Tag tone="info" icon="info">
            {vm.pending}
          </Tag>
        </p>
      )}

      <section aria-roledescription="carousel" aria-label={w.title(vm.termLabel)}>
        {/* 이야기형 진행 막대: 카드 수만큼, 본 카드까지 채운다 */}
        <ol className="mb-2 flex gap-1" aria-label={w.progress(at + 1, count)}>
          {vm.cards.map((c, i) => (
            <li key={c.id} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
              <span aria-hidden className="hdh-bar block h-full rounded-full bg-deep" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} />
              <span className="sr-only">{i === at ? `${c.title} (${w.position(i + 1, count)})` : c.title}</span>
            </li>
          ))}
        </ol>
        <div>
          <div ref={deck} className="hdh-deck" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
            {vm.cards.map((c, i) => {
              // 지금 카드에서 몇 장 뒤인지: 지난 카드는 옆으로 빠진 자리, 앞 카드, 뒤 두 장, 그 뒤는 숨김
              const d = i - at;
              const place = d < 0 ? 'gone' : d === 0 ? 'front' : d <= 2 ? 'back' : 'hidden';
              return (
                <div
                  key={`${vm.term}-${c.id}`}
                  className={`hdh-deck-card rounded-card border border-line bg-linear-135 p-6 ${FACE[c.id].bg}`}
                  data-deck={place}
                  style={{ '--deck-d': Math.max(0, Math.min(d, 2)), zIndex: d < 0 ? count + 1 : count - d } as CSSProperties}
                  aria-roledescription="slide"
                  aria-label={w.position(i + 1, count)}
                  aria-hidden={i !== at}
                >
                  <div className="min-h-80 lg:min-h-96">
                    <CardFace card={c} active={i === at} />
                    {c.id === 'term' && vm.gpa && (
                      <p className="mt-2">
                        <Tag tone="gray">{vm.gpa}</Tag> <span className="text-caption text-muted">{w.gpa.note}</span>
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {`${card.title} · ${w.position(at + 1, count)}`}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Button kind="secondary" onClick={() => go(-1)} disabled={at === 0}>
            <Icon name="chevron-left" size={16} />
            {w.prev}
          </Button>
          <span className="text-caption tabular-nums text-muted">{w.position(at + 1, count)}</span>
          <Button kind="secondary" onClick={() => go(1)} disabled={at >= count - 1}>
            {w.next}
            <Icon name="chevron-right" size={16} />
          </Button>
        </div>
        <p className="mt-1 hidden text-center text-caption text-muted lg:block">{w.keyHint}</p>
        <p className="mt-1 text-center text-caption text-muted lg:hidden">{w.swipeHint}</p>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Chip on={showGpa} onClick={() => setShowGpa((v) => !v)}>
          {w.gpa.toggle}
        </Chip>
      </div>

      <Card className="mt-4">
        <h2 className="text-section text-deep">{w.share.title}</h2>
        <p className="mt-1 flex items-center gap-1 text-caption font-semibold text-ink">
          <Icon name="info" size={16} className="text-info" />
          {w.share.privacy}
        </p>
        <div className="mt-2">
          <Button kind="secondary" icon="download" onClick={() => save([card.id])}>
            {w.share.one} · {w.share.save}
          </Button>
        </div>
        <fieldset className="mt-4">
          <legend className="text-caption font-semibold text-ink">{w.share.pick}</legend>
          <div className="mt-1 flex flex-wrap gap-1">
            {vm.cards.map((c) => (
              <Chip key={c.id} on={picked.includes(c.id)} onClick={() => togglePick(c.id)}>
                {c.title}
              </Chip>
            ))}
          </div>
        </fieldset>
        <div className="mt-2">
          <Button icon="download" disabled={picked.length === 0} onClick={() => save(vm.cards.filter((c) => picked.includes(c.id)).map((c) => c.id))}>
            {w.share.summary} · {w.share.save}
          </Button>
        </div>
      </Card>
      <Basis>{vm.basis}</Basis>
    </div>
  );
}
