'use client';

// 카드 화면(AK-1 간소화): 로드맵 › 비교하기 · 졸업요건 › 만약에 · 더 보기 › 실험실.
// 예전 탭 여러 개를 카드 한 장씩으로 모았다. 카드를 누르면 그 기능 화면으로 간다(기능 코드는 그대로, 들어가는 길만 바뀜).
// 카드 목록은 features/hub/wayfinding.ts cardPage 한 곳. 문구는 ko.cardPages와 기능 목록(src/data/guide/features.json)
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Icon } from '@/components/icons';
import { PageHeader } from '@/components/page';
import { pathOf } from '@/features/demo/appContext';
import { cardPage, type CardPageId } from '../wayfinding';

export function CardPage({ id }: { id: CardPageId }) {
  const { go, isDept } = useApp();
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
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
