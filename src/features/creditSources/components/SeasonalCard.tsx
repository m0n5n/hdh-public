'use client';
// 계절학기 한눈에(AF-5): 졸업요건 · 로드맵의 "다른 방법". 지금 시기 한 줄 → 졸업 당김 → 알아 둘 것 · 신청 · 링크(자세히) → 최근 공지 3건(제목 · 날짜 · 링크만).
// 값은 seasonalView.ts(buildSeasonalCard). 졸업 당김은 졸업 내비의 졸업 학기에서 계절학기만 켜고 다시 배치한 값(lib/roadmap/seasonal).
import { useMemo } from 'react';
import { Icon } from '@/components/icons';
import { Details } from '@/components/ui';
import { ko } from '@/content/ko';
import { loadCalendar } from '@/lib/calendar';
import { loadNotices } from '@/lib/notices';
import { seasonalPullForward, seasonalWishes, withCombination } from '@/lib/roadmap';
import { useApp } from '@/features/demo/appContext';
import { courseName, cur, todayIso } from '@/features/demo/data';
import { notYetEnrolled } from '@/features/home/enrolled';
import { buildSeasonalCard, seasonalPullText, seasonalWishView } from '../seasonalView';

const calendar = loadCalendar();
const notices = loadNotices();

/** 졸업 내비의 졸업 학기(baseTerm)에서 계절학기로 몇 학기 당겨지는지 */
export function useSeasonalPull(baseTerm: number | null) {
  const { student, representative } = useApp();
  return useMemo(() => {
    if (baseTerm === null) return null;
    try {
      return seasonalPullForward(withCombination(student, representative), cur, { baseTerm });
    } catch {
      return null;
    }
  }, [student, representative, baseTerm]);
}

export function SeasonalCard({ baseTerm, className = '' }: { baseTerm: number | null; className?: string }) {
  const pull = useSeasonalPull(baseTerm);
  const v = useMemo(
    () => buildSeasonalCard({ calendar, today: todayIso(), notices, pull, degree: pull ? ko.nav.degree(pull.degree.year, pull.degree.month) : undefined }),
    [pull],
  );
  const { student, representative } = useApp();
  const wish = useMemo(() => {
    try {
      return seasonalWishView(seasonalWishes(withCombination(student, representative), representative, cur), courseName, todayIso());
    } catch {
      return null;
    }
  }, [student, representative]);
  return (
    <section aria-label={v.title} data-seasonal-card className={`rounded-card border border-line bg-raised p-4 lg:p-6 ${className}`}>
      <h3 className="flex items-center gap-2 text-body font-bold text-ink">
        <Icon name="calendar" size={20} className="flex-none text-blue" />
        {v.title}
      </h3>
      {/* 입학 전에는 지금 계절학기를 들을 수 없어 시기를 말하지 않는다 */}
      {!notYetEnrolled(student, todayIso()) && (
        <p className={`mt-1 text-caption font-bold ${v.live ? 'text-blue' : 'text-muted'}`} data-seasonal-now>
          {v.now}
        </p>
      )}
      {v.pull && (
        <p className="mt-1 text-caption text-ink" data-seasonal-pull>
          {v.pull}
        </p>
      )}
      {wish && (
        <div className="mt-2 rounded-box bg-band p-4 text-caption" data-seasonal-wish>
          <p className="font-bold text-ink">{wish.title}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink">
            {wish.courses.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {wish.more && <p className="mt-1 text-muted">{wish.more}</p>}
          <p className="mt-1 text-muted">{wish.why}</p>
          <p className="text-muted">{wish.when}</p>
        </div>
      )}
      <Details className="mt-1" data-seasonal-more>
        <p className="font-bold text-ink">{ko.seasonal.pointsTitle}</p>
        <ul className="list-disc space-y-0.5 pl-5">
          {v.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="font-bold text-ink">{ko.seasonal.applyTitle}</p>
        <p>{v.apply}</p>
        <p>{v.basis}</p>
      <div className="mt-2" data-seasonal-notices>
        <p className="text-caption font-bold text-muted">{ko.seasonal.noticesTitle}</p>
        {v.noticesEmpty ? (
          <p className="text-caption text-muted">{v.noticesEmpty}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {v.notices.map((n) => (
              <li key={n.id} className="text-caption">
                <span className="tabular-nums text-muted">{n.date}</span>{' '}
                <a href={n.url} target="_blank" rel="noreferrer" className="font-semibold text-ink underline underline-offset-4">
                  {n.title}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      </Details>
      <ul className="mt-2 flex flex-wrap gap-x-4">
        {v.links.map((l) => (
          <li key={l.id}>
            <a href={l.href} {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})} className="inline-flex min-h-[44px] items-center text-caption font-bold text-blue underline underline-offset-4">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 졸업 카드 안 "다른 방법" 한 줄(AF-5) */
export function SeasonalPullLine({ baseTerm }: { baseTerm: number | null }) {
  const pull = useSeasonalPull(baseTerm);
  return (
    <p data-seasonal-pull>
      <span className="font-bold text-ink">{ko.roadmapSimple.term.moreWays}</span> · {seasonalPullText(pull, pull ? ko.nav.degree(pull.degree.year, pull.degree.month) : undefined)}
    </p>
  );
}
