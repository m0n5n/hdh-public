'use client';

// 사용법 한 페이지(/how-to-use, AK-1): Step 1 목표 고르기 → Step 2 내 상태 넣기 → Step 3 로드맵에 과목 넣기 + 추가 기능 둘.
// 사용 가이드 9장 · 기능 한눈에 · 첫 방문 시트를 이 한 장으로 합쳤다(옛 주소 /guide · /help/features는 next.config.ts가 여기로 넘긴다).
// 그림은 실제 앱 화면(체험 가상 학생). 처음 방문자도 보는 화면이라 학생 값을 읽지 않는다(LiteProvider)
import dynamic from 'next/dynamic';
import { ko } from '@/content/ko';
import { useApp, pathOf } from '@/features/demo/appContext';
import { Icon } from '@/components/icons';
import { PageTitle, buttonClass } from '@/components/ui';
import { HOW_TO_EXTRAS, HOW_TO_MORE, HOW_TO_STEPS } from '../steps';
import type { Destination } from '@/features/demo/screens';

const Core = dynamic(() => import('@/features/landing/components/Sections').then((m) => m.Core), { ssr: false });
const More = dynamic(() => import('@/features/landing/components/Sections').then((m) => m.More), { ssr: false });

const t = ko.howTo;

export function HowTo() {
  const { go } = useApp();
  const link = (to: Destination) => ({
    href: pathOf(to),
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      go(to);
    },
  });
  return (
    <div className="mx-auto max-w-[1040px]">
      <PageTitle title={t.title} noBasis />
      <p className="mb-8 text-lead font-semibold text-ink" data-main-content>
        {t.lead}
      </p>
      <ol className="grid gap-6 lg:grid-cols-3" data-how-to-steps>
        {HOW_TO_STEPS.map((s, i) => (
          <li key={s.id} className="flex flex-col rounded-card bg-band p-4 lg:p-5" data-how-to-step={s.id}>
            <p className="text-caption font-bold tabular-nums text-blue">{t.stepNo(i + 1)}</p>
            <h2 className="mt-1 text-section text-deep">{t.steps[s.id].title}</h2>
            {/* eslint-disable-next-line @next/next/no-img-element -- 미리 찍어 둔 작은 그림(최적화 서버 없이 그대로) */}
            <img src={s.shot} alt={t.steps[s.id].alt} width={720} height={450} loading={i === 0 ? 'eager' : 'lazy'} className="mt-3 aspect-[16/10] w-full rounded-box border border-line-soft bg-card object-cover object-top" />
            <p className="mt-3 text-body text-ink">{t.steps[s.id].line1}</p>
            <p className="mt-1 text-caption text-muted">{t.steps[s.id].line2}</p>
            <a {...link(s.to)} className={`${buttonClass(i === 0 ? 'primary' : 'secondary', 'sm')} mt-4 self-start`} data-how-to-go={s.id}>
              {t.steps[s.id].go}
              <Icon name="chevron-right" size={16} />
            </a>
          </li>
        ))}
      </ol>
      <section aria-labelledby="how-to-extras" className="mt-10">
        <h2 id="how-to-extras" className="text-section text-deep">
          {t.extrasTitle}
        </h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-2" data-how-to-extras>
          {HOW_TO_EXTRAS.map((x) => (
            <li key={x.id}>
              <a {...link(x.to)} className="hdh-press flex min-h-[72px] items-center gap-3 rounded-card border border-line-soft bg-card px-4 py-3 hover:bg-tint">
                <Icon name={x.id === 'timetable' ? 'calendar' : 'download'} size={24} className="flex-none text-blue" />
                <span className="min-w-0">
                  <span className="block text-body font-bold text-deep">{t.extras[x.id].title}</span>
                  <span className="block text-caption text-muted">{t.extras[x.id].line}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      {/* AN-4: 첫 화면에 있던 기능 카드 다섯(실제 화면 조각)과 기능 목록 */}
      <Core />
      <More />
      <nav aria-label={t.moreTitle} className="mt-10 border-t border-line-soft pt-4">
        <ul className="flex flex-wrap gap-x-6">
          {HOW_TO_MORE.map((to) => (
            <li key={to}>
              <a {...link(to)} className="inline-flex min-h-[44px] items-center text-caption font-semibold text-muted underline-offset-4 hover:text-ink hover:underline">
                {t.more[to as keyof typeof t.more]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
