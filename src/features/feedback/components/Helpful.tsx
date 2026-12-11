'use client';

// 주요 화면 아래의 "도움 됐나요?"(M-4): 도움 됐어요 / 아쉬워요. 아쉬워요면 고를 수 있는 이유 3개와 짧은 메모(선택).
import { useId, useState } from 'react';
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { FIELD } from '@/components/ui';
import { useApp } from '@/features/demo/appContext';
import { saveFeedback } from '../store';
import { FEEDBACK_REASONS, FEEDBACK_SCREENS, MEMO_MAX, feedbackEvent, makeFeedback, type FeedbackReason } from '../viewModel';

const f = ko.feedback;

export function Helpful() {
  const { screen, signedIn, role } = useApp();
  if (!signedIn || role !== 'student' || !FEEDBACK_SCREENS.includes(screen)) return null;
  return <HelpfulBox key={screen} />;
}

function HelpfulBox() {
  const { screen, studentId, log } = useApp();
  const [step, setStep] = useState<'ask' | 'why' | 'done'>('ask');
  const [reasons, setReasons] = useState<FeedbackReason[]>([]);
  const [memo, setMemo] = useState('');
  const memoId = useId();
  const send = (result: 'up' | 'down') => {
    const entry = makeFeedback({ screen, result, reasons, memo, at: new Date(), studentId });
    saveFeedback(entry);
    // 체험 모드의 사용 기록에도 같은 모양(로그인 서비스면 usage_events 한 줄)으로 남긴다
    log('feedback', feedbackEvent(entry).props);
    setStep('done');
  };
  return (
    <section aria-label={f.question} className="no-print mt-8">
      <div className="rounded-card border border-line-soft bg-card p-4">
        {step === 'done' ? (
          <p className="flex flex-wrap items-center gap-2 text-caption text-muted" role="status">
            <Icon name="check" size={16} className="text-success" />
            <span className="font-semibold text-ink">{f.thanks}</span>
            {f.saved}
            <button type="button" onClick={() => setStep('ask')} className="min-h-[44px] px-1 font-semibold text-blue underline underline-offset-2">
              {f.again}
            </button>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-body font-semibold text-ink">{f.question}</p>
              <button type="button" onClick={() => send('up')} className="hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box border border-line bg-raised px-3 text-caption font-bold text-ink">
                <Icon name="thumb-up" size={20} className="text-blue" />
                {f.up}
              </button>
              <button type="button" aria-expanded={step === 'why'} onClick={() => setStep(step === 'why' ? 'ask' : 'why')} className={`hdh-press inline-flex min-h-[44px] items-center gap-1 rounded-box border px-3 text-caption font-bold ${step === 'why' ? 'border-blue bg-tint text-blue' : 'border-line bg-raised text-ink'}`}>
                <Icon name="thumb-down" size={20} className="text-warn" />
                {f.down}
              </button>
            </div>
            {step === 'why' && (
              <div className="mt-3">
                <fieldset>
                  <legend className="text-caption font-bold text-muted">{f.reasonsTitle}</legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {FEEDBACK_REASONS.map((r) => {
                      const on = reasons.includes(r);
                      return (
                        <label key={r} className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-chip border px-3 text-caption font-semibold ${on ? 'border-blue bg-tint text-blue' : 'border-line bg-raised text-ink'}`}>
                          <input type="checkbox" checked={on} onChange={() => setReasons((xs) => (on ? xs.filter((x) => x !== r) : [...xs, r]))} className="h-4 w-4" />
                          {f.reasons[r]}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <label htmlFor={memoId} className="mt-3 block text-caption font-bold text-muted">
                  {f.memo}
                </label>
                <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                  <input id={memoId} value={memo} maxLength={MEMO_MAX} onChange={(e) => setMemo(e.target.value)} placeholder={f.memoPlaceholder} className={`${FIELD} min-w-0 flex-1`} />
                  <button type="button" onClick={() => send('down')} className="hdh-lift hdh-btn-primary min-h-[48px] rounded-box px-4 text-caption font-bold text-on-blue">
                    {f.send}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
