'use client';

// 공통 레이아웃 부품(D-016 P-2). P-3~P-5는 화면을 이 부품으로만 짠다. 사용법은 docs/design-changelog.md D-016 "부품".
// - PageHeader   화면 머리: 아이콘·제목·주요 버튼 1개·더보기·ⓘ(기준·출처 시트). PageTitle(ui.tsx)을 감싼다
// - PageGrid     PC(1024px 이상) 12열: 주 내용 8열 + 보조 4열(sticky). 휴대폰은 1열
// - Section      구역(D-017): 제목 + 얇은 구분선 + 내용(카드 없음이 기본). collapsible이면 제목 줄을 눌러 접고 편다
// - DataTable    표(D-017): PC는 표, 휴대폰(768px 미만)은 한 줄 목록
// - ListRow      목록 한 줄: 아이콘·이름·숫자·›. 높이 44px 이상, data-list-row
// - SummaryNumber 큰 숫자 + 단위(가운데 정렬은 이것만)
// - Sheet        시트(./sheet 그대로: 포커스 이동·Esc·바깥 누르기·뒤로 가기로 닫기)
// 간격은 8의 배수만(Tailwind 2=8px · 4=16px · 6=24px · 8=32px). 휴대폰 좌우 여백·카드 사이·카드 안 16px. 색·모서리·면은 tokens.css와 SURFACE.
import { useId, useState, type ReactNode } from 'react';
import { ko } from '@/content/ko';
import { Icon, type IconName } from './icons';
import { Collapse, PageTitle, SURFACE } from './ui';

export { Sheet, useSheetState } from './sheet';
export { InfoButton } from './pageInfo';

/**
 * 화면 머리. primary는 주요 버튼 하나, more는 더보기(⋯) 단추를 눌렀을 때 할 일(시트·드롭다운은 부르는 쪽이 연다).
 * 경로·섹션 띠·제목 아이콘·ⓘ는 PageTitle과 같다. sub는 휴대폰에서 숨기는 것이 기본(글자 줄이기)
 */
export function PageHeader({ title, beside, sub, primary, more, crumb }: { title: string; /** 제목 바로 옆(예: 로드맵 고르기) */ beside?: ReactNode; sub?: string; primary?: ReactNode; more?: { onClick: () => void; label?: string }; crumb?: string }) {
  const right =
    primary || more ? (
      <div className="flex items-center gap-2">
        {primary}
        {more && (
          <button type="button" onClick={more.onClick} aria-label={more.label ?? ko.ui.menu} title={more.label ?? ko.ui.menu} className="hdh-press inline-flex h-11 w-11 flex-none items-center justify-center rounded-full text-ink">
            <Icon name="more" size={20} />
          </button>
        )}
      </div>
    ) : undefined;
  return <PageTitle title={title} beside={beside} sub={sub} subClass="hidden md:block" right={right} crumb={crumb} />;
}

/** PC 12열 틀: 주 내용 8열 + 보조 4열(sticky, 스크롤을 따라온다). aside가 없으면 12열 전체. 휴대폰은 1열(보조 열은 주 내용 아래) */
export function PageGrid({ children, aside, asideLabel, asideOnMobile = false, stack = true }: { children: ReactNode; aside?: ReactNode; asideLabel?: string; /** 휴대폰에서도 보조 열을 주 내용 아래에 보이기(기본: PC에서만) */ asideOnMobile?: boolean; /** 주 내용 칸 사이 16px(기본). 칸마다 바깥 여백을 직접 주는 옛 화면은 false */ stack?: boolean }) {
  const main = `min-w-0 ${stack ? 'space-y-4' : ''}`;
  if (!aside) return <div className={main}>{children}</div>;
  return (
    <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6" data-page-grid>
      <div className={`${main} lg:col-span-8`}>{children}</div>
      <aside aria-label={asideLabel} className={`no-print min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-4 ${asideOnMobile ? 'mt-4 lg:mt-0' : 'hidden lg:block'}`}>
        {aside}
      </aside>
    </div>
  );
}

/**
 * 구역(D-017 홈페이지형): 기본은 카드 없이 "구역 제목 + 얇은 구분선 + 내용". card면 테두리 상자 하나(그림자 없음, 표·목록을 묶을 때만).
 * 구역 사이 여백은 부르는 쪽이 SECTION_GAP(PC 64, 휴대폰 40)으로. 카드 안에 Section(card)을 또 넣지 않는다(카드 안 카드 금지).
 * collapsible: 제목 줄 전체가 펼치기 단추(44px), 기본 접힘(defaultOpen으로 바꿈). summary는 접혔을 때 제목 옆 짧은 값.
 * band: 구역 바탕을 아주 옅은 회색(band)으로(흰색과 번갈아 쓸 때)
 */
export function Section({ title, icon, right, children, collapsible = false, defaultOpen = false, summary, card = false, compact = false, band = false, className = '', guide }: { /** 사용 가이드 장면이 가리킬 이름(data-guide) */ guide?: string; title: string; icon?: IconName; right?: ReactNode; children: ReactNode; collapsible?: boolean; defaultOpen?: boolean; summary?: string; card?: boolean; /** 목록 안의 접힌 한 줄(D-016 P-5): 제목을 ListRow와 같은 본문 굵게로, 요약 값은 오른쪽 */ compact?: boolean; band?: boolean; className?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const face = card ? `rounded-card p-4 lg:p-6 ${SURFACE[1]}` : band ? 'rounded-card bg-band p-4 lg:p-6' : '';
  // D-018: 구역 제목 아래 선은 뺐다(구역은 여백으로 나눈다). 목록 안의 접힌 한 줄도 선 없음
  const rule = '';
  const head = (
    <span className={`flex min-w-0 items-center gap-2 ${compact ? 'flex-1' : ''}`}>
      {icon && <Icon name={icon} size={20} className="flex-none text-deep" />}
      <span className={compact ? 'min-w-0 flex-1 truncate text-body font-semibold text-ink' : 'min-w-0 text-section text-deep'}>{title}</span>
      {summary && collapsible && (compact ? <span className="flex-none text-body font-bold tabular-nums text-deep">{summary}</span> : !open && <span className="text-caption tabular-nums text-muted">{summary}</span>)}
    </span>
  );
  return (
    <section className={`${face} ${className}`} data-section data-fold={collapsible && !compact && !face ? '' : undefined} data-guide={guide}>
      {collapsible ? (
        <h2 className={rule}>
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className={`hdh-press flex min-h-[44px] w-full items-center justify-between gap-2 text-left ${compact ? 'px-2' : ''}`}>
            {head}
            <Icon name="chevron-down" size={20} className="hdh-chevron flex-none text-muted" />
          </button>
        </h2>
      ) : (
        <div className={`flex min-h-[44px] items-center justify-between gap-2 ${rule}`}>
          <h2 className="min-w-0">{head}</h2>
          {right}
        </div>
      )}
      {collapsible ? (
        <Collapse open={open} id={id} className={compact ? 'pt-2' : 'pt-4'}>
          {children}
        </Collapse>
      ) : (
        <div className="pt-4">{children}</div>
      )}
    </section>
  );
}

/** 구역 사이 여백(D-018): PC 64px, 휴대폰 40px. 구역을 쌓는 부모에 준다 */
export const SECTION_GAP = 'space-y-10 lg:space-y-16';

/**
 * 목록 한 줄(아이콘·이름·숫자·›). onClick이 있으면 줄 전체가 단추. 그림자·기울기 없음(D-016: 목록 항목마다의 입체는 뺀다).
 * 목록은 <ul>로 감싸고 ListRow를 <li> 안에 둔다(as="li"면 그대로 li)
 */
export function ListRow({ icon, title, value, sub, onClick, tone, as: As = 'div' }: { icon?: IconName; title: ReactNode; /** 오른쪽 숫자·짧은 값 */ value?: ReactNode; /** 이름 아래 짧은 보조 줄(필요할 때만) */ sub?: ReactNode; onClick?: () => void; tone?: 'warn' | 'danger' | 'success'; as?: 'div' | 'li' }) {
  const iconTone = tone === 'warn' ? 'text-warn' : tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : 'text-deep';
  const body = (
    <>
      {icon && <Icon name={icon} size={20} className={`flex-none ${iconTone}`} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold text-ink">{title}</span>
        {sub && <span className="block truncate text-caption text-muted">{sub}</span>}
      </span>
      {value !== undefined && <span className="flex-none text-body font-bold tabular-nums text-deep">{value}</span>}
      {onClick && <Icon name="chevron-right" size={20} className="flex-none text-muted" />}
    </>
  );
  const row = 'flex min-h-[56px] w-full items-center gap-2 px-2 py-2 text-left';
  return (
    <As data-list-row className="border-b border-line-soft last:border-b-0">
      {onClick ? (
        <button type="button" onClick={onClick} className={`hdh-press rounded-box hover:bg-band ${row}`}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </As>
  );
}

/** 큰 숫자 + 단위(예: "75" + "/ 130학점"). label은 숫자 위 짧은 라벨(명사, 예: "남은 학점") */
export function SummaryNumber({ value, unit, label, center = false }: { value: ReactNode; unit?: string; label?: string; center?: boolean }) {
  return (
    <div className={center ? 'text-center' : ''} data-summary-number>
      {label && <p className="text-caption font-semibold text-muted">{label}</p>}
      <p className={`inline-flex items-baseline gap-1 tabular-nums ${center ? 'justify-center' : ''}`}>
        <span className="font-display text-display text-deep lg:text-display-lg">{value}</span>
        {unit && <span className="text-body font-semibold text-muted">{unit}</span>}
      </p>
    </div>
  );
}

export interface DataColumn<T> {
  key: string;
  /** 열 머리 글자 */
  label: string;
  cell: (row: T) => ReactNode;
  /** 숫자 열은 오른쪽 정렬 */
  align?: 'left' | 'right';
  /** 열 폭 등(th·td에 같이) */
  className?: string;
  /** 휴대폰 한 줄 목록에서 뺄 열(이름 열과 겹치는 짧은 칸 등) */
  hideOnMobile?: boolean;
}

/**
 * 표(D-017): PC(768px 이상)는 <table>(머리 줄 + 얇은 가로선), 휴대폰은 한 줄 목록(첫 열 = 이름, 나머지는 오른쪽에 이어서).
 * 줄 안의 단추(과목 시트 열기 등)는 cell에서 직접 넣는다. 두 모양을 함께 그리고 CSS로 하나만 보인다(숨은 쪽은 화면 낭독기에도 빠진다).
 * mobileRow를 주면 휴대폰 한 줄을 그 함수로 그린다(끌어 옮기기처럼 줄 전체가 하나의 부품일 때)
 */
export function DataTable<T>({ caption, columns, rows, rowKey, mobileRow, empty, captionHidden = true }: { caption: string; columns: DataColumn<T>[]; rows: T[]; rowKey: (row: T) => string; mobileRow?: (row: T) => ReactNode; empty?: ReactNode; /** 표 제목을 화면 낭독기에만(구역 제목이 이미 있을 때) */ captionHidden?: boolean }) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  const align = (c: DataColumn<T>) => (c.align === 'right' ? 'text-right' : 'text-left');
  return (
    <div data-table>
      <table className="hidden w-full border-collapse text-body md:table">
        <caption className={captionHidden ? 'sr-only' : 'pb-2 text-left text-caption font-bold text-muted'}>{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-3 py-3 text-caption font-bold text-muted ${align(c)} ${c.className ?? ''}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-line-soft last:border-b-0" data-table-row>
              {columns.map((c, i) => {
                const Cell = i === 0 ? 'th' : 'td';
                return (
                  <Cell key={c.key} scope={i === 0 ? 'row' : undefined} className={`h-[52px] px-3 py-3 align-middle text-body ${i === 0 ? 'font-semibold text-ink' : 'text-ink'} ${align(c)} ${c.className ?? ''}`}>
                    {c.cell(r)}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul aria-label={caption} className="md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} data-list-row className="border-b border-line-soft last:border-b-0">
            {mobileRow ? (
              mobileRow(r)
            ) : (
              <div className="flex min-h-[56px] items-center gap-2 px-2 py-2">
                <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{columns[0].cell(r)}</span>
                {columns.slice(1).filter((c) => !c.hideOnMobile).map((c) => (
                  <span key={c.key} className="flex-none text-caption tabular-nums text-muted">
                    {c.cell(r)}
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
