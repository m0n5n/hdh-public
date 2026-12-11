'use client';

// 웹사이트형 공통 부품(D-022, design.md "D-022"). 화면 내용은 바꾸지 않고 "큰 글자·넓은 여백·화면 단위 구역·스크롤 등장"을 같은 방식으로 쓴다.
// - PageHero   화면 머리: 작은 구역 이름(● 계획) + 큰 화면 제목 + 한 줄 설명 + 핵심 숫자 하나 + 주요 버튼 하나, 남색이 옅게 번지는 면 위
// - Scene      구역: 구역 이름(왼쪽)과 내용(오른쪽) 2단 편집 배치(PC), 휴대폰은 위아래. 바탕 네 가지(page·band·wash·night)
// - Showcase   실제 화면 부품을 크게 보여 주는 틀(브라우저·휴대폰). 안은 누를 수 없고(inert, aria-hidden) 같은 내용을 글로 준다(label)
// - Reveal     스크롤 등장: IntersectionObserver 하나를 같이 쓴다. 내용은 처음부터 DOM에 있다(검색·접근성)
// - StatBand   큰 숫자 3~4개 한 줄(숫자 48~64px, 설명 14px)
// - AuroraBackdrop 움직이는 바탕(첫 장면·마지막 장면·/about 맨 위에만)
// - PillLink·ArrowLink 알약 모양 주요 버튼(화면에 하나)과 글자 버튼(화살표)
// 움직임은 globals.css의 hdh-reveal·hdh-aurora. 움직임 줄이기면 모두 끈다.
import { useEffect, useRef, type CSSProperties, type ElementType, type MouseEventHandler, type ReactNode } from 'react';
import { Icon } from './icons';

// ---------- Reveal ----------

let observer: IntersectionObserver | null = null;
/** 화면에 들어온 요소에 data-shown을 붙이는 관찰자 하나(모든 Reveal이 같이 쓴다) */
function sharedObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        (e.target as HTMLElement).dataset.shown = '';
        observer?.unobserve(e.target);
      }
    },
    // 화면 아래 끝에 닿기 조금 전에 켠다(빠르게 내리는 사람이 빈 자리를 보지 않게)
    { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
  );
  return observer;
}

/**
 * 스크롤 등장(아래 24px에서 올라오며 흐림이 걷힌다, 한 번만). delay는 같은 줄의 카드를 차례로 켤 때(ms).
 * 스크립트가 없거나 움직임 줄이기면 처음부터 보인다(globals.css)
 */
export function Reveal({ children, as: As = 'div', delay = 0, className = '', ...rest }: { children: ReactNode; as?: ElementType; delay?: number; className?: string } & Record<`data-${string}`, string | undefined>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.shown !== undefined) return;
    const io = sharedObserver();
    if (!io) {
      el.dataset.shown = '';
      return;
    }
    io.observe(el);
    return () => io.unobserve(el);
  }, []);
  const style = delay > 0 ? ({ '--reveal-delay': `${delay}ms` } as CSSProperties) : undefined;
  return (
    <As ref={ref} className={`hdh-reveal ${className}`} style={style} {...rest}>
      {children}
    </As>
  );
}

// ---------- 작은 구역 이름 · 버튼 ----------

/** 작은 구역 이름("● 계획"). 점은 장식이라 화면 낭독기에는 이름만 읽힌다 */
export function Eyebrow({ children, tone = 'light', className = '' }: { children: ReactNode; tone?: 'light' | 'night'; className?: string }) {
  return (
    <p className={`flex items-center gap-2 text-caption font-bold ${tone === 'night' ? 'text-on-night-muted' : 'text-blue'} ${className}`} data-eyebrow>
      <span aria-hidden className={`h-2 w-2 flex-none rounded-full ${tone === 'night' ? 'bg-needle' : 'bg-blue'}`} />
      {children}
    </p>
  );
}

const PILL = 'hdh-press hdh-pill inline-flex min-h-[52px] items-center justify-center gap-1 px-7 text-body font-bold lg:min-h-[56px] lg:px-8';
export const pillClass = (tone: 'primary' | 'night' = 'primary'): string => `${PILL} ${tone === 'night' ? 'bg-card text-deep' : 'hdh-btn-primary text-on-blue'}`;

/** 알약 모양 주요 버튼(화면에 하나). href를 주면 링크, 아니면 버튼 */
export function PillButton({ children, onClick, href, tone = 'primary', className = '', ...rest }: { children: ReactNode; onClick?: MouseEventHandler<HTMLElement>; href?: string; tone?: 'primary' | 'night'; className?: string } & Record<`data-${string}`, string | undefined>) {
  const cls = `${pillClass(tone)} ${className}`;
  const body = (
    <>
      {children}
      <Icon name="chevron-right" size={20} />
    </>
  );
  return href ? (
    <a href={href} onClick={onClick} className={cls} {...rest}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls} {...rest}>
      {body}
    </button>
  );
}

/** 글자 버튼(나머지 행동): 글자 + 화살표 아이콘 */
export function ArrowButton({ children, onClick, href, tone = 'light', className = '', ...rest }: { children: ReactNode; onClick?: MouseEventHandler<HTMLElement>; href?: string; tone?: 'light' | 'night'; className?: string } & Record<`data-${string}`, string | undefined>) {
  const cls = `hdh-press inline-flex min-h-[48px] items-center gap-1 text-body font-bold underline-offset-4 hover:underline ${tone === 'night' ? 'text-on-night' : 'text-deep'} ${className}`;
  const body = (
    <>
      {children}
      <Icon name="arrow-right" size={20} />
    </>
  );
  return href ? (
    <a href={href} onClick={onClick} className={cls} {...rest}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls} {...rest}>
      {body}
    </button>
  );
}

// ---------- AuroraBackdrop ----------

/**
 * 움직이는 바탕: 남색·하늘색·옅은 보라가 아주 천천히 번지며 돈다(CSS만). 부모는 relative + overflow-hidden.
 * 화면 안에 있을 때만 움직인다(data-live, AA). 휴대폰·저사양·움직임 줄이기에서는 멈춘 그림(globals.css hdh-aurora)
 */
export function AuroraBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) el.dataset.live = '';
        else delete el.dataset.live;
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className="hdh-aurora" data-aurora>
      <i />
      <i />
      <i />
    </div>
  );
}

// ---------- PageHero ----------

/**
 * 화면 머리. 결론(답 한 문장)을 먼저 말한다: 작은 구역 이름 + 큰 화면 제목 + 한 줄 설명 + 핵심 숫자 하나 + 주요 버튼 하나.
 * crumb은 구역 이름 위 작은 경로, aside는 오른쪽(PC) 그림·작은 화면 조각, below는 제목 아래(탭·보조 줄).
 * size "scene"은 홈 첫 장면처럼 제목을 장면 제목 크기로
 */
export function PageHero({
  eyebrow,
  title,
  lead,
  stat,
  action,
  secondary,
  crumb,
  aside,
  below,
  size = 'page',
  headingId,
  className = '',
  ...rest
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  /** 핵심 숫자 하나: 큰 숫자 + 단위 + 짧은 이름 */
  stat?: { value: ReactNode; unit?: string; label: string };
  /** 주요 버튼 하나(PillButton) */
  action?: ReactNode;
  /** 글자 버튼(ArrowButton) */
  secondary?: ReactNode;
  crumb?: ReactNode;
  aside?: ReactNode;
  below?: ReactNode;
  size?: 'page' | 'scene';
  headingId?: string;
  className?: string;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <header className={`hdh-wash relative overflow-hidden rounded-panel px-5 py-5 sm:px-8 lg:px-10 lg:py-7 ${className}`} data-page-hero {...rest}>
      {crumb && <div className="mb-3 text-small text-muted">{crumb}</div>}
      <div className={aside ? 'grid items-center gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]' : ''}>
        <div className="min-w-0">
          {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
          <h1 id={headingId} className={`font-display text-deep ${size === 'scene' ? 'text-scene' : 'text-screen'}`}>
            {title}
          </h1>
          {lead && <div className="mt-2 max-w-read text-lead text-ink">{lead}</div>}
          {stat && (
            <p className="mt-4 flex flex-wrap items-baseline gap-x-2" data-hero-stat>
              <span className="font-display text-stat tabular-nums text-deep">{stat.value}</span>
              {stat.unit && <span className="text-section font-bold text-deep">{stat.unit}</span>}
              <span className="text-caption font-semibold text-muted">{stat.label}</span>
            </p>
          )}
          {(action || secondary) && (
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
              {action}
              {secondary}
            </div>
          )}
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
      {below && <div className="mt-6">{below}</div>}
    </header>
  );
}

// ---------- CallToAction ----------

/**
 * 행동 유도 구역(D-026): 둥근 큰 카드 하나 안에 한 문장(구역 제목 크기) + 한 줄 + 주요 버튼 하나(+ 글자 버튼 하나까지).
 * 한 화면에 눈에 띄는 CallToAction은 하나만 둔다(주요 버튼 하나 원칙). 문장은 "무엇을 누르면 무엇을 얻는지"로 쓴다.
 * tone: wash 옅은 색 면 / night 짙은 남색 면. aside를 주면 화면 조각·작은 그림이 옆(PC)·아래(휴대폰)에 붙는 형.
 * 움직임은 눌림(hdh-press)과 버튼 화살표 4px(globals.css hdh-cta)뿐
 */
export function CallToAction({
  tone = 'wash',
  title,
  line,
  action,
  secondary,
  aside,
  headingId,
  as: As = 'h2',
  className = '',
  ...rest
}: {
  tone?: 'wash' | 'night';
  title: ReactNode;
  line?: ReactNode;
  /** 주요 버튼 하나(PillButton) */
  action: ReactNode;
  /** 글자 버튼 하나(ArrowButton) */
  secondary?: ReactNode;
  /** 옆에 붙는 화면 조각·작은 그림(장식이면 aria-hidden으로) */
  aside?: ReactNode;
  headingId?: string;
  as?: 'h2' | 'h3';
  className?: string;
} & Record<`data-${string}`, string | undefined>) {
  const night = tone === 'night';
  return (
    <div className={`hdh-cta relative overflow-hidden rounded-panel px-6 py-8 sm:px-10 lg:px-12 lg:py-12 ${night ? 'hdh-night' : 'hdh-wash'} ${className}`} data-cta={aside ? 'split' : tone} {...rest}>
      <div className={aside ? 'grid items-center gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]' : 'mx-auto max-w-read text-center'}>
        <div className="min-w-0">
          <As id={headingId} className={`font-display text-heading [text-wrap:balance] [word-break:keep-all] ${night ? 'text-on-night' : 'text-deep'}`}>
            {title}
          </As>
          {line && <p className={`mt-2 text-lead ${night ? 'text-on-night-muted' : 'text-ink'}`}>{line}</p>}
          <div className={`mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 ${aside ? '' : 'justify-center'}`}>
            {action}
            {secondary}
          </div>
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
    </div>
  );
}

// ---------- Scene ----------

export type SceneTone = 'page' | 'band' | 'wash' | 'night';
const SCENE_FACE: Record<SceneTone, string> = { page: 'bg-page', band: 'bg-band', wash: 'hdh-wash', night: 'hdh-night' };

/**
 * 구역(장면). name은 왼쪽 작은 구역 이름(● 이름), title은 구역 제목, children은 내용.
 * split(기본): PC에서 이름·제목을 왼쪽 4칸, 내용을 오른쪽 8칸에 두는 2단 편집 배치. 휴대폰은 위아래.
 * bleed: 화면 폭을 다 쓴다(로그인 전 화면처럼 옆 메뉴가 없는 화면에서만). 아니면 큰 둥근 면 하나.
 * width: 내용 폭(read 720 · site 1080 · wide 1280)
 */
export function Scene({
  name,
  title,
  lead,
  children,
  tone = 'page',
  split = true,
  bleed = false,
  tight = false,
  width = 'site',
  headingId,
  className = '',
  ...rest
}: {
  name?: string;
  title?: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
  tone?: SceneTone;
  split?: boolean;
  bleed?: boolean;
  tight?: boolean;
  width?: 'read' | 'site' | 'wide';
  headingId?: string;
  className?: string;
} & Record<`data-${string}`, string | undefined>) {
  const night = tone === 'night';
  const max = width === 'read' ? 'max-w-read' : width === 'wide' ? 'max-w-wide' : 'max-w-site';
  const head = (name || title || lead) && (
    <div className="min-w-0">
      {name && <Eyebrow tone={night ? 'night' : 'light'}>{name}</Eyebrow>}
      {title && (
        <h2 id={headingId} className={`mt-3 font-display text-heading ${night ? 'text-on-night' : 'text-deep'}`}>
          {title}
        </h2>
      )}
      {lead && <div className={`mt-4 max-w-read text-lead ${night ? 'text-on-night-muted' : 'text-ink'}`}>{lead}</div>}
    </div>
  );
  const face = bleed ? `hdh-bleed ${SCENE_FACE[tone]}` : tone === 'page' ? '' : `${SCENE_FACE[tone]} rounded-panel px-5 sm:px-8 lg:px-12`;
  const pad = tight || !bleed ? 'hdh-scene-tight' : 'hdh-scene';
  return (
    <section aria-labelledby={title && headingId ? headingId : undefined} className={`${face} ${pad} ${className}`} data-scene={tone} {...rest}>
      <div className={`mx-auto w-full ${max} ${split && head ? 'grid gap-8 lg:grid-cols-12 lg:gap-12' : ''}`}>
        {head && <Reveal className={split ? 'lg:col-span-4' : ''}>{head}</Reveal>}
        {children && <div className={`min-w-0 ${split && head ? 'lg:col-span-8' : head ? 'mt-10 lg:mt-12' : ''}`}>{children}</div>}
      </div>
    </section>
  );
}

// ---------- Showcase ----------

/**
 * 실제 화면 부품을 크게 보여 주는 틀. 안의 부품은 체험 학생 값으로 실제 컴포넌트를 그대로 그리되 누를 수 없다(inert, aria-hidden).
 * 같은 내용은 label(화면 낭독기용 한 문장)과 옆의 글로 준다. frame: 브라우저 틀(주소 줄 한 줄) · 휴대폰 틀
 */
export function Showcase({ children, label, frame = 'browser', address, className = '' }: { children: ReactNode; label: string; frame?: 'browser' | 'phone'; /** 브라우저 틀 주소 줄에 적을 글자(예: "hdh · 홈") */ address?: string; className?: string }) {
  return (
    <figure className={`${frame === 'phone' ? 'mx-auto w-full max-w-[320px]' : 'w-full'} ${className}`} data-showcase={frame}>
      <div className={`hdh-showcase overflow-hidden border border-line bg-card ${frame === 'phone' ? 'p-2' : ''}`}>
        {frame === 'browser' ? (
          <div aria-hidden className="flex h-10 items-center gap-2 border-b border-line-soft bg-band px-4">
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            {address && <span className="ml-3 truncate text-small text-muted">{address}</span>}
          </div>
        ) : (
          <div aria-hidden className="mx-auto mb-2 h-1.5 w-16 rounded-full bg-line" />
        )}
        <div aria-hidden inert className={`pointer-events-none select-none ${frame === 'phone' ? 'overflow-hidden rounded-box bg-page p-3' : 'bg-page p-4 lg:p-6'}`}>
          {children}
        </div>
      </div>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}

// ---------- StatBand ----------

export interface StatItem {
  key: string;
  /** 큰 숫자(빌드 때 실제 값, 계산 결과 그대로) */
  value: ReactNode;
  unit?: string;
  label: string;
}

/** 큰 숫자 3~4개를 한 줄로. tone night는 짙은 남색 면 위 */
export function StatBand({ items, tone = 'light', label, className = '', ...rest }: { items: readonly StatItem[]; tone?: 'light' | 'night'; /** 화면 낭독기용 목록 이름 */ label: string; className?: string } & Record<`data-${string}`, string | undefined>) {
  const night = tone === 'night';
  const cols = items.length >= 4 ? 'grid-cols-2 lg:grid-cols-4' : items.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2';
  return (
    <dl aria-label={label} className={`grid gap-x-6 gap-y-10 ${cols} ${className}`} data-stat-band {...rest}>
      {items.map((s, i) => (
        <Reveal key={s.key} delay={i * 80} className="flex flex-col-reverse">
          <dt className={`mt-2 text-caption font-semibold ${night ? 'text-on-night-muted' : 'text-muted'}`}>{s.label}</dt>
          <dd className={`font-display text-stat tabular-nums ${night ? 'text-on-night' : 'text-deep'}`}>
            {s.value}
            {s.unit && <span className={`ml-1 text-section font-bold ${night ? 'text-on-night-muted' : 'text-muted'}`}>{s.unit}</span>}
          </dd>
        </Reveal>
      ))}
    </dl>
  );
}

// ---------- 큰 둥근 카드 ----------

/** 테두리 대신 옅은 면과 큰 둥글기로 구분하는 카드. tone: band(옅은 회색) · tint(옅은 남색) · card(흰색, 색 면 위에서) · night */
export function Panel({ children, tone = 'band', as: As = 'div', className = '', ...rest }: { children: ReactNode; tone?: 'band' | 'tint' | 'card' | 'night'; as?: ElementType; className?: string } & Record<`data-${string}` | `aria-${string}`, string | undefined>) {
  const face = tone === 'band' ? 'bg-band' : tone === 'tint' ? 'bg-tint' : tone === 'night' ? 'hdh-night' : 'bg-card';
  return (
    <As className={`rounded-panel p-6 lg:p-8 ${face} ${className}`} data-panel={tone} {...rest}>
      {children}
    </As>
  );
}
