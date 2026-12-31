'use client';

// 언어 고르기와 번역 켜기(D-091)
import { useEffect } from 'react';
import { languageCopy } from '@/content/language';
import { isLang, LANGS } from '@/lib/i18n';
import { setLang, useLang } from './language';

export function LanguageSelect({ className = '' }: { className?: string }) {
  const lang = useLang();
  return (
    <select
      aria-label={languageCopy.label}
      value={lang}
      onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
      className={`min-h-[44px] rounded-box border border-line bg-card px-2 text-caption font-semibold text-ink ${className}`}
      data-language
      data-no-translate
    >
      {LANGS.map((l) => (
        <option key={l} value={l} lang={l}>
          {languageCopy.names[l]}
        </option>
      ))}
    </select>
  );
}

/** 번역은 참고용이라는 한 줄. 한국어면 아무것도 그리지 않는다 */
export function LanguageNote({ className = '' }: { className?: string }) {
  const lang = useLang();
  if (lang === 'ko') return null;
  return (
    <p className={className} lang={lang} data-language-note data-no-translate>
      {languageCopy.note[lang]}
    </p>
  );
}

/** 한 번만 둔다(Frame). 한국어가 아닐 때만 번역 코드와 낱말표를 받고, 못 받으면 한국어 그대로 둔다 */
export function LanguageRuntime() {
  const lang = useLang();
  useEffect(() => {
    if (lang === 'ko') return;
    let stop: (() => void) | null = null;
    let gone = false;
    void import('./translatePage')
      .then(async (m) => {
        const dict = await m.loadDict(lang);
        if (!gone) stop = m.translatePage(lang, dict);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      stop?.();
    };
  }, [lang]);
  return null;
}
