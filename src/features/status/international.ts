// 졸업요건 맨 아래 "외국인 유학생이라면"(D-090). 학교 원문의 기준(data/rules/international.json)을 문장으로만 옮긴다.
// 유학생인지 묻지 않고, 졸업 판정에도 넣지 않는다.
import rules from '@/data/rules/international.json';
import { ko } from '@/content/ko';

export interface InternationalRow {
  id: 'topik' | 'deferral';
  title: string;
  note: string | null;
  url: string;
  link: string;
}

export function internationalRows(): InternationalRow[] {
  const t = ko.requirementsScreen.international;
  return [
    { id: 'topik', title: t.topik(rules.topik.minLevel), note: t.topikNote(rules.topik.fromYear), url: rules.topik.url, link: t.topikLink },
    ...(rules.deferral.allowed ? [] : [{ id: 'deferral' as const, title: t.deferral, note: null, url: rules.deferral.url, link: t.deferralLink }]),
  ];
}

export const INTERNATIONAL_CHECKED_AT = rules.checkedAt;
