import Link from 'next/link';
import { EmptyState } from '@/components/ui';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { ko } from '@/content/ko';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[420px] py-16">
      <EmptyState
        icon="compass"
        art={ILLUSTRATION_SLOT.error}
        title={ko.ui.notFoundTitle}
        text={ko.ui.notFoundText}
        action={
          <Link href="/" className="hdh-press hdh-btn-primary inline-flex min-h-[52px] items-center rounded-box px-6 text-body font-bold text-on-blue">
            {ko.ui.toHome}
          </Link>
        }
      />
    </div>
  );
}
