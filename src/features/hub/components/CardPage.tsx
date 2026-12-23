'use client';

// 카드 화면(AK-1 간소화): 로드맵 › 비교하기 · 졸업요건 › 만약에 · 전체 메뉴 › 더 보기.
// 예전 탭 여러 개를 카드 한 장씩으로 모았다. 카드를 누르면 그 기능 화면으로 간다(기능 코드는 그대로, 들어가는 길만 바뀜).
// 카드 목록은 features/hub/wayfinding.ts cardPage 한 곳. 문구는 ko.cardPages와 기능 목록(src/data/guide/features.json)
// AL-2: 카드의 "내 결과 한 줄"은 화면을 그린 뒤에 계산 묶음(../cardResults)을 불러와 채운다.
import { useEffect, useState } from 'react';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Icon } from '@/components/icons';
import { PageHeader } from '@/components/page';
import { pathOf } from '@/features/demo/appContext';
import { cardPage, type CardPageId } from '../wayfinding';
import type { CardResultId } from '../cardResults';

const HAS_RESULT: Record<CardPageId, readonly CardResultId[]> = { 'roadmap-compare': ['change'], whatif: ['navigate', 'retake'], lab: [] };

/** 카드마다 내 결과 한 줄. 화면을 그린 뒤에 하나씩 계산한다(먼저 센 카드부터 채워진다) */
function useCardResults(id: CardPageId): Partial<Record<string, string>> {
  const { student, representative, assessment } = useApp();
  const [out, setOut] = useState<Partial<Record<string, string>>>({});
  useEffect(() => {
    let live = true;
    void (async () => {
      if (HAS_RESULT[id].length === 0) return;
      const [{ cardResult }, { cur }] = await Promise.all([import('../cardResults'), import('@/features/demo/data')]);
      for (const c of HAS_RESULT[id]) {
        await new Promise((r) => window.setTimeout(r, 0));
        if (!live) return;
        const text = cardResult(c, { student, representative, assessment, cur });
        setOut((o) => ({ ...o, [c]: text }));
      }
    })();
    return () => {
      live = false;
    };
  }, [id, student, representative, assessment]);
  return out;
}

export function CardPage({ id }: { id: CardPageId }) {
  const { go, isDept } = useApp();
  const results = useCardResults(id);
  const t = ko.cardPages[id];
  const cards = cardPage(id, isDept);
  return (
    <div>
      <PageHeader title={t.title} />
      <p className="mb-6 text-body font-semibold text-ink" data-main-content>
        {t.lead}
      </p>
      <ul aria-label={t.title} className="grid gap-3 md:grid-cols-2 lg:gap-4" data-card-page={id}>
        {cards.map((c) => (
          <li key={c.to}>
            <a
              href={pathOf(c.to)}
              onClick={(e) => {
                e.preventDefault();
                go(c.to);
              }}
              className="hdh-press flex h-full min-h-[96px] w-full flex-col items-start gap-1 rounded-card bg-band p-4 text-left hover:bg-tint lg:p-6"
              data-card-item={c.to}
            >
              <span className="flex items-center gap-2 text-section text-deep">
                <Icon name={c.icon} size={24} className="flex-none text-blue" />
                {c.name}
              </span>
              <span className="text-caption text-muted">{c.desc}</span>
              {(HAS_RESULT[id] as readonly string[]).includes(c.to) && (
                <span data-card-result={c.to} className="mt-1 min-h-6 text-body font-semibold text-ink">
                  <span className="sr-only">{ko.cardPages.result.label}: </span>
                  {results[c.to] ?? <span className="font-normal text-muted">{ko.cardPages.result.waiting}</span>}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
