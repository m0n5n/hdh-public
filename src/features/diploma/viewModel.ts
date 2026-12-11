// 졸업장 미리보기 화면 값: 계산(lib/roadmap/diploma.ts) → 문장.
import { ko } from '../../content/ko';
import type { CertificateNote, DiplomaPreview, RequirementLine } from '../../lib/roadmap';
import { degreeText } from '../navigate/viewModel';

const d = ko.diploma;

export interface DiplomaViewModel {
  title: string;
  watermark: string;
  outcome: { text: string; tone: 'ok' | 'warn' };
  when: string;
  program: string;
  degrees: { key: string; title: string; status: string; met: boolean; credits: string; name: string | null; noDegree: boolean }[];
  degreeRule: string | null;
  deepSpecial: string | null;
  notes: { label: string; credits: string; percent: number; text: string; earned: boolean }[];
  additions: { key: string; text: string; sub: string; met: boolean }[];
  requirements: { id: RequirementLine['id']; text: string; status: string; tone: 'ok' | 'warn' | 'info'; ifUnmet: string | null }[];
  manualChecks: string[];
  sources: string[];
  basis: string;
}

const noteRow = (n: CertificateNote, basis: string) => ({
  label: n.label,
  credits: d.noteCredits(n.credits, n.need),
  percent: Math.min(100, Math.round((n.credits / n.need) * 100)),
  text: n.earned ? d.noteEarned(n.label) : d.noteMore(n.label, basis, n.need - n.credits),
  earned: n.earned,
});

function requirementText(r: RequirementLine): string {
  switch (r.id) {
    case 'credits':
      return d.req.credits(r.earned ?? 0, r.required ?? 0);
    case 'areas':
      return d.req.areas;
    case 'points':
      return r.status === 'na' ? d.req.pointsNa : d.req.points(r.earned ?? 0, r.required ?? 0);
    case 'gpa':
      return d.req.gpa(r.earned, r.required ?? 2);
    case 'unit':
      return d.req.unit;
  }
}

export function buildDiplomaViewModel(p: DiplomaPreview, updatedAt: string): DiplomaViewModel {
  const tone = (s: RequirementLine['status']) => (s === 'met' ? ('ok' as const) : s === 'unmet' ? ('warn' as const) : ('info' as const));
  return {
    title: d.title,
    watermark: d.watermark,
    outcome: { text: d.outcome[p.outcome], tone: p.outcome === 'graduate' ? 'ok' : 'warn' },
    when: d.when(degreeText(p.graduation)),
    program: d.program(p.programName, p.admissionYear),
    degrees: p.degrees.map((x) => ({
      key: x.role,
      title: d.degreeSlot(x.label, x.unitName),
      status: x.kind === 'no-degree' ? d.noDegree : x.met ? d.degreeMet : d.degreeUnmet,
      met: x.met,
      credits: `${x.earned} / ${x.required}학점`,
      name: x.kind === 'degree' ? d.degreeName : null,
      noDegree: x.kind === 'no-degree',
    })),
    degreeRule: p.programId === 'convergence-1' ? d.convergence1 : p.programId === 'convergence-2' ? d.doubleMajor : null,
    deepSpecial: p.deepSpecial ? d.deepSpecial(p.deepSpecial.majorCredits) : null,
    notes: [noteRow(p.industry, d.basisIndustry), noteRow(p.global, d.basisGlobal)],
    additions: p.additions.map((a, i) => ({
      key: `${a.type}-${i}`,
      text: a.type === 'minor' ? d.minorLine(a.unitName, a.earned, a.required) : d.mdLine(a.unitName, a.earned, a.required),
      sub: a.type === 'minor' ? d.noDegree : a.mdType === '유형2' ? d.mdType2 : d.mdType1,
      met: a.met,
    })),
    requirements: p.requirements.map((r) => ({ id: r.id, text: requirementText(r), status: d.status[r.status], tone: tone(r.status), ifUnmet: r.status === 'met' || r.status === 'na' ? null : d.ifUnmet[r.ifUnmet] })),
    manualChecks: p.manualChecks,
    sources: [p.rules.totalsSource, p.rules.certificateNotes.source, p.rules.degrees.source, p.rules.md.source, p.rules.talent.source],
    basis: d.basis(updatedAt),
  };
}
