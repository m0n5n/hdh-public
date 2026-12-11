'use client';

// 코치 화면 층(G-2, 예전 시연 투어 층 M-4): 단계마다 그 화면으로 가서 해당 부분(data-guide)만 밝히고 나머지를 어둡게 한 뒤 말풍선을 띄운다.
// 누르는 단계(mode click)는 학생이 실제로 누르면 다음으로 가고, "다음"을 누르면 코치가 대신 눌러 준다. 대상을 못 찾으면 그 단계를 건너뛴다.
// 다음·이전·건너뛰기·그만하기, 키보드 좌우·Esc. 움직임 줄이기면 말풍선 이동 애니메이션을 끈다(globals.css).
import { Illustration } from '@/components/illustrations/Isometric';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { useEffect, useRef, useState } from 'react';
import { ko } from '@/content/ko';
import { useApp, type StudentId } from '@/features/demo/appContext';
import { tourDispatch } from './store';
import { bubblePlace, coachAs, coachSteps, coachStudent, keyAction, spotlight, tourAs, TOUR_LIST, type CoachList, type Rect } from './viewModel';

const t = ko.tour;
/** 대상을 이만큼 기다려도 없으면 그 단계를 건너뛴다 */
const MISSING_MS = 4000;

const findTarget = (target: string): HTMLElement | null => {
  // 장면 재생기 안(가이드 화면의 틀)은 빼고, 보이는 것만
  for (const el of document.querySelectorAll<HTMLElement>(`[data-guide="${target}"]`)) if (!el.closest('[inert]') && el.getClientRects().length > 0) return el;
  return null;
};

export default function CoachLayer({ index, list }: { index: number; list: CoachList }) {
  // tab: 합친 화면(V-2)이면 지금 탭, 아니면 화면 id 그대로(단계의 screen과 견준다)
  const { tab, studentId, signedIn, role, signIn, signOut, go } = useApp();
  const steps = coachSteps(list);
  const step = steps[Math.min(index, steps.length - 1)];
  const student = coachStudent();
  const isTour = list === TOUR_LIST;
  // 시연 투어: 로그인 전 단계는 학생에서 나와서, 나머지는 시연 학생으로. 직접 해 보기: 지금 학생 그대로
  const as = isTour ? tourAs(step, { signedIn, role, studentId }, student) : coachAs(step, { signedIn, role });
  const ready = as === 'ok' && tab === step.screen;
  const [rect, setRect] = useState<Rect | null>(null);
  const [view, setView] = useState({ width: 1024, height: 768 });
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubbleH, setBubbleH] = useState(200);

  // 그 단계의 상태(로그인 전 / 체험 학생)로 바꾸고 그 화면으로 간다. 주소가 바뀌는 동안 다시 부르지 않게 한 번 부른 것을 기억한다
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (as === 'skip') {
      tourDispatch({ type: 'next' });
      return;
    }
    const want = as === 'ok' ? `go:${step.screen}` : `${as}:${step.screen}`;
    if (as === 'ok' && tab === step.screen) {
      asked.current = null;
      return;
    }
    if (asked.current === want) return;
    asked.current = want;
    if (as === 'sign-in') signIn(student as StudentId, step.screen);
    else if (as === 'sign-out') {
      signOut();
      // 나가면 첫 화면이다. 로그인 전 단계의 화면으로 옮긴다
      if (step.screen !== 'home') go(step.screen);
    } else go(step.screen);
  }, [as, tab, step.screen, signIn, signOut, go, student]);

  // 밝힐 부분을 찾아 화면 가운데로 내리고, 크기·스크롤이 바뀌면 다시 잰다. 끝까지 못 찾으면 건너뛴다
  useEffect(() => {
    if (!ready) return;
    let scrolled = false;
    const began = performance.now();
    const measure = () => {
      const el = findTarget(step.target);
      if (!el) {
        setRect(null);
        if (performance.now() - began > MISSING_MS) tourDispatch({ type: 'next' });
        return;
      }
      if (!scrolled) {
        scrolled = true;
        // 머리(D-017, 위에 고정)를 뺀 높이보다 크면 위 끝을 머리 바로 아래로(html scroll-padding-top), 아니면 가운데
        const header = document.querySelector<HTMLElement>('[data-site-header]')?.offsetHeight ?? 0;
        // 휴대폰 아래 탭 자리(html scroll-padding-bottom, AD-2)도 뺀다. 빼지 않으면 가운데 맞춤이 위로 밀려 머리 밑으로 들어간다
        const bottom = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0;
        el.scrollIntoView({ block: el.offsetHeight > window.innerHeight - header - bottom - 32 ? 'start' : 'center' });
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      setView({ width: window.innerWidth, height: window.innerHeight });
      if (bubbleRef.current) setBubbleH(bubbleRef.current.offsetHeight);
    };
    const first = window.setTimeout(measure, 120);
    const timer = window.setInterval(measure, 400);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [ready, step.target, index, list]);

  // 누르는 단계: 학생이 그 부분을 실제로 누르면 다음 단계로
  useEffect(() => {
    if (!ready || step.mode !== 'click') return;
    const onClick = (e: MouseEvent) => {
      const el = findTarget(step.target);
      if (el && e.target instanceof Node && el.contains(e.target)) window.setTimeout(() => tourDispatch({ type: 'next' }), 0);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [ready, step.mode, step.target, index, list]);

  // "다음": 누르는 단계면 코치가 대신 눌러 준다(그 누름이 다음 단계로 넘긴다). 읽는 단계면 그냥 다음
  const next = useRef(() => {});
  useEffect(() => {
    next.current = () => {
      const el = ready && step.mode === 'click' ? findTarget(step.target) : null;
      if (el) el.click();
      else tourDispatch({ type: 'next' });
    };
  }, [ready, step.mode, step.target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      const a = keyAction(e.key);
      if (!a) return;
      e.preventDefault();
      if (a.type === 'next') next.current();
      else tourDispatch(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // AD-2: 읽는 단계가 열리면 키보드 초점을 말풍선의 "다음"으로(누르는 단계는 학생이 누를 곳에 초점을 두게 그대로)
  const nextButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (step.mode === 'click') return;
    nextButton.current?.focus({ preventScroll: true });
  }, [index, list, step.mode]);

  const spot = rect ? spotlight(rect, view) : null;
  const place = spot ? bubblePlace(spot, view, { width: 380, height: bubbleH }) : null;
  const last = index === steps.length - 1;
  return (
    <div className="no-print fixed inset-0 z-[60] pointer-events-none" aria-live="polite" data-coach={list} data-coach-step={step.id}>
      {spot ? <div className="hdh-tour-spot fixed rounded-card ring-2 ring-blue" style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }} /> : <div className="fixed inset-0 bg-ink/55" />}
      <div
        ref={bubbleRef}
        role="dialog"
        aria-label={isTour ? t.label : t.coachLabel}
        className="hdh-tour-bubble pointer-events-auto fixed w-[min(380px,calc(100vw-32px))] rounded-card border border-edge bg-overlay p-4 shadow-e3"
        style={place ? { top: place.top, left: place.left } : { bottom: 16, left: 16 }}
      >
        {/* 첫 단계의 일러스트 자리(D-014, 한 화면에 하나) */}
        {index === 0 && <Illustration name={ILLUSTRATION_SLOT.tourStart} size={64} className="mb-2" />}
        <p className="text-small font-bold tabular-nums text-blue">{t.step(index + 1, steps.length)}</p>
        <h2 className="mt-1 text-section text-deep">{step.title}</h2>
        <p className="mt-1 text-body text-ink">{step.body}</p>
        {step.mode === 'click' && <p className="mt-1 text-caption font-bold text-blue">{t.tryIt}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => tourDispatch({ type: 'skip' })} className="min-h-[44px] px-1 text-caption font-semibold text-muted">
            {t.quit}
          </button>
          {step.mode === 'click' && !last && (
            <button type="button" onClick={() => tourDispatch({ type: 'next' })} className="min-h-[44px] px-1 text-caption font-semibold text-muted">
              {t.skip}
            </button>
          )}
          <span className="ml-auto flex gap-2">
            <button type="button" disabled={index === 0} onClick={() => tourDispatch({ type: 'prev' })} className="hdh-press min-h-[44px] rounded-box border border-line bg-raised px-4 text-caption font-bold text-ink disabled:opacity-40">
              {t.prev}
            </button>
            <button ref={nextButton} type="button" onClick={() => next.current()} className="hdh-lift hdh-btn-primary min-h-[44px] rounded-box px-4 text-caption font-bold text-on-blue">
              {last ? t.done : t.next}
            </button>
          </span>
        </div>
        <p className="mt-1 hidden text-small text-muted sm:block">{t.keys}</p>
      </div>
    </div>
  );
}
