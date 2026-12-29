// 진로 로드맵 한 장의 그림(RM-3 "그림으로 저장"): 지도 값(RoadmapMapView)만으로 SVG를 그린다. 브라우저가 이 SVG를 canvas에 옮겨 PNG로 저장한다(새 라이브러리 없음, Wrapped와 같은 방식).
// 이름·학번·평점은 넣지 않는다(이름은 인쇄에서만, 학생이 적을 때). 색은 디자인 기준값(design/tokens.json). 이미지 안에서는 CSS 변수를 읽을 수 없어 값을 옮겨 쓴다.
import tokens from '../../../design/tokens.json';
import { ko } from '../../content/ko';
import { BASIS_DATE } from '../sources/basisDate';
import { escapeXml, wrapText } from '../shared/svgImage';
import { LANES, simpleMap, type CellState, type RoadmapMapView } from './map';
import { careerPackage, goalLinks, roadmapGoal, type PackageData } from '../../lib/career';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import type { Roadmap } from '../../lib/roadmap';
import { buildCheckPanel } from './checkPanel';
import { buildGoalHead, type GoalHeadView } from './goal';
import { reviewSummary } from './review';
import { unitName } from '../names';

const C = { page: tokens.color.page.value, band: tokens.color.band.value, tint: tokens.color.tint.value, ink: tokens.color.ink.value, muted: tokens.color.muted.value, deep: tokens.color.deep.value, blue: tokens.color.blue.value, line: tokens.color.line.value };
const FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
/** A4 가로 비율(1.414:1) */
export const ONE_PAGE_WIDTH = 1754;
export const ONE_PAGE_HEIGHT = 1240;

const FILL: Record<CellState, string> = { done: C.band, enrolled: C.tint, planned: C.page, empty: C.page };
const cut = (s: string, units: number): string => wrapText(s, units)[0] + (wrapText(s, units).length > 1 ? '…' : '');

export interface OnePageText {
  /** "목표: ○○" 또는 로드맵 이름 */
  title: string;
  /** 결론 한 문장 */
  conclusion: string;
  /** 조합(트랙·학과) */
  combo: string;
  /** 진단 요약 한 줄(없으면 빈 글자) */
  review: string;
  /** 기준 한 줄(학번 교육과정·규칙 갱신일) */
  basis: string;
}

export function onePageSvg(view: RoadmapMapView, text: OnePageText): { svg: string; width: number; height: number } {
  const m = ko.roadmapMap;
  const W = ONE_PAGE_WIDTH;
  const H = ONE_PAGE_HEIGHT;
  const pad = 56;
  const labelW = 110;
  const top = 250;
  const n = view.terms.length;
  const colW = (W - pad * 2 - labelW) / n;
  const rowH = [250, 150, 130, 130];
  const out: string[] = [];
  const t = (x: number, y: number, s: string, size: number, fill: string, weight = 400, anchor = 'start') => out.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${escapeXml(s)}</text>`);
  out.push(`<rect width="${W}" height="${H}" fill="${C.page}"/>`);
  t(pad, 84, cut(text.title, 44), 44, C.deep, 800);
  t(pad, 134, cut(text.conclusion, 80), 24, C.ink, 600);
  t(pad, 172, cut(text.combo, 100), 20, C.muted);
  // 길
  out.push(`<line x1="${pad + labelW}" y1="${top - 34}" x2="${W - pad}" y2="${top - 34}" stroke="${C.line}" stroke-width="3"/>`);
  view.terms.forEach((term, i) => {
    const cx = pad + labelW + colW * i + colW / 2;
    out.push(`<circle cx="${cx}" cy="${top - 34}" r="${term.now ? 11 : 8}" fill="${term.now ? C.blue : term.past ? C.muted : C.page}" stroke="${term.now ? C.blue : C.muted}" stroke-width="3"/>`);
    t(cx, top - 54, term.now ? `${term.short} · ${m.now}` : term.short, 20, term.now ? C.blue : C.deep, 700, 'middle');
  });
  let y = top;
  LANES.forEach((lane, r) => {
    t(pad, y + 30, m.laneShort[lane], 20, C.muted, 700);
    view.terms.forEach((term, i) => {
      const c = term.cells[lane];
      const x = pad + labelW + colW * i + 4;
      const w = colW - 8;
      out.push(`<rect x="${x}" y="${y}" width="${w}" height="${rowH[r] - 8}" rx="10" fill="${FILL[c.state]}" stroke="${C.line}" stroke-width="${c.state === 'empty' ? 0 : 1.5}"/>`);
      if (c.state === 'empty') return;
      const units = Math.max(4, Math.floor(w / 18) - 1);
      let ty = y + 30;
      if (c.summary) {
        t(x + 10, ty, c.summary, 18, C.deep, 700);
        ty += 26;
      }
      const room = Math.floor((rowH[r] - 8 - (ty - y)) / 24);
      c.names.slice(0, Math.max(1, room)).forEach((name) => {
        t(x + 10, ty, cut(name, units), 16, c.state === 'done' ? C.muted : C.ink);
        ty += 24;
      });
    });
    y += rowH[r];
  });
  // 졸업 뒤
  y += 26;
  t(pad, y, m.after, 20, C.muted, 700);
  const after = view.after.filter((a) => a.text.trim());
  const line = after.length > 0 ? after.map((a) => `${a.label} ${a.text}`).join('  ·  ') : m.afterEmpty;
  wrapText(line, 88)
    .slice(0, 2)
    .forEach((l, i) => t(pad + labelW + 60, y + i * 28, l, 18, C.ink));
  y += 70;
  t(pad, y, m.goal, 20, C.blue, 700);
  t(pad + labelW + 60, y, cut(view.goal ?? '–', 60), 20, C.deep, 700);
  if (text.review) t(pad, H - 84, cut(text.review, 100), 18, C.ink, 600);
  t(pad, H - 48, `${text.basis} · ${ko.roadmapSheet.note}`, 16, C.muted);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">${out.join('')}</svg>`, width: W, height: H };
}

// ---------- 한 장에 담을 값(포트폴리오·인쇄·그림이 함께 쓴다) ----------

export interface OnePageView {
  map: RoadmapMapView;
  head: GoalHeadView;
  /** 진단 요약과 좋아요가 아닌 항목(3개까지) */
  review: { summary: string; issues: string[] } | null;
  text: OnePageText;
}

/**
 * 진로 로드맵 한 장(RM-3): 목표, 결론 한 문장, 줄 4개 지도, 졸업 후 5년, 진단 요약. 로드맵 화면과 같은 함수로 만든다
 * (목표 머리 buildGoalHead, 지도 buildRoadmapMap, 진단 reviewOf: 계산 기준도 점검판과 같다). 따로 계산하지 않는다
 */
export function buildOnePage(input: { student: Student; roadmap: Roadmap; cur: Curriculum; certNames: readonly string[]; data: PackageData; fallbackJobId?: string }): OnePageView {
  const { student, roadmap, cur } = input;
  const goal = roadmapGoal(roadmap, input.fallbackJobId);
  const pkg = goal.kind === 'job' ? careerPackage(goal.job, student, roadmap, input.data) : null;
  const links = pkg ? goalLinks(pkg, roadmap) : null;
  const panel = buildCheckPanel({ student, roadmap, cur });
  const head = buildGoalHead({ goal, links, panel });
  const goalName = goal.kind === 'job' ? goal.job.name : goal.kind === 'text' ? goal.text : null;
  const map = simpleMap(student, roadmap, cur, input.certNames, goalName, panel.check);
  const r = panel.check.combinationError ? null : reviewSummary({ student, roadmap: panel.roadmap, cur, check: panel.check, links }, panel.outcome?.reason ?? null);
  const combo = [roadmap.slots.primary, roadmap.slots.secondary, roadmap.slots.minor].filter((x): x is string => !!x).map((id) => unitName(cur, id)).join(' + ');
  const [y, mo, d] = BASIS_DATE.latest.split('-').map(Number);
  return {
    map,
    head,
    review: r ? { summary: r.summary, issues: r.issues.slice(0, 3) } : null,
    text: { title: head.hasGoal ? head.title : roadmap.title, conclusion: head.conclusion, combo, review: r ? `${ko.roadmapReview.title} ${r.summary}` : '', basis: ko.roadmapSheet.basis(student.admissionYear, `${y}. ${mo}. ${d}.`) },
  };
}
