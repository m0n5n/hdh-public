'use client';

// 온보딩을 마친 뒤 첫 화면(홈 허브, M-2)에 한 번 보이는 알림: "성적표에서 ○과목을 읽었어요. 남은 학점 ○".
// 어느 화면에 보일지는 saveMe의 welcome.screen(home)이 정한다.
import { useApp } from '@/features/demo/appContext';
import { welcomeText } from '@/features/entry/viewModel';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';

export function WelcomeNotice({ className = '' }: { className?: string }) {
  const { welcome, dismissWelcome, assessment, screen } = useApp();
  if (!welcome || welcome.screen !== screen) return null;
  return (
    <div role="status" className={`hdh-toast-in flex items-start gap-2 rounded-card border border-blue bg-tint p-4 ${className}`}>
      <Icon name="check" className="mt-0.5 flex-none text-blue" />
      <div className="min-w-0 flex-1">
        <p className="text-body font-bold text-deep">{welcomeText(welcome.courses, assessment.report)}</p>
        <p className="mt-1 text-caption text-ink">{welcome.courses > 0 ? ko.entry.welcomeSub : ko.entry.welcomeFreshSub}</p>
      </div>
      <button type="button" onClick={dismissWelcome} aria-label={ko.entry.welcomeClose} className="-m-2 flex min-h-[44px] min-w-[44px] flex-none items-center justify-center text-muted">
        <Icon name="x" />
      </button>
    </div>
  );
}
