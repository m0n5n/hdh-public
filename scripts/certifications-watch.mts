// 트랙 관련 자격증 데이터가 낡았는지 살피는 도구(GitHub Actions가 매주 돌린다).
//
// 쓰는 법(저장소 폴더에서):
//   node --experimental-strip-types scripts/certifications-watch.mts --init            # 지금 페이지의 지문을 pages.json에 적음
//   node --experimental-strip-types scripts/certifications-watch.mts --report out.md   # 바뀐 페이지와 확인할 일정을 out.md에 씀
//
// 1. 학교 소개 페이지에서 자격증 부분만 잘라 지문(sha256)을 만들고 pages.json의 sectionHash와 비교한다.
// 2. 데이터에 남은 시험 회차가 없는 자격증(다음 공고를 확인해야 함)을 모은다.
// 데이터를 직접 고치지 않는다. 바뀐 원문을 보고 사람이 aliases.json·meta.json을 고친 뒤 certifications-build.mts로 다시 만든다.
// 이 파일은 다른 소스 파일을 가져오지 않는다(Node가 바로 실행할 수 있게).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** HTML → 보이는 글 줄(스크립트·스타일·주석은 뺀다) */
export function visibleLines(html: string): string[] {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|tr|h\d|td|th|dt|dd|span|a)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
  return text.split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const START = /^(자격증|관련\s*자격증?|직무역량 관련 자격)$/;
const END = /^(개인정보처리방침|졸업 후 진로)$/;

/**
 * 자격증 부분: "자격증"(또는 "직무역량 관련 자격") 줄부터 다음 큰 제목이나 쪽 아래(개인정보처리방침) 앞까지.
 * 그런 줄이 없으면 null(소개 문장 안에 자격이 적힌 페이지는 본문 전체를 본다).
 */
export function certSection(lines: string[]): string[] | null {
  const i = lines.findIndex((l) => START.test(l));
  if (i < 0) return null;
  const rest = lines.slice(i);
  const j = rest.findIndex((l, k) => k > 0 && END.test(l));
  return j < 0 ? rest : rest.slice(0, j);
}

/** 메뉴가 없어졌다는 학교 사이트 안내 */
export const isMissingPage = (html: string) => html.includes('존재 하지 않습니다');

export const fingerprint = (lines: string[]) => createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);

export function pageFingerprint(html: string): { hash: string; scope: 'section' | 'page'; section: string[] } {
  const lines = visibleLines(html);
  const section = certSection(lines);
  return section ? { hash: fingerprint(section), scope: 'section', section } : { hash: fingerprint(lines), scope: 'page', section: [] };
}

interface Session { applyFrom: string; applyTo: string; round: string }
interface Cert { id: string; name: string; applyUrl: string; route?: string; scheduleGroup?: string; scheduleRounds?: string[]; sessions: Session[] }

/** 기준 날짜(today)보다 뒤에 접수할 회차가 데이터에 하나도 없는 시험 자격증(과목 이수 자격은 뺀다) */
export function staleCertifications(data: { groups: { id: string; sessions: Session[] }[]; certifications: Cert[] }, today: string): Cert[] {
  return data.certifications.filter((c) => {
    if (c.route === 'coursework') return false;
    const group = data.groups.find((g) => g.id === c.scheduleGroup)?.sessions ?? [];
    const fromGroup = c.scheduleRounds?.length ? group.filter((s) => c.scheduleRounds!.includes(s.round)) : group;
    return ![...c.sessions, ...fromGroup].some((s) => s.applyTo >= today);
  });
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': 'hdh-certifications-watch' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pagesPath = join(process.cwd(), 'scripts', 'certifications', 'pages.json');
  const dataPath = join(process.cwd(), 'src', 'data', 'certifications', 'certifications.json');
  const pages = JSON.parse(readFileSync(pagesPath, 'utf8')) as { units: { name: string; url: string; sectionHash?: string }[] };
  const init = process.argv.includes('--init');
  const reportAt = process.argv.indexOf('--report');
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const changed: string[] = [];
  const failed: string[] = [];
  for (const u of pages.units) {
    try {
      const html = await fetchText(u.url);
      if (isMissingPage(html)) {
        failed.push(`- ${u.name}: 페이지가 없어졌어요(${u.url}). 메뉴에서 새 주소를 찾아 pages.json을 고쳐 주세요.`);
        continue;
      }
      const fp = pageFingerprint(html);
      if (init) u.sectionHash = fp.hash;
      else if (u.sectionHash !== fp.hash)
        changed.push(`### ${u.name}\n${u.url}\n\n${fp.scope === 'section' ? fp.section.map((l) => `> ${l}`).join('\n') : '> (자격증 제목이 없는 페이지라 본문 전체를 비교했어요)'}\n`);
    } catch (e) {
      failed.push(`- ${u.name}: 열지 못했어요(${(e as Error).message})`);
    }
  }

  if (init) {
    writeFileSync(pagesPath, JSON.stringify(pages, null, 1) + '\n');
    console.log(`지문을 적었어요: ${pages.units.length}개 단위${failed.length ? `, 실패 ${failed.length}개\n${failed.join('\n')}` : ''}`);
  } else {
    const stale = staleCertifications(JSON.parse(readFileSync(dataPath, 'utf8')), today);
    const parts = [
      changed.length > 0 ? `## 자격증 부분이 바뀐 소개 페이지 ${changed.length}곳\n\n${changed.join('\n')}` : '',
      failed.length > 0 ? `## 열지 못한 페이지 ${failed.length}곳\n\n${failed.join('\n')}` : '',
      stale.length > 0 ? `## 남은 시험 회차가 없는 자격증 ${stale.length}개(${today} 기준)\n\n새 일정이 공고됐는지 확인해 meta.json에 넣어 주세요.\n\n${stale.map((c) => `- ${c.name}: ${c.applyUrl}`).join('\n')}` : '',
    ].filter(Boolean);
    const report = parts.length > 0 ? `${parts.join('\n\n')}\n\n고친 뒤 \`npm run certifications:build -- --write\`와 \`npm test\`를 돌려 PR을 올려 주세요. 규칙 데이터 PR은 팀원 한 명이 원자료와 대조해요.\n` : '';
    if (reportAt > 0) writeFileSync(process.argv[reportAt + 1], report);
    console.log(report || '바뀐 것이 없어요.');
  }
}
