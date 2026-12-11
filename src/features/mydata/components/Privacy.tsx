'use client';

// 개인정보(/privacy, M-6): 짧고 쉬운 말로. 문구는 ko.privacy
import Link from 'next/link';
import { ko } from '@/content/ko';
import { Card, PageTitle, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icons';

export function Privacy() {
  const t = ko.privacy;
  return (
    <div className="lg:max-w-[720px]">
      <PageTitle title={t.title} sub={t.sub} />
      <ul className="space-y-4">
        {t.items.map((it) => (
          <li key={it.title}>
            <Card>
              <h2 className="flex items-start gap-2 text-section text-deep">
                <Icon name="check" className="mt-0.5 flex-none text-success" />
                {it.title}
              </h2>
              <p className="mt-1 text-body text-ink">{it.body}</p>
            </Card>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Link href="/my-data" className={buttonClass('primary')}>
          <Icon name="download" size={20} />
          {t.myData}
        </Link>
      </div>
      <p className="mt-4 text-caption text-muted">{t.note}</p>
    </div>
  );
}
