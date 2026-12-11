'use client';

// 맨 바깥 틀(Shell)까지 무너졌을 때의 오류 화면(M-6). 자체 html·body를 그린다. 오류 내용은 개발 모드에서만.
import { ko } from '@/content/ko';
import './globals.css';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const dev = process.env.NODE_ENV === 'development';
  return (
    <html lang="ko">
      <body>
        <title>{`${ko.ui.errorTitle} · HDH`}</title>
        <main className="mx-auto max-w-[420px] px-4 py-16 text-center">
          <h1 className="text-title text-deep">{ko.ui.errorTitle}</h1>
          <p className="mt-2 text-body text-muted">{ko.ui.errorText}</p>
          <button type="button" onClick={() => retry()} className="hdh-btn-primary mt-4 inline-flex min-h-[48px] items-center rounded-box px-4 text-body font-bold text-on-blue">
            {ko.ui.retry}
          </button>
          {dev && <pre className="mt-4 whitespace-pre-wrap break-words text-left text-caption text-muted">{error instanceof Error ? error.message : String(error)}</pre>}
        </main>
      </body>
    </html>
  );
}
