// 언어 고르기(D-091). 언어 이름은 그 언어로 적어 한국어를 몰라도 찾게 한다
import type { Lang } from '@/lib/i18n';

export const languageCopy = {
  label: '언어 · Language',
  names: { ko: '한국어', en: 'English', vi: 'Tiếng Việt' } satisfies Record<Lang, string>,
  /** 한국어가 아닐 때 바닥에 보인다. 언어마다 직접 적는다(낱말표를 못 받아도 읽히게) */
  note: {
    en: 'Main menus and guidance are translated for reference. Course names and official school text stay in Korean. If anything differs, the Korean text applies.',
    vi: 'Menu và hướng dẫn chính được dịch để tham khảo. Tên môn học và văn bản chính thức của trường giữ nguyên tiếng Hàn. Nếu có khác biệt, bản tiếng Hàn được áp dụng.',
  } satisfies Record<Exclude<Lang, 'ko'>, string>,
};
