'use client';

// "대학원과 이어져요" 작은 칩: 가까운 일반대학원 학과가 있는 트랙·학과에만 붙이고, 누르면 대학원 갈까?(/grad)로 간다.
// 붙일지는 lib/grad linksToGrad(데이터의 가까운 학부 단위, HDH 추정)가 정한다.
import { ko } from '@/content/ko';
import { Tag } from '@/components/ui';
import { cur, useApp } from '@/features/demo/state';
import { linksToGrad } from '../viewModel';

export function GradChip({ unitId }: { unitId: string | undefined | null }) {
  const { go } = useApp();
  if (!linksToGrad(unitId)) return null;
  return (
    <button type="button" onClick={() => go('grad')} className="hdh-press inline-flex min-h-[44px] items-center" aria-label={`${ko.grad.chip}: ${ko.grad.menu}`}>
      <Tag tone="gray" icon="compass">
        {ko.grad.chip}
      </Tag>
    </button>
  );
}

/** 진로 화면: 내 전공 가운데 대학원과 이어지는 단위 이름과 칩. 하나도 없으면 그리지 않는다 */
export function GradLinks({ units }: { units: (string | undefined | null)[] }) {
  const ids = [...new Set(units.filter((u): u is string => !!u && linksToGrad(u)))];
  if (ids.length === 0) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {ids.map((id) => (
        <span key={id} className="inline-flex items-center gap-1 text-caption text-ink">
          {cur.units.get(id)?.name ?? id}
          <GradChip unitId={id} />
        </span>
      ))}
    </div>
  );
}
