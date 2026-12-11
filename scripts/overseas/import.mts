// 해외 프로그램 목록(CSV)과 교류대학 목록(CSV)을 앱 데이터(src/data/overseas/programs.json, partners.json)로 바꾸는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/overseas/import.mts            # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/overseas/import.mts --write    # 파일에 씀
//
// programs.json의 csv 칸은 data-sources/school/교환학생/해외프로그램_목록.csv를 한 글자도 바꾸지 않고 옮긴다.
// 로드맵 계산에 쓰는 값(자격, 학점 칸, 놓는 자리)은 아래 RULES에 CSV와 정리 문서(교환학생_규정_정리.md, 해외프로그램_정리.md)를 읽고 적었다.
// RULES의 숫자는 CSV 글에 있는 숫자만 쓰고, 자료에 없는 값은 지어내지 않고 unverified에 적는다. 자료끼리 다른 값은 둘 다 둔다(bases).
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// ---------- CSV(scripts/curriculum-csv.mts와 같다) ----------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export const PROGRAM_HEADERS = ['프로그램', '구분', '담당부서', '기간', '파견학기수', '지원자격', '어학기준', '평점기준', '비용·혜택', '인정학점', '학점구분', '재학중상한', '선발시기(2026 공지 기준)', '출처', '최근공지', '확인필요'] as const;
export const PARTNER_HEADERS = ['국가', '대학', '웹사이트', '출처', '확인일'] as const;

function records(text: string, headers: readonly string[], file: string): Record<string, string>[] {
  const [head, ...body] = parseCsv(text);
  if (!head || headers.some((h, i) => head[i]?.trim() !== h)) throw new Error(`${file}: 머리글은 ${headers.join(',')}이어야 한다.`);
  return body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').trim()])));
}

// ---------- 계산에 쓰는 값 ----------
/** 학점이 들어가는 곳. major는 학생이 고른 전공(제1·제2트랙 또는 학과 전공)의 전공선택 */
type Bucket = 'major' | 'liberal' | 'free';
interface TermRule {
  /** 처음 넣을 때의 학점 나누기(학생이 고칠 수 있다) */
  default: { bucket: Bucket; credits: number }[];
  /** 이 학기에 인정되는 최대 학점 */
  max: number;
  /** 학생이 학점을 나눠 적을 수 있는 곳 */
  buckets: Bucket[];
  /** 학점과 나누기를 학생이 바꿀 수 없음(예: 학기어학연수 교양 15) */
  fixed?: boolean;
  /** P/N(평점에 들어가지 않음) */
  passFail?: boolean;
  /** P/N이 이 칸의 학점에만 적용됨(예: 디즈니 학업이수가이드 기준은 교양 12학점만 P/N) */
  passFailOnly?: Bucket[];
  /** 이 학기의 전공 인정 최대 학점 */
  majorMax?: number;
  freeMax?: number;
}
interface Variant {
  id: string;
  label: string;
  /** term: 그 학기를 해외에서 보냄(본교 수업을 못 들음). vacation: 방학에 다녀오고 학점은 앞 학기에 붙임 */
  placement: 'term' | 'vacation';
  terms: TermRule[];
}
interface Basis {
  id: string;
  label: string;
  source: string;
  terms: TermRule[];
}
interface Rule {
  id: string;
  group: '학기 파견' | '방학 단기' | '해외 인턴십' | '해외봉사' | '외부 파견' | '장학';
  termsAbroad: { min: number; max: number } | null;
  eligibility: {
    /** 떠나는 때까지 마친 본교 학기 수 */
    minCompletedTerms: number | null;
    minGpa: number | null;
    /** 이 가운데 하나. min이 null이면 자료에 점수 기준이 없어 성적이 있는지만 본다(확인 필요) */
    language: { test: 'TOEIC' | 'iBT' | 'IELTS' | 'Duolingo' | '공인영어' | '일본어'; min: number | null }[];
    /** 교내 지정 영어 비교과 수료로 어학 기준을 대신할 수 있음 */
    englishProgramOk?: boolean;
    /** 귀국(종료) 뒤 본교에서 한 학기 이상 다녀야 함 */
    termAfterReturn?: boolean;
    /** 4학년 2학기에는 지원할 수 없음 */
    notInFinalTerm?: boolean;
    /** 산학협동 학점이 이만큼 이상이면 지원할 수 없음 */
    industryCreditsBelow?: number;
  };
  /** 로드맵에 넣을 수 있는 프로그램. 학점 인정이 자료에 없는 프로그램은 null */
  plan: null | {
    /** 이 학기(1·2)에만 다녀올 수 있음(디즈니 7~12월 = 2학기) */
    semester?: 1 | 2;
    variants: Variant[];
    /** 자료마다 학점이 다른 프로그램: 학생이 기준을 고른다(확인 필요) */
    bases?: Basis[];
    /** 합산 상한 묶음(common.json overseasCredits) */
    caps: ('exchange' | 'international' | 'koica' | 'practicum')[];
    /** 전공 인정에 승인이 필요함 */
    majorApproval: string | null;
    /** 한 트랙(전공)당 전공 인정 최대 학점 */
    majorPerUnit?: number;
    /** 교류대학을 고를 수 있음 */
    partners: boolean;
    /** 귀국 후 성적인정 8단계 체크리스트를 보여 줌 */
    returnChecklist: boolean;
  };
  /** HDH가 정한 값이나 자료에 없는 것(화면에 "확인 필요") */
  unverified: string[];
}

const term = (r: TermRule): TermRule => r;
const EXCHANGE_TERM = term({ default: [{ bucket: 'major', credits: 6 }, { bucket: 'liberal', credits: 6 }, { bucket: 'free', credits: 3 }], max: 18, buckets: ['major', 'liberal', 'free'] });
const DEFAULT_SPLIT = '처음 넣을 때의 학점 나누기(전공선택·교양·일반선택)는 HDH가 정한 예시다. 실제 인정은 수강 과목에 따라 달라진다';

export const RULES: Record<string, Rule> = {
  교환학생: {
    id: 'exchange',
    group: '학기 파견',
    termsAbroad: { min: 2, max: 2 },
    eligibility: { minCompletedTerms: 4, minGpa: 3.5, language: [{ test: 'iBT', min: 70 }, { test: 'IELTS', min: null }, { test: '일본어', min: null }], termAfterReturn: true },
    plan: { variants: [{ id: 'default', label: '두 학기', placement: 'term', terms: [EXCHANGE_TERM, EXCHANGE_TERM] }], caps: ['exchange', 'international'], majorApproval: '귀국 후 전공(트랙) 주임교수 승인 필요', partners: true, returnChecklist: true },
    unverified: ['IELTS 점수 기준과 일어권 회화 기준은 자료에 숫자가 없다', DEFAULT_SPLIT],
  },
  방문학생: {
    id: 'visiting',
    group: '학기 파견',
    termsAbroad: { min: 1, max: 2 },
    eligibility: { minCompletedTerms: 4, minGpa: 3.0, language: [{ test: 'iBT', min: 61 }], termAfterReturn: true },
    plan: {
      variants: [
        { id: 'one', label: '한 학기', placement: 'term', terms: [EXCHANGE_TERM] },
        { id: 'two', label: '두 학기', placement: 'term', terms: [EXCHANGE_TERM, EXCHANGE_TERM] },
      ],
      caps: ['exchange', 'international'],
      majorApproval: '귀국 후 전공(트랙) 주임교수 승인 필요',
      partners: true,
      returnChecklist: true,
    },
    unverified: ['지원 자격은 "교환학생과 같음"으로 적혀 있어 4학기 이상 이수·귀국 후 1학기를 그대로 썼다', DEFAULT_SPLIT],
  },
  '1+1(영어+전공)': {
    id: 'one-plus-one',
    group: '학기 파견',
    termsAbroad: { min: 2, max: 2 },
    eligibility: { minCompletedTerms: 4, minGpa: 3.0, language: [{ test: 'TOEIC', min: 500 }], englishProgramOk: true, termAfterReturn: true },
    plan: {
      variants: [
        {
          id: 'default',
          label: '두 학기(어학 + 전공)',
          placement: 'term',
          terms: [
            term({ default: [{ bucket: 'liberal', credits: 15 }], max: 15, buckets: ['liberal'], fixed: true, passFail: true }),
            term({ default: [{ bucket: 'major', credits: 9 }, { bucket: 'liberal', credits: 6 }], max: 18, buckets: ['major', 'liberal'] }),
          ],
        },
      ],
      caps: ['international'],
      majorApproval: '귀국 후 전공(트랙) 주임교수 승인 필요',
      partners: true,
      returnChecklist: true,
    },
    unverified: ['지원 자격의 학기 기준은 "교환학생과 같음"으로 적혀 있다', '둘째 학기 학점 나누기는 HDH가 정한 예시다'],
  },
  학기어학연수: {
    id: 'semester-language',
    group: '학기 파견',
    termsAbroad: { min: 1, max: 1 },
    eligibility: { minCompletedTerms: 4, minGpa: null, language: [{ test: 'TOEIC', min: 500 }], englishProgramOk: true, termAfterReturn: true },
    plan: {
      variants: [{ id: 'default', label: '15주(한 학기)', placement: 'term', terms: [term({ default: [{ bucket: 'liberal', credits: 15 }], max: 15, buckets: ['liberal'], fixed: true, passFail: true })] }],
      caps: ['international'],
      majorApproval: null,
      partners: false,
      returnChecklist: false,
    },
    unverified: [],
  },
  '방학 단기연수(영어권·일어권)': {
    id: 'short-term',
    group: '방학 단기',
    termsAbroad: null,
    eligibility: { minCompletedTerms: 2, minGpa: 3.0, language: [{ test: 'TOEIC', min: 500 }], englishProgramOk: true, notInFinalTerm: true },
    plan: {
      variants: [{ id: 'default', label: '방학 3~5주', placement: 'vacation', terms: [term({ default: [{ bucket: 'free', credits: 2 }], max: 2, buckets: ['liberal', 'free'] })] }],
      caps: ['international'],
      majorApproval: null,
      partners: false,
      returnChecklist: false,
    },
    unverified: ['2학점의 이수구분(교양·일반선택)은 자료에 없어 일반선택으로 두었다', '방학 학점은 앞 학기에 붙여 계산했다'],
  },
  '영어권 온라인 어학연수': { id: 'online-language', group: '방학 단기', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  '디즈니 프로그램(Disney College Program)': {
    id: 'disney',
    group: '해외 인턴십',
    termsAbroad: { min: 1, max: 1 },
    eligibility: { minCompletedTerms: 4, minGpa: 3.0, language: [{ test: 'iBT', min: 61 }, { test: 'IELTS', min: 5.5 }, { test: 'Duolingo', min: 100 }], termAfterReturn: true },
    plan: {
      semester: 2,
      variants: [{ id: 'default', label: '약 6개월(7~12월)', placement: 'term', terms: [term({ default: [{ bucket: 'free', credits: 12 }], max: 12, buckets: ['major', 'free'] })] }],
      bases: [
        { id: 'international-page', label: '국제교류 페이지: 본교 12학점(전공·일반선택 비중은 전공이 결정)', source: 'https://hansung.ac.kr/international/4487/subview.do', terms: [term({ default: [{ bucket: 'free', credits: 12 }], max: 12, buckets: ['major', 'free'] })] },
        { id: 'study-guide', label: '학업이수가이드: 교양 12학점(P/N) + 전공 최대 9학점', source: 'https://www.hansung.ac.kr/bbs/hansung/2127/60429/download.do', terms: [term({ default: [{ bucket: 'liberal', credits: 12 }], max: 21, buckets: ['liberal', 'major'], majorMax: 9, passFail: true, passFailOnly: ['liberal'] })] },
      ],
      caps: ['international'],
      majorApproval: '전공 인정 비중은 각 전공에서 결정',
      partners: false,
      returnChecklist: false,
    },
    unverified: ['인정 학점과 본교 수업료 장학률(90% / 80%)이 두 자료에서 다르다', '국제교류 페이지 기준의 처음 나누기(일반선택 12)는 HDH가 정한 예시다', '학업이수가이드 기준의 P/N은 교양 12학점에만 적혀 있어 전공 학점은 P/N으로 보지 않았다'],
  },
  'KOICA 해외봉사활동': {
    id: 'koica',
    group: '해외봉사',
    termsAbroad: null,
    eligibility: { minCompletedTerms: 2, minGpa: null, language: [] },
    plan: {
      variants: [
        { id: 'short', label: '단기(2주 이상) 3학점', placement: 'vacation', terms: [term({ default: [{ bucket: 'free', credits: 3 }], max: 3, buckets: ['major', 'free'] })] },
        { id: 'mid', label: '중기(2~3개월) 6~9학점', placement: 'vacation', terms: [term({ default: [{ bucket: 'free', credits: 6 }], max: 9, buckets: ['major', 'free'] })] },
        { id: 'long', label: '장기(4개월 이상) 15학점', placement: 'term', terms: [term({ default: [{ bucket: 'free', credits: 15 }], max: 15, buckets: ['major', 'free'] })] },
      ],
      caps: ['koica'],
      majorApproval: '전공선택은 학과장·전공주임교수의 사전·사후 승인 필요(못 받으면 일반선택)',
      majorPerUnit: 3,
      partners: false,
      returnChecklist: false,
    },
    unverified: ['단기·중기는 방학에, 장기는 한 학기에 다녀오는 것으로 두었다(자료에 시기가 없다)', '중기 학점은 6으로 넣고 9까지 고칠 수 있게 했다'],
  },
  'WFK 청년봉사단(대학사회봉사협의회)': { id: 'wfk', group: '해외봉사', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  해외현장실습: {
    id: 'overseas-practicum',
    group: '해외 인턴십',
    termsAbroad: null,
    eligibility: { minCompletedTerms: null, minGpa: null, language: [] },
    plan: {
      variants: [
        { id: '1m', label: '1개월 3학점', placement: 'vacation', terms: [term({ default: [{ bucket: 'free', credits: 3 }], max: 3, buckets: ['major', 'free'], passFail: true, majorMax: 12 })] },
        { id: '2m', label: '2개월 6학점', placement: 'vacation', terms: [term({ default: [{ bucket: 'free', credits: 6 }], max: 6, buckets: ['major', 'free'], passFail: true, majorMax: 12 })] },
        { id: '4m', label: '4개월 15학점', placement: 'term', terms: [term({ default: [{ bucket: 'free', credits: 15 }], max: 15, buckets: ['major', 'free'], passFail: true, majorMax: 12 })] },
      ],
      caps: ['practicum'],
      majorApproval: '참가 전 서류 제출·승인 필요',
      partners: false,
      returnChecklist: false,
    },
    unverified: ['1·2개월은 방학, 4개월은 한 학기로 두었다(자료에 시기가 없다)', 'P/N은 정리 문서의 "4개월 15(P/N)"를 1·2개월에도 같게 적용했다'],
  },
  'K-MOVE 스쿨': { id: 'k-move', group: '해외 인턴십', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  'HANSUNG 해외인턴십(미국)': {
    id: 'hansung-intern',
    group: '해외 인턴십',
    termsAbroad: { min: 1, max: 1 },
    eligibility: { minCompletedTerms: 4, minGpa: 3.0, language: [{ test: '공인영어', min: null }], industryCreditsBelow: 20 },
    plan: {
      variants: [{ id: 'default', label: '한 학기', placement: 'term', terms: [term({ default: [{ bucket: 'major', credits: 9 }, { bucket: 'free', credits: 6 }], max: 15, buckets: ['major', 'free'], majorMax: 9, freeMax: 6 })] }],
      caps: [],
      majorApproval: null,
      partners: false,
      returnChecklist: false,
    },
    unverified: ['파견 기간은 "공지 참고"라 한 학기로 두었다', '공인영어성적의 점수 기준은 자료에 없다', '현장실습·IPP 합산 24학점에 들어가는지 자료에 없다'],
  },
  '세종학당 문화인턴': { id: 'sejong-intern', group: '외부 파견', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  '중남미 지역기구 파견 인턴': { id: 'latam-intern', group: '외부 파견', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  WEST: { id: 'west', group: '외부 파견', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  'KF 글로벌 챌린저 해외인턴십': { id: 'kf-challenger', group: '외부 파견', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  '청년 K-컬처 글로벌 프런티어': { id: 'k-culture', group: '외부 파견', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  '중국 정부 초청 장학생 어학연수': { id: 'china-scholarship', group: '장학', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  '헝가리 정부초청장학생': { id: 'hungary-scholarship', group: '장학', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
  '서울인재 해외교환학생 장학금': { id: 'seoul-scholarship', group: '장학', termsAbroad: null, eligibility: { minCompletedTerms: null, minGpa: null, language: [] }, plan: null, unverified: [] },
};

export function buildPrograms(text: string) {
  const rows = records(text, PROGRAM_HEADERS, '해외프로그램_목록.csv');
  const missing = Object.keys(RULES).filter((name) => !rows.some((r) => r['프로그램'] === name));
  if (missing.length > 0) throw new Error(`CSV에 없는 프로그램의 규칙이 있다: ${missing.join(', ')}`);
  return rows.map((r) => {
    const rule = RULES[r['프로그램']];
    if (!rule) throw new Error(`규칙이 없는 프로그램: ${r['프로그램']}. scripts/overseas/import.mts의 RULES에 더한다.`);
    const unverified = [...(r['확인필요'] ? [r['확인필요']] : []), ...rule.unverified];
    return {
      id: rule.id,
      name: r['프로그램'],
      group: rule.group,
      department: r['담당부서'],
      source: r['출처'],
      recentNotices: r['최근공지'].split(/\s+/).filter((u) => u.startsWith('http')),
      termsAbroad: rule.termsAbroad,
      eligibility: rule.eligibility,
      plan: rule.plan,
      unverified,
      csv: r,
    };
  });
}

export function buildPartners(text: string) {
  return records(text, PARTNER_HEADERS, '교류대학_목록.csv').map((r, i) => ({
    id: `partner-${String(i + 1).padStart(2, '0')}`,
    country: r['국가'],
    name: r['대학'],
    website: r['웹사이트'],
    source: r['출처'],
    checkedAt: r['확인일'],
  }));
}

const SRC = 'data-sources/school/교환학생';
const lines = (items: unknown[]) => items.map((x) => `    ${JSON.stringify(x)}`).join(',\n');

export function programsText(programs: unknown[]): string {
  const head = {
    _note: `학교 해외 프로그램 ${programs.length}개. ${SRC}/해외프로그램_목록.csv를 scripts/overseas/import.mts로 옮겼다. csv 칸은 원자료 그대로, 나머지는 로드맵 계산용으로 정리한 값이다. 손으로 고치지 않는다(docs/overseas.md).`,
    _source: '국제교류지원팀 https://hansung.ac.kr/international/4483/subview.do 등, 해외 현장실습 https://hansung.ac.kr/hansung/6160/subview.do, 2026-1학기 학업이수가이드 45~47쪽. 정리: data-sources/school/교환학생/해외프로그램_정리.md, 교환학생_규정_정리.md',
    checkedAt: '2026-11-26',
    returnSteps: ['성적표 도착(해외대학 → 국제교류지원팀)', '귀국보고서·체험기·사진 제출', '학점인정신청서 작성', '전공(트랙) 주임교수 서명 승인', '국제교류지원팀 제출·면담', '국제교류지원팀 검토', '학사지원팀으로 발송', '학사지원팀 최종 검토 후 종합정보시스템 입력'],
    returnStepsSource: 'https://hansung.ac.kr/international/4507/subview.do',
  };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "programs": [\n${lines(programs)}\n  ]\n}\n`;
}

export function partnersText(partners: unknown[]): string {
  const head = { _note: `교류대학 ${partners.length}개교. ${SRC}/교류대학_목록.csv를 scripts/overseas/import.mts로 옮겼다(학교 표의 오타 두 곳만 고친 목록).`, _source: 'https://hansung.ac.kr/international/4481/subview.do' };
  return `${JSON.stringify(head, null, 2).replace(/\n}$/, '')},\n  "partners": [\n${lines(partners)}\n  ]\n}\n`;
}

function main(argv: string[]) {
  const programs = buildPrograms(readFileSync(join(process.cwd(), SRC, '해외프로그램_목록.csv'), 'utf8'));
  const partners = buildPartners(readFileSync(join(process.cwd(), SRC, '교류대학_목록.csv'), 'utf8'));
  console.log(`프로그램 ${programs.length}개(로드맵에 넣을 수 있음 ${programs.filter((p) => p.plan).length}개), 교류대학 ${partners.length}개교`);
  if (!argv.includes('--write')) {
    console.log('바뀔 내용만 확인했다. 파일에 쓰려면 --write를 붙인다.');
    return;
  }
  writeFileSync(join(process.cwd(), 'src/data/overseas/programs.json'), programsText(programs));
  writeFileSync(join(process.cwd(), 'src/data/overseas/partners.json'), partnersText(partners));
  console.log('썼다: src/data/overseas/programs.json, partners.json');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
