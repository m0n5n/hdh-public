'use client';

// 작은 축하(D-014): 화면 전체를 덮지 않고, 한 번만.
// - useFirstTime(key, when): when이 처음 참이 된 순간 한 번만 true(브라우저 저장소에 key를 기억). 저장이 막혀도 이번 화면에서는 한 번만
// - Stars: 홈 hero 안에서만 작은 별 6개가 흩어졌다 사라진다(celebrate 500ms)
// - FlipBadge: 요건을 처음 다 채운 카드의 배지가 한 번 뒤집히며 "채움" 면이 보이고 옅은 빛이 지나간다(slow 400ms)
// 움직임 줄이기면 별·뒤집기를 그리지 않는다(기억은 그대로 남겨 다음에 다시 하지 않는다).
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useReducedMotion } from './motion';
import { store } from '@/components/storage';

const PREFIX = 'hdh-once:';
const memory = new Set<string>();

function seen(key: string): boolean {
  if (memory.has(key)) return true;
  try {
    return store.getItem(PREFIX + key) === '1';
  } catch {
    return false;
  }
}
function remember(key: string) {
  memory.add(key);
  try {
    store.setItem(PREFIX + key, '1');
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에서만 기억한다
  }
}

/** when이 처음 참이 된 순간 한 번만 true. 같은 key로는 다시 true가 되지 않는다 */
export function useFirstTime(key: string, when: boolean): boolean {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!when || seen(key)) return;
    remember(key);
    const id = requestAnimationFrame(() => setPlay(true));
    return () => cancelAnimationFrame(id);
  }, [key, when]);
  return play;
}

/** 별 여섯 개가 흩어지는 방향(가운데에서 떨어지는 거리, 디자인 기준 8px 단위) */
const STAR_VECTORS: [number, number][] = [
  [0, -48],
  [40, -24],
  [40, 24],
  [0, 48],
  [-40, 24],
  [-40, -24],
];

/** 홈 hero 안의 작은 별 6개. 부모는 position: relative. 화면 낭독기에는 label을 한 번 알린다 */
export function Stars({ play, label }: { play: boolean; label: string }) {
  const reduced = useReducedMotion();
  if (!play) return null;
  return (
    <>
      <span role="status" className="sr-only">
        {label}
      </span>
      {!reduced && (
        <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {STAR_VECTORS.map(([x, y], i) => (
            <svg key={i} viewBox="0 0 24 24" width={16} height={16} className="hdh-star absolute fill-[var(--color-cat-amber-solid)]" style={{ '--star-x': `${x}px`, '--star-y': `${y}px` } as CSSProperties}>
              <path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7Z" />
            </svg>
          ))}
        </span>
      )}
    </>
  );
}

/** 요건 배지: flip이 참이면 한 번 뒤집히며 나타나고 옅은 빛이 지나간다 */
export function FlipBadge({ flip, children }: { flip: boolean; children: ReactNode }) {
  return <span className={`inline-flex rounded-chip ${flip ? 'hdh-flip' : ''}`}>{children}</span>;
}
