'use client';

// 묶음 첫 화면(/plan, /check, /act, /help, M-2 → D-016 P-3 → D-017 R-2 홈페이지형). 주소는 그대로.
// 머리(경로 · 제목) → 요약 숫자 한 줄(W-3: 큰 숫자) → 하위 화면 큰 카드 그리드(W-3). 예전 설명: 머리(경로 · 제목) → 요약 숫자 한 줄(계획 "남은 학기 2" 등, features/home/viewModel.ts buildGroupCards head) → 하위 화면 목록(한 줄 항목, PC 3단 · 태블릿 2단 · 휴대폰 1단).
// 카드 틀 없이 구역(제목 + 얇은 선). 도움은 맨 위에 통합 검색(M-4) 한 줄. "이 화면이 도움 됐나요?"는 체험 틀(Shell)이 도움 첫 화면 아래에만 둔다(P-2). 값은 features/home/useHub.ts.
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { openSearch } from '@/features/search/components/Search';
import { resetGuide } from '@/features/home/guide';
import { Basis } from '@/features/demo/Basis';
import { Icon } from '@/components/icons';
import { PageHeader, Section } from '@/components/page';
import { useHub } from '@/features/home/useHub';
import type { HubGroupId } from '../groups';
import Link from 'next/link';
import { playlistHref } from '@/features/guide/entry';
import { playlistCards } from '@/features/guide/viewModel';

const h = ko.hub;

export function GroupHub({ group }: { group: HubGroupId }) {
  const { go } = useApp();
  const hub = useHub();
  const card = hub.groups.find((g) => g.id === group)!;
  const features = hub.features[group];
  const tile = 'hdh-press flex h-full min-h-[104px] w-full flex-col items-start gap-2 rounded-card bg-band p-4 text-left hover:bg-tint lg:p-6';
  return (
    <div>
      <PageHeader title={card.name} />
      {/* 요약 숫자 한 줄: 라벨 + 큰 숫자 + 단위(W-3: 숫자를 크게) */}
      <p className="mb-8 flex items-baseline gap-2 tabular-nums" data-summary-number>
        <span className="text-body font-semibold text-muted">{card.head.label}</span>
        <span className="font-display text-stat text-deep">{card.head.value}</span>
        {card.head.unit && <span className="text-section font-bold text-muted">{card.head.unit}</span>}
      </p>
      {/* 도움: 맨 위에 검색을 크게(W-3) */}
      {group === 'help' && (
        <button type="button" onClick={openSearch} className="hdh-press mb-8 flex min-h-[64px] w-full items-center gap-3 rounded-pill border border-field bg-card px-6 text-left text-lead text-muted" data-help-search>
          <Icon name="search" size={24} className="flex-none text-deep" />
          {ko.search.findTitle}
        </button>
      )}
      {/* G-3: 도움 맨 위에 가이드 카드 3장(누르면 그 재생 목록을 바로 재생) */}
      {group === 'help' && (
        <Section title={ko.manual.helpCards} className="mb-8">
          <ul className="grid gap-3 md:grid-cols-3" data-help-guides>
            {playlistCards().map((c) => (
              <li key={c.id}>
                <Link href={playlistHref(c.id)} className="hdh-lift flex h-full min-h-[96px] flex-col justify-center rounded-card bg-band px-5 py-4 hover:bg-tint">
                  <span className="text-small font-bold tabular-nums text-blue">{c.meta}</span>
                  <span className="mt-1 text-section text-deep">{c.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={ko.site.hubList(card.name)}>
        {/* W-3: 줄 목록 대신 큰 카드 그리드(카드마다 아이콘·이름·한 줄 설명). PC 3칸 · 태블릿 2칸 · 휴대폰 1칸 */}
        <ul aria-label={card.name} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4" data-hub-features data-main-content>
          {/* T-2: 처음이에요 안내(홈 위 3장)를 다시 본다 */}
          {group === 'help' && (
            <li data-list-row>
              <button
                type="button"
                onClick={() => {
                  resetGuide();
                  go('home');
                }}
                className={tile}
              >
                <span className="flex items-center gap-2 text-section text-deep">
                  <Icon name="star" size={24} className="flex-none text-blue" />
                  {ko.guide.reopen}
                </span>
              </button>
            </li>
          )}
          {features.map((f) => {
            const body = (
              <>
                <span className="flex items-center gap-2 text-section text-deep">
                  <Icon name={f.icon} size={24} className="flex-none text-blue" />
                  {h.features[f.key].name}
                  {!f.screen && <span className="text-caption font-semibold text-muted">{h.soonTag}</span>}
                </span>
                <span className="text-caption text-muted">{h.features[f.key].desc}</span>
              </>
            );
            return (
              <li key={f.key} data-list-row>
                {f.screen ? (
                  <button type="button" onClick={() => go(f.screen!)} className={tile}>
                    {body}
                  </button>
                ) : (
                  <div className={tile}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
      <Basis />
    </div>
  );
}
