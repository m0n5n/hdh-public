'use client';

// 로드맵 색 안내(D-011b 색 뜻 그대로, D-015에서 쓰는 자리만 줄임): 이수구분 점 · 단위 띠 · 항목 종류 점 · 상태 글자 · 학년 띠.
// 더보기 시트 › 보기 설정 › 색 안내에서 펼친다. 색만으로 뜻을 전하지 않게 점마다 글자를 함께 쓴다.
import { ko } from '@/content/ko';
import { CATEGORY, NEUTRAL_DOT, creditDotClass } from '@/components/palette';
import { Dot, KIND_TEXT } from '@/components/ui';
import type { CategoryHue } from '@/lib/curriculum/hues';

const KINDS = [
  ['major-basic', '전공기초'],
  ['major-required', '전공필수'],
  ['major-elective', '전공선택'],
  ['liberal', '교양'],
  ['free', '일반선택'],
] as const;
const ITEM_KINDS = ['activity', 'program', 'external', 'overseas'] as const;

export function ColorLegendBody({ units }: { units: { hue: CategoryHue; label: string }[] }) {
  const q = ko.colorLegend;
  const title = 'mr-1 text-caption font-bold text-ink';
  return (
    <div className="space-y-2 text-caption">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className={title}>{q.creditKind}</span>
        {KINDS.map(([key, label]) => (
          <span key={key} className="inline-flex items-center gap-1 text-ink">
            <Dot className={creditDotClass(key)} />
            <b>{ko.roadmapSimple.short[label]}</b> {label}
          </span>
        ))}
      </div>
      {units.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className={title}>{q.unit}</span>
          {units.map((u) => (
            <span key={u.label} className="inline-flex items-center gap-1 text-ink">
              <span aria-hidden className={`inline-block h-4 w-1 rounded-full ${CATEGORY[u.hue].solid}`} />
              {u.label}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className={title}>{q.kinds}</span>
        {ITEM_KINDS.map((k) => (
          <span key={k} className="inline-flex items-center gap-1 text-ink">
            <Dot className={NEUTRAL_DOT} />
            {KIND_TEXT[k]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 text-ink">
          <Dot className={NEUTRAL_DOT} />
          {q.source}
        </span>
      </div>
      <p className="text-ink">
        <span className={title}>{q.status}</span>
        {q.statusText}
      </p>
      <p className="text-muted">{q.year}</p>
    </div>
  );
}
