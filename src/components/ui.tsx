'use client';

// 공통 부품. 색·글자 크기·모서리는 src/styles/tokens.css의 기준값만 쓴다(D-010).
// 글자: text-display(32px, PC 40px, 첫 화면 제목·핵심 숫자만) · text-title(24px, PC 28px) · text-section(18px) · text-body(16px) · text-caption(14px)
//       · text-card(카드 제목) · text-chip(칩·버튼) · text-small(범례·각주) · text-figure(카드 안 큰 숫자). 휴대폰(768px 미만)은 tokens.css의 text-mobile 단계로 줄어든다(K-5)
// 색(D-011): 트랙·학과 CATEGORY, 핵심역량 competencyHue, 이수구분 creditKindClass, 교양 영역 liberalAreaClass(./palette)
// 움직임(D-011): 누르는 반응 hdh-press, 누를 수 있는 카드 hdh-lift, 펼치기 Collapse, 막대·고리는 0에서 채움(./motion)
// 깊이(D-013): 바닥 → 카드 e1 → 떠 있음 e2 → 덮음 e3. 면은 Surface·SURFACE, 누르는 반응 다섯 상태는 globals.css(hdh-press·hdh-lift·hdh-face),
//   입체 주요 버튼 hdh-btn-primary, 보조 버튼 hdh-btn-quiet, 아이콘 배지 IconBadge, 켜고 끄기 Switch
// 모서리(D-019): rounded-card(카드 8) · rounded-box(카드 안 상자, 버튼, 입력 6) · rounded-chip(칩 6). 입력 칸 테두리는 border-field(3:1, FIELD)
// 누르는 영역은 44~48px. 보이는 칩이 작아도 버튼 자체는 44px 이상이다.
// D-018(레퍼런스 다듬기): 글자 네 단계(결론 28~32 / 구역 제목 20 / 본문 16 / 보조 14), 모서리 12(D-019에서 8·6), 선 대신 여백과 옅은 바탕(band),
//   주색(남색)은 주요 버튼과 강조 한 곳에만, 보조·글자 버튼은 글자색(ink), 이수구분·항목 종류 색은 작은 점(Dot)에만,
//   목록 한 줄 56px 이상(왼쪽 이름·보조 한 줄, 오른쪽 값·›), 빈 화면·불러오는 중·오류는 StateView 하나(작은 그림 + 한 문장 + 버튼 하나)
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import type { CategoryHue } from '@/lib/curriculum/hues';
import { ko } from '@/content/ko';
import { Icon, type IconName } from './icons';
import { useNav, usePageTabs, useSubNav } from './nav';
import { InfoButton } from './pageInfo';
import { Illustration, type IllustrationName } from './illustrations/Isometric';
import { DrawCheck, useAfterFirstPaint } from './motion';
import { CATEGORY, KIND_DOT, RING, SECTION, TOTAL, creditDotClass, creditLabelKey, type HueClasses, type SectionId } from './palette';

/** 상태 색(tokens.css의 success·warn·danger·info). 칩과 아이콘에만 쓴다. Tailwind가 찾을 수 있게 클래스 이름을 통째로 적는다 */
export type Tone = 'success' | 'warn' | 'danger' | 'info';
const TONE_BOX: Record<Tone, string> = {
  success: 'border border-success-line bg-success-bg text-success',
  warn: 'border border-warn-line bg-warn-bg text-warn',
  danger: 'border border-danger-line bg-danger-bg text-danger',
  info: 'border border-info-line bg-info-bg text-info',
};
const TONE_FILL: Record<Tone, string> = {
  success: 'bg-success-bg text-success',
  warn: 'bg-warn-bg text-warn',
  danger: 'bg-danger-bg text-danger',
  info: 'bg-info-bg text-info',
};
const TONE_TEXT: Record<Tone, string> = { success: 'text-success', warn: 'text-warn', danger: 'text-danger', info: 'text-info' };

/** 칩 모양 하나: 상태 칩(Tag·StatusPill·KindTag)과 누르는 칩(Chip)이 함께 쓴다 */
export const CHIP_FACE = 'inline-flex min-h-[32px] items-center gap-1 rounded-chip px-2 text-chip font-semibold';
/** 입력 칸과 고르기 칸의 모양 */
/** D-018: 흰 칸 + 선(옅은 회색 바탕 구역 안에서도 보이게) */
export const FIELD = 'min-h-[48px] rounded-box border border-field bg-card px-4 text-body text-ink';

/**
 * 깊이 세 단계의 면(D-013). 1 카드(D-017부터 테두리만, 그림자 없음) · 2 떠 있음(e2: 드롭다운, sticky 옆 열) · 3 덮음(e3: 시트, 모달, 알림). 0(바닥)은 면이 없다.
 * 한 화면에서 2 이상은 두 개까지. 테두리는 옅은 edge, 바탕은 raised(3은 overlay). Tailwind가 찾을 수 있게 통째로 적는다
 */
export const SURFACE = {
  // D-018: 선은 꼭 필요한 곳만 — 카드 테두리는 아주 옅게(line-soft)
  1: 'border border-line-soft bg-raised',
  2: 'border border-edge bg-raised shadow-e2',
  3: 'border border-edge bg-overlay shadow-e3',
} as const;

/** 면 하나(D-013). 모서리는 rounded-card, 안쪽 여백은 className으로 준다 */
export function Surface({ level = 1, as: As = 'div', className = '', children }: { level?: 1 | 2 | 3; as?: 'div' | 'section' | 'aside' | 'li'; className?: string; children: ReactNode }) {
  return <As className={`rounded-card ${SURFACE[level]} ${className}`}>{children}</As>;
}

export const LOGO = (
  <svg viewBox="0 0 64 64" width="24" height="24" role="img" aria-label="HDH">
    <rect width="64" height="64" rx="15" className="fill-blue" />
    <rect x="15" y="14" width="8.5" height="36" rx="4.25" className="fill-card" />
    <rect x="40.5" y="14" width="8.5" height="36" rx="4.25" className="fill-card" />
    <path d="M21 43 L28.46 28.46 L35.54 35.54 Z" className="fill-card" />
    <path d="M43 21 L28.46 28.46 L35.54 35.54 Z" className="fill-needle" />
    <circle cx="32" cy="32" r="2" className="fill-blue" />
  </svg>
);

/**
 * 화면 머리(D-014 → D-017 → AC-2 "길 안내는 두 겹"): 모든 화면이 같은 틀.
 * ① 화면 제목(작게) + 오른쪽 주요 버튼 하나(right) · ⓘ(기준·출처 시트) → ④ 탭 한 줄(위 메뉴 한 곳의 화면들) → ⑤ 내용(맨 위가 ② 결론 한 줄).
 * 경로(홈 › 묶음 › 화면)·구역 이름 점·머리 그림은 뺐다(위 메뉴의 밑줄이 어디인지 알려 준다). 전체 메뉴에서만 들어가는 깊은 화면에만 "← 돌아가기".
 * 학번 기준·갱신일·각주·출처는 ⓘ 시트와 바닥(SiteFooter)에 있다. 새 화면은 PageHeader(./page)를 쓴다.
 */
export function PageTitle({ title, beside, sub, right, subClass = 'hidden md:block', noBasis = false }: { title: string; /** 제목 바로 옆에 두는 것 */ beside?: ReactNode; sub?: string; right?: ReactNode; /** 위치 표시에 쓸 짧은 이름. 없으면 제목 */ crumb?: string; /** 부제 줄에 더할 클래스(예: 휴대폰에서 숨기기 "hidden md:block") */ subClass?: string; /** ⓘ를 이 화면의 다른 자리에 두면 true */ noBasis?: boolean }) {
  const { canGoBack, back } = useNav();
  const subNav = useSubNav();
  const tabs = usePageTabs();
  return (
    <div className="mb-4 lg:mb-6" data-page-title>
      <div data-page-hero>
        {canGoBack && (
          <button type="button" onClick={back} className="hdh-press -ml-1 inline-flex min-h-[44px] items-center gap-1 text-caption font-semibold text-ink underline-offset-4 hover:underline" data-back>
            <Icon name="chevron-left" size={16} />
            {ko.way.back}
          </button>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <div className="min-w-0">
              {beside ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h1 className="flex-none text-section text-deep">{title}</h1>
                  {beside}
                </div>
              ) : (
                <h1 className="text-section text-deep">{title}</h1>
              )}
              {sub && <p className={`max-w-read text-caption text-muted ${subClass}`}>{sub}</p>}
            </div>
            {/* 휴대폰: ⓘ는 제목 줄 오른쪽 끝. PC는 주요 버튼 옆 */}
            {!noBasis && <InfoButton className="-mr-2 md:hidden" />}
          </div>
          {(right || !noBasis) && (
            <div className="flex flex-wrap items-center gap-2">
              {right}
              {!noBasis && <InfoButton className="max-md:hidden" />}
            </div>
          )}
        </div>
      </div>
      {subNav}
      {tabs}
    </div>
  );
}


export function SectionTitle({ children, right, as: As = 'h2', className = '' }: { children: ReactNode; right?: ReactNode; as?: 'h2' | 'h3'; className?: string }) {
  if (!right) return <As className={`text-section text-deep ${className}`}>{children}</As>;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-2 ${className}`}>
      <As className="text-section text-deep">{children}</As>
      {right}
    </div>
  );
}

/** 모든 화면 맨 위의 한 줄 결론(D-017: 테두리 상자 대신 아주 옅은 회색 구역 바탕) */
export function Lead({ tag, children, detail, tone = 'normal', className = 'mb-8' }: { /** 결론 위 짧은 라벨. D-016 P-5: 기본 라벨 "한 줄 결론"(메타 소제목)은 지웠다. 주의(warn)면 라벨 없이도 주의 표시 */ tag?: string; children: ReactNode; detail?: ReactNode; tone?: 'normal' | 'warn'; /** 바깥 여백(기본 mb-8). 기울어지는 틀(Tilt)로 감쌀 때는 틀에 준다 */ className?: string }) {
  return (
    <section className={`${className} rounded-panel bg-band px-5 py-5 lg:px-8 lg:py-8`}>
      {/* U-2(design.md: 제목 위 작은 라벨·분류 칩 없음): 결론 문장이 맨 위, 라벨(무엇에 대한 결론인지)은 그 아래 한 줄. 주의면 아이콘 칩 */}
      <p className="max-w-read text-section text-deep lg:font-display lg:text-heading">{children}</p>
      {tone === 'warn' ? (
        <div className="mt-2">
          <Tag tone="warn" icon="alert">{tag ?? ko.ui.caution}</Tag>
        </div>
      ) : (
        tag && <p className="mt-1 text-caption font-semibold text-muted">{tag}</p>
      )}
      {detail && <p className="mt-3 max-w-read text-body text-muted">{detail}</p>}
    </section>
  );
}

export const Em = ({ children }: { children: ReactNode }) => <span className="text-blue">{children}</span>;

export function Card({ children, className = '', strong = false, hue, guide }: { children: ReactNode; className?: string; /** 사용 가이드 장면이 가리킬 이름(data-guide) */ guide?: string; /** 고른 카드: 파란 테두리 */ strong?: boolean; /** 트랙·학과 카드: 왼쪽 띠 색 */ hue?: CategoryHue }) {
  // D-017 홈페이지형: 상자 대신 위쪽 얇은 선으로 나눈 구역 한 칸(목록·격자 안에서 기사 목록처럼). 고른 것은 위 파란 굵은 선, 트랙·학과는 왼쪽 띠
  // D-018: 나누는 선은 아주 옅게(line-soft), 위아래 여백을 넉넉히
  // U-2(design.md "트랙 색은 작은 점과 칩에만", "카드 왼쪽 굵은 색 띠 없음"): 왼쪽 띠는 뺐다. 트랙 색은 카드 안 제목 글자색과 막대가 전한다
  void hue;
  // D-044: 로그인 뒤 화면(옅은 바탕)에서는 테두리 없는 흰 카드가 된다(contest.css .hdh-tile). 카드·시트 안에서는 예전처럼 선으로만 나눈다
  return <section data-guide={guide} data-strong={strong ? '' : undefined} className={`hdh-tile border-t py-6 ${strong ? 'border-t-2 border-blue' : 'border-line-soft'} ${className}`}>{children}</section>;
}

/** 펼치기 틀: 높이가 부드럽게 열리고 닫힌다(grid-template-rows 0fr → 1fr). 닫히면 화면 낭독기와 Tab 이동에서 빠진다 */
export function Collapse({ open, id, children, className = '' }: { open: boolean; id?: string; children: ReactNode; className?: string }) {
  return (
    <div id={id} data-open={open} className="hdh-collapse">
      <div className={className}>{children}</div>
    </div>
  );
}

/** 큰 숫자: "85"는 크게, "/ 130학점"은 작게. display는 첫 화면 제목과 이수 현황의 핵심 숫자에만 쓴다 */
export function BigNumber({ value, unit, size = 'section', className = '' }: { value: ReactNode; unit?: string; size?: 'display' | 'title' | 'section'; className?: string }) {
  const look = size === 'display' ? 'text-display lg:text-display-lg' : size === 'title' ? 'text-figure lg:text-title-lg' : 'text-section';
  return (
    <span className={`inline-flex items-baseline gap-1 tabular-nums ${className}`}>
      <span className={`font-display ${look} text-deep`}>{value}</span>
      {unit && <span className="text-caption font-semibold text-muted">{unit}</span>}
    </span>
  );
}

/** 고르기 두세 칸(예: 지금까지 / 로드맵대로). 고른 칸의 파란 바탕이 미끄러지듯 옮겨 간다 */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    // D-018: 회색 바탕 위에 고른 칸만 흰 칸(주색은 쓰지 않는다)
    <div role="group" aria-label={label} className="relative grid auto-cols-fr grid-flow-col rounded-box bg-band p-1">
      <span aria-hidden className="hdh-slider pointer-events-none absolute inset-y-1 left-1 rounded-chip border border-line bg-card" style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` } as CSSProperties} />
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`hdh-press relative min-h-[44px] whitespace-nowrap rounded-chip px-1 text-chip font-bold leading-tight sm:px-2 md:px-4 ${value === o.id ? 'text-ink' : 'text-muted'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 진행 막대. 화면 읽기 프로그램을 위해 label(예: "이수 학점")을 주면 "이수 학점 85 / 130"으로 읽힌다. */
export function Bar({ value, max, label, hue }: { value: number; max: number; label?: string; /** 트랙·학과·역량 막대는 그 색. 없으면 파랑 */ hue?: HueClasses }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const ready = useAfterFirstPaint();
  const c = hue ?? TOTAL;
  return (
    <div className={`hdh-track relative h-2 overflow-hidden rounded-full ${c.bg}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={`${label ? `${label} ` : ''}${value} / ${max}`}>
      <div className={`hdh-bar hdh-fill absolute inset-0 rounded-full ${c.solid}`} style={{ transform: `scaleX(${ready ? pct / 100 : 0})` }} />
    </div>
  );
}

/** 네 구간 막대(K-5): 이수함(진하게) · 수강 중(중간 진하기) · 계획함(옅게) · 남음(빈칸). 길이(%)는 viewModel이 준다 */
export function SegBar({ earnedPercent, enrolledPercent = 0, plannedPercent, label, hue }: { earnedPercent: number; enrolledPercent?: number; plannedPercent: number; label: string; /** 트랙·학과 색. 없으면 총 학점의 파랑 */ hue?: CategoryHue }) {
  const ready = useAfterFirstPaint();
  const c = hue ? CATEGORY[hue] : TOTAL;
  const e = ready ? earnedPercent : 0;
  const m = ready ? enrolledPercent : 0;
  const p = ready ? plannedPercent : 0;
  // 길이는 transform으로만 바꾼다(레이아웃이 밀리지 않게). 수강 중은 이수함 끝에서, 계획함은 수강 중 끝에서 시작한다
  return (
    <div className={`hdh-track relative h-2 overflow-hidden rounded-full ${c.bg}`} role="img" aria-label={label}>
      <div className={`hdh-bar hdh-fill absolute inset-0 ${c.soft}`} style={{ transform: `translateX(${e + m}%) scaleX(${p / 100})` }} />
      <div className={`hdh-bar hdh-fill absolute inset-0 ${c.mid ?? c.soft}`} style={{ transform: `translateX(${e}%) scaleX(${m / 100})` }} />
      <div className={`hdh-bar hdh-fill absolute inset-0 ${c.solid}`} style={{ transform: `scaleX(${e / 100})` }} />
    </div>
  );
}

/**
 * 버튼 모양(Button과 디자인 갤러리가 함께 쓴다). D-018: 화면마다 주요(primary) 하나만 남색 칠 버튼(크게 52px),
 * 나머지는 글자 버튼 — secondary 진한 글자, ghost 회색 글자. 마우스를 올리면 옅은 회색 바탕, 누르면 살짝 줄어든다(hdh-press)
 */
export function buttonClass(kind: 'primary' | 'secondary' | 'ghost' = 'primary', size: 'md' | 'sm' = 'md'): string {
  const base = `hdh-press inline-flex items-center justify-center gap-2 rounded-box font-bold disabled:opacity-40 ${size === 'sm' ? 'min-h-[44px] px-4 text-chip' : kind === 'primary' ? 'min-h-[52px] px-6 text-body' : 'min-h-[48px] px-4 text-body'}`;
  const look = kind === 'primary' ? 'hdh-btn-primary text-on-blue' : kind === 'secondary' ? 'hdh-btn-quiet text-ink hover:bg-band' : 'hdh-btn-quiet text-muted hover:bg-band';
  return `${base} ${look}`;
}

/** 버튼. 한 화면에 주요(primary) 버튼은 하나만 둔다(D-018). 나머지는 secondary·ghost(글자 버튼) */
export function Button({
  children,
  onClick,
  kind = 'primary',
  size = 'md',
  full = false,
  disabled = false,
  icon,
  guide,
}: {
  children: ReactNode;
  onClick?: () => void;
  /** 사용 가이드 장면이 가리킬 이름(data-guide) */ guide?: string;
  kind?: 'primary' | 'secondary' | 'ghost';
  /** sm: 카드 안의 작은 버튼(44px) */
  size?: 'md' | 'sm';
  full?: boolean;
  disabled?: boolean;
  icon?: IconName;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} data-guide={guide} className={`${buttonClass(kind, size)} ${full ? 'w-full' : ''}`}>
      {icon && <Icon name={icon} size={size === 'sm' ? 16 : 20} />}
      {children}
    </button>
  );
}

/**
 * 작은 칩. onClick이 있으면 보조 행동 버튼이 된다.
 * 보이는 크기는 작게(32px) 두고, 누르는 영역은 44px로 넓힌다.
 */
export function Chip({
  children,
  on,
  onClick,
  tone = 'normal',
  expanded,
  controls,
  href,
}: {
  children: ReactNode;
  /** 바깥 사이트로 가는 칩(새 창). onClick 대신 쓴다 */
  href?: string;
  /** 고르기 칩의 선택 상태. 주면 화면 읽기 프로그램에 눌림 상태로 알린다 */
  on?: boolean;
  onClick?: () => void;
  /** action: 보조 행동(테두리, D-018부터 주색 대신 글자색). 상태 색 4가지도 쓸 수 있다 */
  tone?: 'normal' | 'ai' | 'action' | Tone;
  /** 펼치기 칩: 펼친 상태와 펼쳐지는 곳의 id */
  expanded?: boolean;
  controls?: string;
}) {
  const look =
    tone === 'ai'
      ? 'border border-dashed border-warn-line bg-warn-bg text-warn'
      : on
        ? 'border border-blue bg-blue text-on-blue'
        : tone === 'action'
          ? 'border border-line bg-card text-ink'
          : tone === 'normal'
            ? 'bg-band text-ink'
            : TONE_BOX[tone];
  // 누를 수 있는 칩은 보이는 면(hdh-face)만 호버 때 떠오른다(누르는 영역 44px은 그대로)
  const face = <span className={`${CHIP_FACE} ${look} ${href || onClick ? 'hdh-face' : ''}`}>{children}</span>;
  if (href)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="hdh-press inline-flex min-h-[44px] flex-none items-center">
        {face}
        <span className="sr-only">{ko.ui.newWindow}</span>
      </a>
    );
  if (!onClick) return face;
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-expanded={expanded} aria-controls={controls} className="hdh-press inline-flex min-h-[44px] max-w-full items-center">
      {face}
    </button>
  );
}

/** "자세히" 칩. 펼침 상태를 부르는 쪽이 들고 있을 때 쓴다(예: 목록 전체의 설명을 한꺼번에 펼치기) */
export function MoreChip({ open, onToggle, controls, label }: { open: boolean; onToggle: () => void; controls: string; /** 기본 "자세히" 대신 쓸 글자 */ label?: string }) {
  return (
    <Chip onClick={onToggle} expanded={open} controls={controls}>
      {open ? ko.ui.less : (label ?? ko.ui.more)}
      <Icon name="chevron-down" size={16} className="hdh-chevron" />
    </Chip>
  );
}

/** 설명 문장은 기본으로 숨기고 "자세히"를 눌러야 펼친다(D-007) */
export function Details({ children, className = '', ...rest }: { children: ReactNode; className?: string } & { [key: `data-${string}`]: string | boolean | undefined }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className} {...rest}>
      <MoreChip open={open} onToggle={() => setOpen((o) => !o)} controls={id} />
      <Collapse open={open} id={id} className="mt-1 space-y-1 text-caption text-muted">
        {children}
      </Collapse>
    </div>
  );
}

/** 상태 칩이 아이콘을 따로 받지 않았을 때의 아이콘(U-2, design.md "상태: 글자 + 아이콘 하나") */
const TONE_ICON: Record<Tone, IconName> = { success: 'check', warn: 'alert', danger: 'alert', info: 'info' };

/** 상태 칩(누를 수 없음). blue: 기본 안내, gray: 덜 중요한 것, strong: 고른 것·대표. U-2: 칠한 칩 대신 옅은 바탕 + 진한 글자, 상태 색이면 아이콘을 함께 */
export function Tag({ children, tone = 'blue', icon }: { children: ReactNode; tone?: 'blue' | 'strong' | 'gray' | Tone; icon?: IconName }) {
  const look = tone === 'strong' ? 'border border-blue bg-card text-blue' : tone === 'gray' ? 'bg-tint2 text-muted' : tone === 'blue' ? 'bg-tint text-deep' : TONE_FILL[tone];
  const shown = icon ?? (tone === 'success' || tone === 'warn' || tone === 'danger' || tone === 'info' ? TONE_ICON[tone] : undefined);
  return (
    <span className={`${CHIP_FACE} ${look}`}>
      {shown && <Icon name={shown} size={16} />}
      {children}
    </span>
  );
}

/** 글자 옆의 작은 상태 표시(완료 ✓ 등). 색은 아이콘과 글자에만 */
export function Mark({ tone, icon, children }: { tone: Tone; icon: IconName; children?: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 text-caption font-semibold ${TONE_TEXT[tone]}`}>
      <Icon name={icon} size={16} />
      {children}
    </span>
  );
}

export function Note({ title, children, tone = 'warn' }: { title?: string; children: ReactNode; tone?: 'warn' | 'info' }) {
  return (
    <section className="rounded-card bg-band p-4 text-caption">
      {title && (
        <p className={`mb-1 flex items-center gap-2 text-body font-bold ${TONE_TEXT[tone]}`}>
          <Icon name={tone === 'warn' ? 'alert' : 'info'} />
          {title}
        </p>
      )}
      <div className="text-ink">{children}</div>
    </section>
  );
}

/** 목록 한 줄(D-018: 높이 64px, 왼쪽 이름·보조 한 줄, 오른쪽 값·›). 테두리 상자 대신 옅은 바탕, 마우스를 올리면 조금 진하게. U-2: 학부 색은 왼쪽 띠 대신 이름 앞 작은 점 */
export function Row({ index, title, sub, onClick, right, hue, guide }: { index?: number; title: ReactNode; sub?: ReactNode; onClick?: () => void; /** 사용 가이드 장면이 가리킬 이름(data-guide) */ guide?: string; /** 오른쪽 값(›는 늘 붙는다) */ right?: ReactNode; /** 왼쪽 띠 색(예: 가상 학생 고르기의 학부 구분) */ hue?: CategoryHue }) {
  return (
    <button type="button" onClick={onClick} data-guide={guide} className="hdh-press flex min-h-[64px] w-full items-center gap-4 rounded-card bg-band px-4 py-2 text-left hover:bg-tint">
      {index !== undefined && <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-tint text-caption font-bold tabular-nums text-deep">{index}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-body font-bold text-ink">
          {hue && <Dot className={CATEGORY[hue].solid} />}
          <span className="min-w-0">{title}</span>
        </span>
        {sub && <span className="block text-caption text-muted">{sub}</span>}
      </span>
      {right}
      <Icon name="chevron-right" className="flex-none text-muted" />
    </button>
  );
}

export function Cells({ cells }: { cells: { label: string; text: string; done: boolean }[] }) {
  return (
    <ul className="mt-2 grid grid-cols-3 gap-2">
      {cells.map((c) => (
        <li key={c.label} className="rounded-box bg-tint2 p-2 text-center">
          <span className="block text-caption text-muted">{c.label}</span>
          <span className="inline-flex items-center gap-1 text-body font-bold tabular-nums text-ink">
            {c.text}
            {c.done && <DrawCheck className="text-success" label={ko.ui.filled} />}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 작은 숫자 칸(라벨 + 값). 다 채웠으면 초록 체크 아이콘. onClick을 주면 칸 전체가 버튼 */
export function Stat({ label, value, sub, done = false, onClick, children }: { label: string; value: string; sub?: string | null; done?: boolean; onClick?: () => void; children?: ReactNode }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-1 text-caption text-muted">
        {label}
        {onClick && <Icon name="chevron-right" size={16} className="text-blue" />}
      </span>
      <span className="flex flex-wrap items-center gap-x-1 text-body font-bold tabular-nums text-ink">
        {value}
        {done && <DrawCheck className="text-success" label={ko.ui.filled} />}
      </span>
      {sub && <span className="block text-caption tabular-nums text-muted">{sub}</span>}
      {children}
    </>
  );
  const box = 'hdh-stat block h-full min-h-[64px] w-full rounded-box bg-band p-4 text-left';
  return onClick ? (
    <button type="button" onClick={onClick} className={`hdh-press hover:bg-tint ${box}`}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** 달성률 고리. percent가 null이면 "–" */
export function Gauge({ percent, label, sub, size = 80, hue }: { percent: number | null; label: string; sub?: string; size?: number; /** 고리마다 다른 색(D-011b). 없으면 입체 버튼과 같은 파랑 그러데이션 */ hue?: CategoryHue }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const ready = useAfterFirstPaint();
  const p = ready ? Math.max(0, Math.min(100, percent ?? 0)) : 0;
  const grad = `ring-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <figure className="flex flex-col items-center text-center" aria-label={`${label} ${percent ?? '-'}%`}>
      <svg viewBox="0 0 84 84" width={size} height={size} role="img" aria-hidden>
        {/* 진행 표시의 깊이(D-013 L-2): 빈 고리는 살짝 들어간 바탕(sunken + 안쪽 선), 채운 고리는 같은 파랑의 옅은 그러데이션 + 끝의 광택점 */}
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="[stop-color:var(--color-btn-top)]" />
            <stop offset="1" className="[stop-color:var(--color-btn-bottom)]" />
          </linearGradient>
        </defs>
        <circle cx="42" cy="42" r={r} fill="none" className="stroke-sunken" strokeWidth="8" />
        <circle cx="42" cy="42" r={r - 3.5} fill="none" className="stroke-line-soft" strokeWidth="1" />
        <circle cx="42" cy="42" r={r} fill="none" stroke={hue ? undefined : `url(#${grad})`} className={`hdh-ring ${hue ? RING[hue] : ''}`} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(p / 100) * c} ${c}`} transform="rotate(-90 42 42)" />
        <text x="42" y="48" textAnchor="middle" fontSize="18" fontWeight="800" className="fill-deep font-display tabular-nums">
          {percent === null ? '–' : `${percent}%`}
        </text>
      </svg>
      <figcaption className="mt-1 text-caption font-bold text-ink">{label}</figcaption>
      {sub && <span className="text-caption tabular-nums text-muted">{sub}</span>}
    </figure>
  );
}

export const STATUS_TEXT = { planned: '계획', enrolled: '신청함', done: '마침', dropped: '접음' } as const;
/** 교과 과목의 상태 글자(D-011b): 수강 중 */
const COURSE_STATUS_TEXT = { ...STATUS_TEXT, enrolled: '수강 중' } as const;
export function StatusPill({ status, onClick, course = false }: { status: keyof typeof STATUS_TEXT; onClick?: () => void; /** 교과 과목이면 "수강 중"(초록 점 + 글자) */ course?: boolean }) {
  const look = status === 'done' ? TONE_FILL.success : status === 'enrolled' ? (course ? 'border border-success-line bg-card text-ink' : TONE_FILL.info) : status === 'dropped' ? 'bg-tint2 text-muted line-through' : 'border border-line bg-card text-ink';
  const text = (course ? COURSE_STATUS_TEXT : STATUS_TEXT)[status];
  const face = (
    <span className={`${CHIP_FACE} ${look} ${onClick ? 'hdh-face' : ''}`}>
      {/* U-2: 장식 점 대신 아이콘(마침 ✓, 수강 중 달력) */}
      {status === 'done' && <Icon name="check" size={16} />}
      {course && status === 'enrolled' && <Icon name="calendar" size={16} className="text-success" />}
      {text}
    </span>
  );
  if (!onClick) return face;
  // 보이는 칩은 작게, 누르는 영역은 44px
  return (
    <button type="button" onClick={onClick} className="hdh-press inline-flex min-h-[44px] min-w-[44px] flex-none items-center justify-center" aria-label={`상태 ${STATUS_TEXT[status]}, 눌러서 바꾸기`}>
      {face}
    </button>
  );
}

export const KIND_TEXT = { course: '교과', credits: '교과', custom: '교과', activity: '비교과', program: '학사제도', external: '교외활동', overseas: '해외' } as const;
/** 항목 종류 칩(D-018): 옅은 회색 바탕 + 작은 색 점 + 글자. 색은 점에만 */
export function KindTag({ kind }: { kind: keyof typeof KIND_TEXT }) {
  const dot = kind === 'credits' || kind === 'custom' ? KIND_DOT.course : KIND_DOT[kind];
  return (
    <span className={`${CHIP_FACE} flex-none bg-band text-ink`}>
      <Dot className={dot} />
      {KIND_TEXT[kind]}
    </span>
  );
}

export function Select({ value, onChange, children, label, className = '' }: { value: string; onChange: (v: string) => void; children: ReactNode; label: string; className?: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} ${className}`}>
      {children}
    </select>
  );
}

/** 상태 표시 아이콘: met 충족, unmet 안 됨, self-check 본인 확인, info 안내 */
export function CondIcon({ status }: { status: 'met' | 'unmet' | 'self-check' | 'info' }) {
  const map = { met: ['check', TONE_FILL.success, '충족'], unmet: ['x', TONE_FILL.danger, '지금은 안 됨'], 'self-check': ['alert', TONE_FILL.warn, '본인 확인'], info: ['info', TONE_FILL.info, '안내'] } as const;
  const [icon, look, label] = map[status];
  return (
    <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${look}`} role="img" aria-label={label} title={label}>
      <Icon name={icon} size={16} />
    </span>
  );
}

/** 묻는 화면의 진행 표시(D-018): 맨 위 얇은 막대 + "1 / 3". 한 화면에 질문 하나, 아래 "다음" 하나와 함께 쓴다 */
export function StepProgress({ step, total, label }: { /** 1부터 */ step: number; total: number; label: string }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-label={label}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} aria-hidden className={`h-1 flex-1 rounded-full ${i < step ? 'bg-blue' : 'bg-line-soft'}`} />
        ))}
      </div>
      <p className="text-caption font-bold tabular-nums text-muted">{label}</p>
    </div>
  );
}

/** 불러오는 동안의 뼈대. 크기는 className으로 준다(예: h-6 w-40) */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`hdh-skeleton rounded-box bg-tint ${className}`} />;
}

/** 이수구분 칩(전공기초·전공필수·전공선택·교양필수·선택필수교양·일반선택). D-018: 옅은 회색 바탕 + 이수구분 색 점 + 글자(색은 점에만). 모르는 이름은 점 없이 */
export function CreditKindTag({ label, colorKey }: { label: string; /** 색 열쇠(D-011b). 학점 출처처럼 글자와 색 이름이 다를 때 */ colorKey?: string }) {
  const key = colorKey ?? creditLabelKey(label);
  return (
    <span className={`${CHIP_FACE} flex-none bg-band text-ink`}>
      {key && <Dot className={creditDotClass(key)} />}
      {label}
    </span>
  );
}

/** 색 점(필터 칩·범례). 뜻은 옆 글자가 전한다 */
export function Dot({ className }: { className: string }) {
  return <span aria-hidden className={`inline-block h-2 w-2 flex-none rounded-full ${className}`} />;
}

/**
 * 빈 화면·불러오는 중·오류 화면의 한 모양(D-018): 작은 그림 + 한 문장(무슨 일인지) + 보조 한 줄(지금 할 수 있는 것) + 버튼 하나.
 * 옅은 회색 바탕, 테두리 없음. art를 주면 아이콘 대신 직접 그린 일러스트(작게, 움직이지 않음). loading이면 화면 낭독기에 "불러오는 중"으로 알린다
 */
export function StateView({ title, text, action, icon = 'info', art, loading = false, guide }: { title: string; text?: string; action?: ReactNode; icon?: IconName; art?: IllustrationName; loading?: boolean; /** 빈 화면에 "1분 가이드 보기"를 둘 때 그 링크(features/guide GuideLink) */ guide?: ReactNode }) {
  return (
    <section className="flex flex-col items-center rounded-card bg-band px-6 py-10 text-center" role={loading ? 'status' : undefined} aria-live={loading ? 'polite' : undefined} data-state-view={loading ? 'loading' : 'message'}>
      {art ? <Illustration name={art} size={72} /> : <IconBadge icon={loading ? 'more' : icon} size="lg" />}
      <p className="mt-4 text-section text-deep">{title}</p>
      {text && <p className="measure mt-2 text-body text-muted">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
      {guide && <div className="mt-2">{guide}</div>}
    </section>
  );
}
/** 빈 화면·오류 화면(StateView와 같은 모양, 예전 이름) */
export const EmptyState = StateView;
/** 불러오는 중(StateView와 같은 모양): 작은 그림 + 한 문장 */
export function LoadingState({ title, text }: { title: string; text?: string }) {
  return <StateView loading title={title} text={text} />;
}

/**
 * 휴대폰 접힌 상세(K-5): 768px 미만에서는 제목 한 줄(+ 요약)만 보이고 누르면 펼친다. PC(768px 이상)는 늘 펼쳐 두고 접기 줄도 없다.
 * contents: 펼친 내용이 바깥 격자의 칸에 그대로 들어가게(PC 배치가 바뀌지 않게) display: contents로 둔다.
 */
export function MobileFold({ title, summary, children, defaultOpen = false, contents = false, always = false, className = '', ...rest }: { title: string; summary?: string; children: ReactNode; defaultOpen?: boolean; contents?: boolean; /** 모든 폭에서 접는다(AC-3 글 규칙: 설명·긴 목록은 한 번 눌러야 보임) */ always?: boolean; className?: string } & { [k: `data-${string}`]: string | undefined }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const wide = always ? '' : 'md:hidden';
  return (
    <div {...rest} className={`${always ? 'lg:col-span-2' : contents ? 'md:contents' : ''} ${className}`}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className={`hdh-lift hdh-card flex min-h-[48px] w-full items-center gap-2 rounded-card px-4 py-2 text-left ${wide} ${SURFACE[1]}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-bold text-ink">{title}</span>
          {summary && <span className="block text-caption text-muted">{summary}</span>}
        </span>
        <span className="flex flex-none items-center gap-1 text-chip font-bold text-blue">
          {open ? ko.ui.less : ko.ui.more}
          <Icon name="chevron-down" size={16} className="hdh-chevron" />
        </span>
      </button>
      <div id={id} data-open={open} className={always ? (open ? `mt-2 ${contents ? 'grid gap-4 lg:grid-cols-2' : ''}` : 'hidden') : `${open ? `mt-2 ${contents ? 'grid gap-4' : ''}` : 'hidden'} ${contents ? 'md:contents' : 'md:mt-0 md:block'}`}>
        {children}
      </div>
    </div>
  );
}

/**
 * 아이콘 배지(D-013): 둥근 사각 + 옅은 카테고리 색 바탕 + 진한 아이콘 + 위쪽 안쪽 밝은 선 한 줄.
 * 카드 제목, 더보기 기능 지도, 빈 화면, 상담 주제에 쓴다. 크기는 sm 32(아이콘 16) · md 40(20) · lg 48(24). 뜻은 옆 글자가 전하므로 화면 낭독기에는 숨긴다
 */
const BADGE_SIZE = { sm: ['h-8 w-8', 16], md: ['h-10 w-10', 20], lg: ['h-12 w-12', 24] } as const;
export function IconBadge({ icon, hue = 'blue', section, size = 'md', className = '' }: { icon: IconName; hue?: CategoryHue; /** 섹션 색(D-014). 주면 hue 대신 이 색 */ section?: SectionId; size?: keyof typeof BADGE_SIZE; className?: string }) {
  const [box, iconSize] = BADGE_SIZE[size];
  const c = section ? SECTION[section] : CATEGORY[hue];
  return (
    <span aria-hidden className={`inline-flex flex-none items-center justify-center rounded-box ${box} ${c.bg} ${c.text} ${className}`}>
      <Icon name={icon} size={iconSize} />
    </span>
  );
}

/** 켜고 끄기(D-013): 손잡이가 스프링으로 미끄러진다. state는 옆에 적는 상태 글자(켜짐·꺼짐 등) */
export function Switch({ checked, onChange, label, state, icon = 'info', disabled = false }: { checked: boolean; onChange: (on: boolean) => void; label: string; state: string; icon?: IconName; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-box px-2 text-left text-body font-semibold text-ink disabled:text-muted"
    >
      <Icon name={icon} />
      <span className="min-w-0 flex-1">{label}</span>
      <span className={`relative h-6 w-10 flex-none rounded-full ${checked ? 'bg-blue' : 'bg-field'}`} aria-hidden>
        <span className={`hdh-knob absolute left-1 top-1 h-4 w-4 rounded-full bg-card ${checked ? 'translate-x-4' : ''}`} />
      </span>
      <span className="text-caption text-muted">{state}</span>
    </button>
  );
}
