'use client';

// 오류 화면(D-011, M-6): 빈 화면과 같은 모양(그림 + 한 줄 설명 + 다시 시도). 화면(라우트)마다 이 경계 안에서 그린다.
// 오류 내용은 개발 모드에서만 보인다(배포 화면에는 내부 문장을 보이지 않는다).
import { useEffect } from 'react';
import { Button, EmptyState } from '@/components/ui';
import { ILLUSTRATION_SLOT } from '@/components/illustrations/slots';
import { ko } from '@/content/ko';

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const dev = process.env.NODE_ENV === 'development';
  return (
    <div className="mx-auto max-w-[420px] py-16">
      <EmptyState icon="alert" art={ILLUSTRATION_SLOT.error} title={ko.ui.errorTitle} text={ko.ui.errorText} action={<Button onClick={() => retry()}>{ko.ui.retry}</Button>} />
      {dev && (
        <details className="mt-4 rounded-box border border-line bg-sunken p-4 text-caption text-muted">
          <summary className="cursor-pointer font-bold">{ko.fail.devDetail}</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words">{error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)}</pre>
        </details>
      )}
    </div>
  );
}
