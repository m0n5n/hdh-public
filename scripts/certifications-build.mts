// 트랙 관련 자격증 데이터(src/data/certifications/certifications.json)를 만드는 도구.
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/certifications-build.mts           # 바뀔 내용만 보여 줌
//   node --experimental-strip-types scripts/certifications-build.mts --write   # 파일에 씀
// 그다음 npm test로 형식 검사를 돌린다.
//
// 입력(scripts/certifications/):
//   pages.json    학교 트랙·학과 소개 페이지의 자격증 표기(원문 그대로)와 페이지 주소
//   aliases.json  표기 → 자격증 id(자격증이 아닌 표기는 unmatched와 이유)
//   meta.json     자격증마다 시행 여부, 정식 이름, 시행기관, 신청 사이트, 시험 일정(출처 포함)
// 폐지됐거나 찾지 못한 자격, 시행기관·신청 사이트를 확인하지 못한 자격은 넣지 않고 그 표기를 unmatched로 옮긴다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

interface PageUnit { name: string; college: string; kind: 'track' | 'department'; url: string; listed: string[]; careers: string[]; note?: string }
type Alias = string[] | { unmatched: string };
interface Session { year: number; round: string; applyFrom: string; applyTo: string; examDate: string; examTo?: string; _source: string }
interface Meta {
  id: string;
  status: 'active' | 'renamed' | 'abolished' | 'not-found';
  name?: string;
  kind?: string;
  issuer?: string;
  applyUrl?: string;
  /** applyUrl이 원서접수(apply)·시험일정(schedule) 페이지인지, 기관 첫 화면(home)인지. 없으면 apply */
  applyUrlKind?: 'apply' | 'schedule' | 'home';
  /** 일정 페이지를 볼 때 알아야 할 것. yearly-tab: "전체일정표" 탭을 눌러야 연간 표가 보임(금융투자협회), calendar: 자격별 구분 없는 월별 달력 */
  scheduleHint?: 'yearly-tab' | 'calendar';
  _source?: string;
  scheduleGroup?: string;
  scheduleRounds?: string[];
  route?: 'exam' | 'coursework';
  sessions?: Session[];
  note?: string;
  /** 아직 확인하지 못한 가정(예: 같은 이름의 민간자격이 여러 기관에 있어 한 곳을 고름). 데이터에 그대로 옮긴다 */
  _unverified?: string;
  /** 원자료 대조 결과. needs-check는 데이터에는 넣지만 화면에 보이지 않는다. 비우면 _unverified가 있을 때 needs-check */
  review?: 'verified' | 'needs-check';
  /** 이 자격을 _source와 마지막으로 맞춰 본 날. 비면 meta.json의 checkedAt */
  checkedAt?: string;
  /** 옛 이름·학교 페이지 표기(이름이 바뀐 자격). 데이터에 그대로 옮긴다 */
  aliases?: string[];
  /** 검정 중단을 시행기관 원문으로 확인했으면 출처와 확인한 날. 데이터에는 넣지만 추천하지 않는다 */
  discontinued?: { _source: string; checkedAt: string };
}
interface Group { id: string; name: string; _source: string; sessions: Session[] }

/** 저장소 교육과정 데이터에 있는 단위(소개 페이지 이름 → 단위 id). 빠진 전공은 tests/career-links.test.ts가 잡는다 */
export const UNIT_LINKS: Record<string, string> = {
  영미문학문화트랙: 'track-hmnart-5572',
  영미언어정보트랙: 'track-hmnart-5579',
  한국어교육트랙: 'track-hmnart-5586',
  문학문화콘텐츠트랙: 'track-hmnart-5593',
  글로컬역사트랙: 'track-hmnart-5601',
  역사문화콘텐츠트랙: 'track-hmnart-5608',
  지식정보문화트랙: 'track-hmnart-5615',
  디지털인문정보학트랙: 'track-hmnart-5622',
  역사문화큐레이션트랙: 'track-hmnart-5629',
  역사콘텐츠트랙: 'track-hmnart-5636',
  영미문화콘텐츠트랙: 'track-hmnart-5643',
  국제무역트랙: 'track-sclscn-5262',
  글로벌비즈니스트랙: 'track-sclscn-5269',
  '기업ㆍ경제분석트랙': 'track-biz-econ',
  경제금융투자트랙: 'track-econ-fin',
  '금융·데이터분석트랙': 'track-sclscn-5290',
  공공행정트랙: 'track-sclscn-5297',
  '법&정책트랙': 'track-sclscn-5305',
  부동산트랙: 'track-sclscn-5315',
  '스마트도시ㆍ교통계획트랙': 'track-sclscn-5323',
  기업경영트랙: 'track-sclscn-5330',
  비즈니스애널리틱스트랙: 'track-sclscn-5338',
  '회계ㆍ재무경영트랙': 'track-sclscn-5346',
  패션마케팅트랙: 'track-design-5105',
  패션디자인트랙: 'track-design-5112',
  패션크리에이티브디렉션트랙: 'track-design-5119',
  미디어디자인트랙: 'track-design-5126',
  '영상ㆍ애니메이션디자인트랙': 'track-design-5133',
  '제품 · 서비스디자인 트랙': 'track-design-5140',
  시각디자인트랙: 'track-design-5147',
  'VMDㆍ전시디자인트랙': 'track-design-5154',
  인테리어디자인트랙: 'track-design-5161',
  게임그래픽디자인트랙: 'track-design-5168',
  'UX/UI 디자인트랙': 'track-design-5175',
  뷰티디자인매니지먼트학과: 'dept-design-5182',
  뷰티매니지먼트계약학과: 'dept-design-5189',
  모바일소프트웨어트랙: 'track-engineering-4889',
  빅데이터트랙: 'track-bigdata',
  '디지털콘텐츠ㆍ가상현실트랙': 'track-engineering-4903',
  웹공학트랙: 'track-engineering-4910',
  전자트랙: 'track-engineering-4917',
  시스템반도체트랙: 'track-engineering-4924',
  기계시스템디자인트랙: 'track-engineering-4931',
  AI로봇융합트랙: 'track-engineering-4938',
  정보시스템트랙: 'track-engineering-4945',
  지능시스템트랙: 'track-engineering-4966',
  사물인터넷트랙: 'track-engineering-4973',
  사이버보안트랙: 'track-engineering-4980',
  ICT융합엔터테인먼트트랙: 'track-engineering-4987',
  산업공학트랙: 'track-engineering-4994',
  응용산업데이터공학트랙: 'track-engineering-5022',
  문학문화콘텐츠학과: 'dept-crecon-2771',
  AI응용학과: 'dept-crecon-2779',
  융합보안학과: 'dept-convergence-security',
  미래모빌리티학과: 'dept-crecon-2798',
  한국언어문화교육학과: 'dept-global-1513',
  패션뷰티크리에이션학과: 'dept-global-1528',
  융합행정학과: 'dept-futureplus-733',
  호텔외식경영학과: 'dept-futureplus-736',
  뷰티디자인학과: 'dept-futureplus-739',
  비즈니스컨설팅학과: 'dept-futureplus-742',
  ICT융합디자인학과: 'dept-futureplus-745',
  'AI·소프트웨어학과': 'dept-futureplus-748',
  '뷰티매니지먼트학과(계약학과)': 'dept-futureplus-751',
  '디지털콘텐츠디자인학과(계약학과)': 'dept-futureplus-756',
  '스마트제조혁신컨설팅학과(계약학과)': 'dept-futureplus-766',
};

const KINDS = ['national-technical', 'national-professional', 'national-accredited', 'private', 'international'];
const isUrl = (s?: string) => !!s && /^https?:\/\/\S+$/.test(s);
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const okSession = (s: Session) => isDate(s.applyFrom) && isDate(s.applyTo) && isDate(s.examDate) && (!s.examTo || isDate(s.examTo)) && isUrl(s._source) && s.applyFrom <= s.applyTo && s.applyTo <= s.examDate;

export interface BuildResult { data: unknown; dropped: { id: string; reason: string }[]; droppedSessions: string[] }

export function build(pages: { checkedAt: string; units: PageUnit[] }, aliases: Record<string, Alias>, meta: { checkedAt: string; groups: Group[]; certifications: Meta[] }): BuildResult {
  const dropped: BuildResult['dropped'] = [];
  const droppedSessions: string[] = [];
  const cleanSessions = (where: string, list: Session[] = []) =>
    list.filter((s) => {
      const ok = okSession(s);
      if (!ok) droppedSessions.push(`${where} ${s.round}`);
      return ok;
    }).map(({ year, round, applyFrom, applyTo, examDate, examTo, _source }) => ({ year, round, applyFrom, applyTo, examDate, ...(examTo ? { examTo } : {}), _source }));

  const groups = meta.groups.map((g) => ({ id: g.id, name: g.name, _source: g._source, sessions: cleanSessions(`묶음 ${g.id}`, g.sessions) }));
  const groupIds = new Set(groups.map((g) => g.id));

  const certs = new Map<string, object>();
  const reasonOf = new Map<string, string>();
  for (const m of meta.certifications) {
    const why =
      m.status === 'abolished' ? `폐지된 자격${m.note ? `(${m.note})` : ''}`
      : m.status === 'not-found' ? '같은 이름의 자격을 찾지 못함'
      : !m.name || !m.issuer || !isUrl(m.applyUrl) || !isUrl(m._source) || !KINDS.includes(m.kind ?? '') ? '시행기관·신청 사이트를 확인하지 못함'
      : null;
    if (why) {
      reasonOf.set(m.id, why);
      dropped.push({ id: m.id, reason: why });
      continue;
    }
    const group = m.scheduleGroup && groupIds.has(m.scheduleGroup) ? m.scheduleGroup : undefined;
    const rounds = group ? (m.scheduleRounds ?? []).filter((r) => groups.find((g) => g.id === group)!.sessions.some((s) => s.round === r)) : [];
    const coursework = m.route === 'coursework';
    certs.set(m.id, {
      id: m.id,
      name: m.name,
      kind: m.kind,
      issuer: m.issuer,
      applyUrl: m.applyUrl,
      ...(m.applyUrlKind && m.applyUrlKind !== 'apply' ? { applyUrlKind: m.applyUrlKind } : {}),
      ...(m.scheduleHint ? { scheduleHint: m.scheduleHint } : {}),
      ...(group && !coursework ? { scheduleGroup: group } : {}),
      ...(rounds.length > 0 && !coursework ? { scheduleRounds: rounds } : {}),
      ...(coursework ? { route: 'coursework' } : {}),
      sessions: coursework ? [] : cleanSessions(`자격증 ${m.id}`, m.sessions),
      _source: m._source,
      checkedAt: m.checkedAt ?? meta.checkedAt,
      ...(m.aliases && m.aliases.length > 0 ? { aliases: m.aliases } : {}),
      ...(m.discontinued ? { discontinued: m.discontinued } : {}),
      status: m.review ?? (m._unverified ? 'needs-check' : 'verified'),
      ...(m._unverified ? { _unverified: m._unverified } : {}),
    });
  }

  const units = pages.units.map((u) => {
    const ids: string[] = [];
    const unmatched: { text: string; reason: string }[] = [];
    for (const text of u.listed) {
      const a = aliases[text];
      if (!a) throw new Error(`aliases.json에 "${text}"(${u.name})가 없다.`);
      if (!Array.isArray(a)) {
        unmatched.push({ text, reason: a.unmatched });
        continue;
      }
      const kept = a.filter((id) => certs.has(id));
      const lost = a.filter((id) => !certs.has(id));
      for (const id of kept) if (!ids.includes(id)) ids.push(id);
      if (lost.length > 0) unmatched.push({ text, reason: lost.map((id) => reasonOf.get(id) ?? `meta.json에 ${id}가 없음`).join(' · ') });
    }
    const unit = UNIT_LINKS[u.name];
    return {
      name: u.name,
      college: u.college,
      kind: u.kind,
      ...(unit ? { unit } : {}),
      listed: u.listed,
      certifications: ids,
      unmatched,
      careers: u.careers,
      _source: u.url,
    };
  });

  const used = new Set(units.flatMap((u) => u.certifications));
  const certifications = [...certs.values()].filter((c) => used.has((c as { id: string }).id));
  const usedGroups = new Set(certifications.map((c) => (c as { scheduleGroup?: string }).scheduleGroup).filter(Boolean));
  return {
    data: {
      _note: '트랙과 자격증의 대응은 학교 트랙·학과 소개 페이지 표기 그대로(units[]._source). 자격증 정보와 시험 일정은 시행기관 공지(각 _source). scripts/certifications-build.mts로 만든다. 손으로 고치지 않는다.',
      checkedAt: pages.checkedAt,
      scheduleCheckedAt: meta.checkedAt,
      groups: groups.filter((g) => usedGroups.has(g.id)),
      certifications,
      units,
    },
    dropped,
    droppedSessions,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(process.cwd(), 'scripts', 'certifications');
  const read = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const { data, dropped, droppedSessions } = build(read('pages.json'), read('aliases.json').aliases, read('meta.json'));
  const out = join(process.cwd(), 'src', 'data', 'certifications', 'certifications.json');
  const d = data as { certifications: { status: string }[]; units: { certifications: string[] }[]; groups: unknown[] };
  console.log(`단위 ${d.units.length}개, 자격증 ${d.certifications.length}개(확인 필요로 숨김 ${d.certifications.filter((c) => c.status === 'needs-check').length}개), 일정 묶음 ${d.groups.length}개`);
  if (dropped.length > 0) console.log(`넣지 않은 자격 ${dropped.length}개:\n${dropped.map((x) => `  ${x.id}: ${x.reason}`).join('\n')}`);
  if (droppedSessions.length > 0) console.log(`날짜·출처가 맞지 않아 뺀 회차 ${droppedSessions.length}개:\n  ${droppedSessions.join('\n  ')}`);
  if (process.argv.includes('--write')) {
    writeFileSync(out, JSON.stringify(data, null, 1) + '\n');
    console.log(`썼어요: ${out}`);
  } else console.log('--write를 붙이면 파일에 써요.');
}
