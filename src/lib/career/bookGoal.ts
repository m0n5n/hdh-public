// 로드맵의 목표로 쓰는 진로(D-054). 직무 대응표(jobs.json) 7개와, 트랙가이드북에 적힌 진로 이름(book:이름) 둘을 같은 모양으로 읽는다.
// 책자 진로의 찾는 낱말은 진로 이름에 있는 낱말뿐이다(./topics). 낱말이 없으면 이어지는 자료가 없는 목표로 두고 지어내지 않는다.
// 모든 화면이 부르는 자리라 무거운 자료(수업 스타일 · 자격증 · 비교과)와 책자 전체는 읽지 않는다.
import { hasWord, topicsIn, withoutLookalikes } from './topics';

const PREFIX = 'book:';
export const bookGoalId = (career: string): string => `${PREFIX}${career}`;
/** 책자 진로 목표면 그 이름, 아니면 null */
export const bookGoalName = (id: string | null | undefined): string | null => (id?.startsWith(PREFIX) && id.length > PREFIX.length ? id.slice(PREFIX.length) : null);

/** 책자 진로 이름에서 찾는 낱말. 없으면 빈 목록 */
export const bookKeywords = (career: string): string[] => [...new Set(topicsIn(career).flatMap((t) => t.forms))];

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
/**
 * 글에 들어 있는 낱말. 대응표 직무는 띄어쓰기를 지우고 보고(예전 그대로), 책자 진로는 낱말 경계를 지킨다(트랙 조합 화면과 같은 셈)
 */
export function wordHits(jobId: string, text: string, keywords: readonly string[]): string[] {
  if (bookGoalName(jobId) !== null) {
    const t = text.toLowerCase();
    return keywords.filter((k) => hasWord(t, k));
  }
  const t = squash(text);
  return keywords.filter((k) => withoutLookalikes(t, k).includes(squash(k)));
}
