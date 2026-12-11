// 질문으로 찾기(학교 원문 근거) 화면 값: 검색 결과(lib/qa) → 강조한 원문 문단과 출처, 못 찾았을 때 연결할 상담 길찾기 주제, 위에 함께 보일 내 숫자 답.
// 답 문장을 만들지 않는다. 원문 문단은 글자 그대로 보이고, 숫자 답은 기존 계산 결과(질문 목록)를 그대로 쓴다.
import { ko } from '../../content/ko';
import type { TopicId } from '../../lib/consult';
import { highlight, type QaIndex, type QaResult, type Segment } from '../../lib/qa';
import type { Destination } from '../demo/state';

/** 내 숫자로 답하는 질문(이수 현황 계산 결과). id로 검색어와 잇는다 */
export interface MyAnswer {
  id: 'remaining' | 'track-change-later' | 'track-change-how' | 'next-term' | 'alumni' | 'minor-md' | 'rules-changed' | 'extracurricular';
  q: string;
  a: string;
  to: Destination;
}

/** 검색어 → 내 숫자 답. 위에서부터 처음 맞는 것 하나 */
const ANSWER_TAGS: { id: MyAnswer['id']; test: RegExp }[] = [
  { id: 'extracurricular', test: /비교과|포인트|인재인증/ },
  { id: 'minor-md', test: /부전공|다전공|복수전공|마이크로|\bmd\b|제3트랙/i },
  { id: 'track-change-later', test: /(트랙|전공).*(바꾸|바꿔|변경).*(늦|졸업)|(늦어|늦게).*졸업/ },
  { id: 'track-change-how', test: /(트랙|전공).*(바꾸|바꿔|변경)|트랙변경|전과|전부/ },
  { id: 'next-term', test: /다음 ?학기|뭘 ?들어|무엇을 ?들|수강신청|들을 ?과목/ },
  { id: 'remaining', test: /남은|남았|졸업까지|졸업 ?요건|졸업 ?학점|몇 ?학점 ?더/ },
  { id: 'rules-changed', test: /바뀌었|바뀐|학번 ?기준/ },
];

export function myAnswerFor(query: string, answers: readonly MyAnswer[]): MyAnswer | null {
  for (const tag of ANSWER_TAGS) {
    if (!tag.test.test(query)) continue;
    const hit = answers.find((a) => a.id === tag.id);
    if (hit) return hit;
  }
  return null;
}

/** 검색어 → 원문에서 찾지 못했을 때 이어 줄 상담 길찾기 주제. 위에서부터 처음 맞는 것, 없으면 수강·학업 계획 */
const TOPIC_TAGS: { topic: TopicId; test: RegExp }[] = [
  { topic: 'leave', test: /휴학|복학|자퇴|재입학|군입대|입대/ },
  { topic: 'transfer', test: /전과|전부\(?과|학과를? ?옮/ },
  { topic: 'multi', test: /부전공|다전공|복수전공|마이크로|\bmd\b|제3트랙|연계전공/i },
  { topic: 'track', test: /트랙/ },
  { topic: 'category', test: /이수구분/ },
  { topic: 'graduation', test: /졸업|유예|수료|학위/ },
  { topic: 'registration', test: /수강|정정|포기|계절학기|여름학기|겨울학기|학점이월|재수강/ },
  { topic: 'extracurricular', test: /비교과|포인트|인재인증|장학/ },
  { topic: 'exchange', test: /교환학생|해외|어학연수|방문학생/ },
  { topic: 'internship', test: /현장실습|인턴|ipp|일학습/i },
  { topic: 'career', test: /취업|진로|자격증|채용/ },
  { topic: 'writing', test: /글쓰기|보고서|논문|자기소개서/ },
  { topic: 'study', test: /공부|학습|성적|학사경고|평점/ },
  { topic: 'mind', test: /고민|스트레스|힘들|불안|우울|상담/ },
  { topic: 'international', test: /유학생|외국인/ },
];

export function topicForQuery(query: string): TopicId {
  return TOPIC_TAGS.find((t) => t.test.test(query))?.topic ?? 'course-plan';
}

export interface QaResultView {
  id: string;
  segments: Segment[];
  /** "학교 홈페이지 학사 안내 › 조기졸업 › 신청자격" */
  where: string;
  url: string;
  /** "PDF 42쪽"(PDF면) */
  page: string | null;
  /** 학교 자료를 옮겨 적은 정리 md면 그 안내 */
  note: string | null;
}

export interface QaViewModel {
  state: 'empty' | 'found' | 'not-found';
  results: QaResultView[];
  /** 내 숫자 답(질문 목록 가운데 검색어와 맞는 것) */
  mine: MyAnswer | null;
  /** 원문에서 찾지 못했을 때 이어 줄 상담 길찾기 주제 */
  topic: TopicId;
}

export function buildQaViewModel(index: QaIndex, query: string, result: QaResult, answers: readonly MyAnswer[]): QaViewModel {
  const q = query.trim();
  if (!q) return { state: 'empty', results: [], mine: null, topic: 'course-plan' };
  const mine = myAnswerFor(q, answers);
  const topic = topicForQuery(q);
  if (!result.found) return { state: 'not-found', results: [], mine, topic };
  const results = result.hits.map((h) => {
    const src = index.raw.sources[h.paragraph.s];
    const path = h.paragraph.path.filter((p) => !/^\d+쪽$/.test(p));
    return {
      id: `${h.index}`,
      segments: highlight(h.paragraph.text, h.terms),
      where: [src.title, ...path].join(' › '),
      url: h.paragraph.url,
      page: h.paragraph.page ? ko.qa.page(h.paragraph.page) : null,
      note: src.kind === 'summary' ? ko.qa.summaryNote : null,
    };
  });
  return { state: 'found', results, mine, topic };
}
