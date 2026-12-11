'use client';

// 차트(D-014): 라이브러리 없이 직접 그린다. 값은 모두 viewModel이 만들고, 여기서는 길이(비율)만 정한다.
// 규칙: 한 팔레트 · 범례 대신 막대 옆 이름 · 격자선 최소(목표선·한도선만) · 숫자 tabular-nums · 색만으로 뜻을 전하지 않기(계획은 빗금 + "계획" 글자, 사라지는 포인트는 빗금 + 글자)
// · 휴대폰에서 가로 스크롤 없이(막대 폭은 칸 수로 나눈다). 막대는 같은 칸에 맞추기 쉬운 HTML 막대(transform으로 자란다).
import type { CSSProperties } from 'react';
import { STAGGER_MAX, useAfterFirstPaint } from './motion';
import { Icon } from './icons';

const pct = (v: number, max: number): string => `${max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0}%`;
const revealStyle = (i: number): CSSProperties => ({ '--reveal-i': Math.min(i, STAGGER_MAX) }) as CSSProperties;

// ---------- 학기별 학점(쌓은 막대) ----------

export interface StackBar {
  key: string;
  label: string;
  past: boolean;
  /** 아래부터 쌓는 조각(전공·교양·일반선택 순) */
  parts: { key: string; value: number }[];
  total: number;
  cap: number | null;
  aria: string;
}

/** 조각 색(한 팔레트: 전공 파랑 · 교양 초록 · 일반선택 회색). 계획 학기는 같은 색을 옅게 + 빗금 */
const PART_FILL: Record<string, { solid: string; soft: string }> = {
  major: { solid: 'bg-cat-blue-solid', soft: 'bg-cat-blue-line' },
  liberal: { solid: 'bg-cat-green-solid', soft: 'bg-cat-green-line' },
  free: { solid: 'bg-muted', soft: 'bg-line' },
};

export function StackedTermBars({ bars, max, partNames, pastLabel, plannedLabel, capLabel }: { bars: StackBar[]; max: number; partNames: Record<string, string>; pastLabel: string; plannedLabel: string; capLabel: (n: number) => string }) {
  const firstPlanned = bars.findIndex((b) => !b.past);
  const nonZero = (b: StackBar) => b.parts.filter((p) => p.value > 0).length;
  const last = bars.reduce<StackBar | undefined>((best, b) => (b.total > 0 && (!best || nonZero(b) >= nonZero(best)) ? b : best), undefined);
  // 막대 옆 이름: 조각이 가장 많은 막대(같으면 뒤쪽)의 조각 가운데 높이. 서로 너무 붙으면(12% 안) 위로 민다
  const names: { key: string; at: number }[] = [];
  if (last) {
    let acc = 0;
    for (const p of last.parts) {
      if (p.value <= 0) continue;
      let at = ((acc + p.value / 2) / max) * 100;
      const prev = names.at(-1);
      if (prev && at - prev.at < 12) at = prev.at + 12;
      names.push({ key: p.key, at });
      acc += p.value;
    }
  }
  const cap = firstPlanned >= 0 ? bars[firstPlanned].cap : null;
  return (
    <div>
      {/* 그림 칸: 위쪽 여백(pt-6)은 막대 끝 숫자 자리. 막대 높이는 안쪽 높이에 대한 비율 */}
      <div className="flex h-44 gap-1 pt-6 sm:gap-2">
        {bars.map((b, i) => (
          <div key={b.key} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" role="img" aria-label={b.aria}>
            <div className="relative flex w-full max-w-10 flex-col items-center justify-end" style={{ height: pct(b.total, max) }}>
              <span className="absolute bottom-full mb-1 whitespace-nowrap text-small font-bold tabular-nums text-ink">{b.total}</span>
              <div className="hdh-grow-y flex h-full w-full flex-col-reverse overflow-hidden rounded-t-chip" style={revealStyle(i)}>
                {b.parts.map((p) =>
                  p.value > 0 ? <span key={p.key} className={`block w-full ${b.past ? PART_FILL[p.key]?.solid : `${PART_FILL[p.key]?.soft} hdh-hatch`}`} style={{ height: pct(p.value, b.total) }} /> : null,
                )}
              </div>
            </div>
            {b.cap !== null && <span aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-ink/50" style={{ bottom: pct(b.cap, max) }} />}
          </div>
        ))}
        {last && (
          <div aria-hidden className="relative h-full w-14 flex-none sm:w-16">
            {names.map((n) => (
              <span key={n.key} className="absolute left-0 inline-flex translate-y-1/2 items-center gap-1 whitespace-nowrap text-small font-semibold text-ink" style={{ bottom: `${n.at}%` }}>
                <span aria-hidden className={`h-2 w-2 flex-none rounded-full ${PART_FILL[n.key]?.solid}`} />
                {partNames[n.key]}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1 flex gap-1 border-t border-line pt-1 sm:gap-2">
        {bars.map((b) => (
          <span key={b.key} aria-hidden className={`min-w-0 flex-1 truncate text-center text-small tabular-nums ${b.past ? 'text-ink' : 'text-muted'}`}>
            {b.label}
          </span>
        ))}
        {last && <span aria-hidden className="w-14 flex-none sm:w-16" />}
      </div>
      {/* 이수 / 계획 / 한도(색만으로 가르지 않게 글자로) */}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-small font-semibold">
        {firstPlanned !== 0 && (
          <span className="inline-flex items-center gap-1 text-ink">
            <span aria-hidden className="h-2 w-4 rounded-chip bg-cat-blue-solid" />
            {pastLabel}
          </span>
        )}
        {firstPlanned >= 0 && (
          <span className="inline-flex items-center gap-1 text-muted">
            <span aria-hidden className="hdh-hatch h-2 w-4 rounded-chip bg-cat-blue-line" />
            {plannedLabel}
          </span>
        )}
        {cap !== null && (
          <span className="inline-flex items-center gap-1 text-muted">
            <span aria-hidden className="w-4 border-t-2 border-dashed border-ink/50" />
            {capLabel(cap)}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------- 비교과 포인트(누적 막대 + 이월 화살표 + 사라짐 빗금 + 목표선) ----------

export interface PointsBar {
  key: string;
  label: string;
  /** 이 학기까지 누적(인정분만) */
  cumulative: number;
  /** 이 학기에 인정된 포인트(누적의 위 조각) */
  recognized: number;
  /** 한도를 넘겨 사라지는 포인트(막대 위 빗금) */
  lost: number;
  /** 다음 학기로 넘어가는 포인트(화살표) */
  carriedOut: number;
  aria: string;
  /** 첫 막대(지금까지): 한 덩어리 */
  now?: boolean;
}

export function PointsBars({ bars, target, targetLabel, lostLabel, carryLabel }: { bars: PointsBar[]; target: number; targetLabel: string; lostLabel: (n: number) => string; carryLabel: (n: number) => string }) {
  const max = Math.max(target * 1.15, ...bars.map((b) => b.cumulative + b.lost)) || 1;
  return (
    <div>
      <div className="flex h-48 gap-1 pt-6 sm:gap-2">
        <div className="relative flex h-full min-w-0 flex-1 gap-1 sm:gap-2">
          {/* 목표선(800): 그림 칸 전체를 가로지르는 점선 하나 */}
          <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-deep/60" style={{ bottom: pct(target, max) }} />
          {bars.map((b, i) => {
            const base = b.cumulative - b.recognized;
            const whole = b.cumulative + b.lost;
            return (
              <div key={b.key} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" role="img" aria-label={b.aria}>
                <div className="relative flex w-full max-w-10 flex-col justify-end" style={{ height: pct(whole, max) }}>
                  <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-small font-bold tabular-nums text-ink">{b.cumulative}</span>
                  <div className="hdh-grow-y flex h-full w-full flex-col-reverse overflow-hidden rounded-t-chip" style={revealStyle(i)}>
                    {base > 0 && <span className="block w-full bg-blue-soft" style={{ height: pct(base, whole) }} />}
                    {b.recognized > 0 && <span className="block w-full bg-blue" style={{ height: pct(b.recognized, whole) }} />}
                    {b.lost > 0 && <span className="hdh-hatch block w-full border border-danger bg-danger-bg" style={{ height: pct(b.lost, whole) }} />}
                  </div>
                </div>
                {b.carriedOut > 0 && i < bars.length - 1 && (
                  <span aria-hidden className="absolute bottom-4 right-0 z-10 flex translate-x-1/2 items-center rounded-full bg-card text-blue">
                    <Icon name="chevron-right" size={16} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {/* 목표선 이름: 막대와 겹치지 않게 오른쪽 칸에 */}
        <div aria-hidden className="relative h-full w-14 flex-none">
          <span className="absolute left-0 translate-y-1/2 whitespace-nowrap text-small font-bold tabular-nums text-deep" style={{ bottom: pct(target, max) }}>
            {targetLabel}
          </span>
        </div>
      </div>
      <div className="mt-1 flex gap-1 border-t border-line pt-1 sm:gap-2">
        {bars.map((b) => (
          <span key={b.key} aria-hidden className="flex min-w-0 flex-1 flex-col items-center">
            <span className={`w-full truncate text-center text-small tabular-nums ${b.now ? 'font-bold text-ink' : 'text-muted'}`}>{b.label}</span>
            {(b.lost > 0 || b.carriedOut > 0) && <span className={`w-full truncate text-center text-small tabular-nums ${b.lost > 0 ? 'text-danger' : 'text-blue'}`}>{b.lost > 0 ? lostLabel(b.lost) : carryLabel(b.carriedOut)}</span>}
          </span>
        ))}
        <span aria-hidden className="w-14 flex-none" />
      </div>
    </div>
  );
}

// ---------- 가로 막대 두 줄(역량 6개: 교과·비교과) ----------

export interface PairRow {
  id: string;
  name: string;
  a: { ratio: number; text: string };
  b: { ratio: number; text: string };
  /** 진한 색(역량 색) */
  solid: string;
}

export function PairBars({ rows, aLabel, bLabel }: { rows: PairRow[]; aLabel: string; bLabel: string }) {
  const ready = useAfterFirstPaint();
  const bar = (ratio: number, cls: string, label: string, text: string) => (
    <div className="flex min-h-[24px] items-center gap-2">
      <span className="w-12 flex-none text-small text-muted">{label}</span>
      <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-sunken">
        <div className={`hdh-bar h-full w-full rounded-full ${cls}`} style={{ transform: `scaleX(${ready ? ratio : 0})` }} />
      </div>
      <b className="w-14 flex-none text-right text-small tabular-nums text-ink">{text}</b>
    </div>
  );
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.id}>
          {/* 목록 항목 안에 그림 역할을 둔다(li에 role=img를 주면 목록 구조가 깨진다, M-6 axe) */}
          <div role="img" aria-label={`${r.name}: ${aLabel} ${r.a.text}, ${bLabel} ${r.b.text}`}>
            <p className="text-caption font-bold text-ink">{r.name}</p>
            {bar(r.a.ratio, r.solid, aLabel, r.a.text)}
            {/* 비교과 줄은 같은 색에 빗금을 얹어 색 없이도 두 줄을 가른다 */}
            {bar(r.b.ratio, `${r.solid} hdh-hatch`, bLabel, r.b.text)}
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---------- 판별 막대(비교함: 같은 축) ----------

export function AxisBars({ rows, max, target, targetLabel }: { rows: { id: string; name: string; value: number; text: string; base: boolean }[]; max: number; target: number; targetLabel: string }) {
  const ready = useAfterFirstPaint();
  return (
    <div className="relative">
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,7rem)_1fr] items-center gap-2 sm:grid-cols-[minmax(0,10rem)_1fr]">
            <span className={`truncate text-caption ${r.base ? 'font-bold text-deep' : 'font-semibold text-ink'}`}>{r.name}</span>
            <div className="relative flex items-center gap-2">
              <div className="relative h-4 min-w-0 flex-1 rounded-full bg-sunken">
                <div className={`hdh-bar absolute inset-y-0 left-0 rounded-full ${r.base ? 'bg-blue' : 'bg-blue-soft'}`} style={{ width: pct(r.value, max), transform: `scaleX(${ready ? 1 : 0})` }} />
                <span aria-hidden className="absolute -inset-y-1 border-l-2 border-dashed border-deep/60" style={{ left: pct(target, max) }} />
              </div>
              <b className="w-20 flex-none text-right text-small tabular-nums text-ink">{r.text}</b>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-right text-small text-muted">
        <span aria-hidden className="mr-1 inline-block h-3 border-l-2 border-dashed border-deep/60 align-middle" />
        {targetLabel}
      </p>
    </div>
  );
}
