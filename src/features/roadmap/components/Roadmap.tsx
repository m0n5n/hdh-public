'use client';

// 내 로드맵 목록(여러 개, 대표 1개): 이름 바꾸기 · 지우기 · 나란히 보기 · 새로 만들기. 짜는 화면은 RoadmapEditor.tsx(AM-2에서 나눔).
// 점검·달성률·초안은 모두 계산 모듈(src/lib/roadmap)이 한다. 이 파일은 그리기와 편집만 한다.
import { useEffect, useMemo, useState } from 'react';
import { BundleError, selectBundle } from '@/lib/curriculum/load';
import { applyChange, termLabel, type Change } from '@/lib/engine';
import { MAX_ROADMAPS, checkRoadmap, cleanTitle, draftPlan, pickerOrder } from '@/lib/roadmap';
import { comboText, cur, directory, unitName } from '@/features/demo/data';
import { GraduationCheckNote, UnitPicker, UnsupportedUnits } from '@/features/units/components/UnitPicker';
import { graduationCheckNote } from '@/features/units/viewModel';
import { useApp } from '@/features/demo/appContext';
import { loadCertCatalog } from '@/lib/certifications';
import { ko } from '@/content/ko';
import { Button, Card, Em, FIELD, Lead, Mark, PageTitle, SectionTitle, Select, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Basis } from '@/features/demo/Basis';
import { RoadmapTools } from './RoadmapTools';
import { MapStrip } from './MapStrip';
import { mapDiff, simpleMap } from '@/features/roadmap/map';
import { takeNewRoadmapRequest } from '@/features/roadmap/onePageRequest';

// ---------- 로드맵 목록 ----------
export function Roadmaps() {
  const { roadmaps, student, go, openRoadmap, setRepresentative, createRoadmap, copyRoadmap, deleteRoadmap, updateRoadmap, undo, canUndo, showToast, log } = useApp();
  const p = ko.roadmapPicker;
  const summaries = useMemo(() => pickerOrder(roadmaps).map((r) => ({ r, check: checkRoadmap(student, r, cur) })), [roadmaps, student]);
  const rep = roadmaps.find((r) => r.representative);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const full = roadmaps.length >= MAX_ROADMAPS;
  // 고르기의 "새로 만들기"로 왔으면 새 로드맵 만들기 칸부터
  useEffect(() => {
    if (takeNewRoadmapRequest()) document.getElementById('new-roadmap')?.scrollIntoView({ block: 'start' });
  }, []);
  const saveTitle = () => {
    const title = editing ? cleanTitle(editing.text) : null;
    if (!editing || !title) return;
    updateRoadmap(editing.id, (r) => ({ ...r, title }));
    setEditing(null);
    showToast(p.renamed);
  };
  return (
    <div>
      <PageTitle title="내 진로 로드맵" sub={ko.roadmapTools.listSub} right={<Tag>{p.count(roadmaps.length, MAX_ROADMAPS)}</Tag>} />
      <Lead detail={ko.roadmapTools.listDetail}>
        대표 로드맵은 <Em>{rep?.title ?? '-'}</Em>이에요
      </Lead>
      {removed && canUndo && (
        <p role="status" data-roadmap-removed className="mb-4 flex min-h-[44px] flex-wrap items-center gap-x-4 rounded-box bg-tint2 px-4 text-body text-ink">
          <span className="min-w-0 flex-1">{p.removed(removed)}</span>
          <button
            type="button"
            onClick={() => {
              undo();
              setRemoved(null);
              showToast(ko.undo.undone);
            }}
            className="hdh-press inline-flex min-h-[44px] items-center gap-1 font-bold text-blue"
          >
            <Icon name="undo" size={16} /> {p.undo}
          </button>
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {summaries.map(({ r, check }) => (
          <Card key={r.id} strong={r.representative}>
            <div data-roadmap-card={r.id}>
              {editing?.id === r.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveTitle();
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input autoFocus aria-label={p.renameLabel} value={editing.text} maxLength={60} onChange={(e) => setEditing({ id: r.id, text: e.target.value })} className={`min-w-0 flex-1 ${FIELD}`} />
                  <Button size="sm" disabled={!cleanTitle(editing.text)} onClick={saveTitle}>
                    {p.save}
                  </Button>
                  <Button size="sm" kind="ghost" onClick={() => setEditing(null)}>
                    {p.cancel}
                  </Button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {r.representative && <Tag tone="strong" icon="star">대표</Tag>}
                  {r.origin.importedFrom && <Tag tone="gray">가져옴</Tag>}
                  <span className="text-section text-deep">{r.title}</span>
                </div>
              )}
              <p className="mt-1 text-caption text-muted">{comboText(r)}</p>
              <p className="mt-2 text-body">
                {check.combinationError ? (
                  <Mark tone="warn" icon="alert">{check.combinationError}</Mark>
                ) : (
                  <>
                    졸업 <b className="text-deep">{check.graduationLabel}</b>
                    <span className="ml-2 inline-flex align-middle">{check.complete ? <Mark tone="success" icon="check">요건 충족</Mark> : <Mark tone="warn" icon="alert">확인할 곳 {Math.max(1, check.problems.filter((x) => x.kind !== 'missed').length)}</Mark>}</span>
                  </>
                )}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    openRoadmap(r.id);
                    go('roadmap');
                  }}
                >
                  열기
                </Button>
                {!r.representative && (
                  <Button
                    kind="secondary"
                    onClick={() => {
                      setRepresentative(r.id);
                      showToast(p.representativeDone(r.title));
                    }}
                  >
                    대표로 정하기
                  </Button>
                )}
                <Button kind="ghost" onClick={() => setEditing({ id: r.id, text: r.title })}>
                  {p.rename}
                </Button>
                <Button
                  kind="ghost"
                  disabled={full}
                  onClick={() => {
                    if (copyRoadmap(r.id)) showToast(p.copied);
                  }}
                >
                  {p.copyShort}
                </Button>
                {roadmaps.length > 1 && (
                  <Button
                    kind="ghost"
                    onClick={() => {
                      deleteRoadmap(r.id);
                      setRemoved(r.title);
                    }}
                  >
                    {p.remove}
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
      {roadmaps.length > 1 && <MineSideBySide />}
      <div id="new-roadmap" className="scroll-mt-24">
        <NewRoadmap
          onCreate={(combo, title) => {
            const r = createRoadmap(combo, title);
            if (r) {
              log('draft_create', { primary: r.slots.primary });
              showToast('규칙에 맞춘 초안으로 새 로드맵을 만들었어요');
              go('roadmap');
            }
          }}
        />
      </div>
      <RoadmapTools here="roadmaps" />
      <Basis />
    </div>
  );
}

/** 내 로드맵 여러 개를 같은 모양의 작은 지도로 나란히(RM-3, 3개까지). 대표 로드맵과 다른 칸은 점선 */
function MineSideBySide() {
  const { roadmaps, student } = useApp();
  const shown = useMemo(() => [...roadmaps].sort((a, b) => Number(b.representative) - Number(a.representative)).slice(0, 3), [roadmaps]);
  const views = useMemo(
    () =>
      shown.flatMap((r) => {
        try {
          return [{ r, view: simpleMap(student, r, cur, loadCertCatalog().certifications.map((c) => c.name), r.targetJob ?? null) }];
        } catch {
          return [];
        }
      }),
    [shown, student],
  );
  if (views.length < 2) return null;
  const sd = ko.roadmapSheet.side;
  return (
    <section aria-label={sd.mineTitle} data-mine-side className="mt-6">
      <SectionTitle>{sd.mineTitle}</SectionTitle>
      <p className="mb-2 text-caption text-muted">{sd.mineSub}</p>
      <div className="space-y-4">
        {views.map(({ r, view }, i) => {
          const diff = i === 0 ? undefined : mapDiff(views[0].view, view);
          return <MapStrip key={r.id} view={view} caption={`${r.title}${r.representative ? ` · ${ko.roadmapSimple.representativeTag}` : ''}${diff ? ` · ${sd.diff(diff.size)}` : ''}`} diff={diff} />;
        })}
      </div>
    </section>
  );
}

const PROGRAMS = [
  { id: 'convergence-1', name: '융합전공 I(전공 두 개)', roles: ['primary', 'secondary'] as const },
  { id: 'convergence-2', name: '융합전공 II(전공 + 부전공)', roles: ['primary', 'minor'] as const },
  { id: 'deep', name: '심화전공(전공 하나)', roles: ['primary'] as const },
];
const ROLE_TEXT = { primary: '제1전공(트랙)', secondary: '제2전공(트랙)', minor: '부전공' } as const;

function NewRoadmap({ onCreate }: { onCreate: (combo: Change, title: string) => void }) {
  const { student } = useApp();
  const majors = [...cur.units.values()].filter((u) => u.kind !== 'md');
  const mds = [...cur.units.values()].filter((u) => u.kind === 'md');
  const [program, setProgram] = useState(student.program);
  const [slots, setSlots] = useState<Record<string, string>>({ primary: student.slots.primary, secondary: student.slots.secondary ?? 'track-bigdata', minor: student.slots.minor ?? 'track-econ-fin' });
  const [md, setMd] = useState('');
  const p = PROGRAMS.find((x) => x.id === program)!;
  const combo: Change = {
    program,
    slots: { primary: slots.primary, secondary: p.roles.includes('secondary' as never) ? slots.secondary : undefined, minor: p.roles.includes('minor' as never) ? slots.minor : undefined },
    additions: md ? [{ type: 'md', unit: md }] : [],
  };
  const preview = useMemo(() => {
    try {
      const s = applyChange(student, combo);
      selectBundle(cur, s);
      const d = draftPlan(student, cur, { combination: combo });
      return { ok: true as const, label: termLabel(d.graduationTerm), late: d.graduationTerm - 8 };
    } catch (e) {
      return { ok: false as const, message: e instanceof BundleError ? e.message : '이 조합은 계산할 수 없어요' };
    }
  }, [student, program, slots.primary, slots.secondary, slots.minor, md]); // eslint-disable-line react-hooks/exhaustive-deps
  const checkNote = graduationCheckNote(directory, cur, [combo.slots?.primary, combo.slots?.secondary, combo.slots?.minor]);
  const title = [unitName(slots.primary), p.roles.includes('secondary' as never) ? unitName(slots.secondary) : '', p.roles.includes('minor' as never) ? `부전공 ${unitName(slots.minor)}` : '', md ? 'MD' : '']
    .filter(Boolean)
    .join(' + ')
    .replace(/트랙/g, '')
    .slice(0, 40);
  return (
    <Card className="mt-4">
      <SectionTitle>새 로드맵 만들기</SectionTitle>
      <p className="mb-2 text-caption text-muted">조합을 고르면 남은 학기를 규칙(개설 학기, 먼저 들을 과목, 학기당 18학점)에 맞춰 채운 초안을 만들어 드려요.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-caption text-muted">
          이수 과정
          <Select label="이수 과정" value={program} onChange={setProgram} className="mt-1 w-full">
            {PROGRAMS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </label>
        {p.roles.map((role) => (
          <div key={role} className="text-caption text-muted">
            {ROLE_TEXT[role]}
            <UnitPicker label={ROLE_TEXT[role]} value={slots[role]} onChange={(v) => setSlots((x) => ({ ...x, [role]: v }))} choices={majors} />
          </div>
        ))}
        <div className="text-caption text-muted">
          마이크로디그리
          <UnitPicker label="마이크로디그리" value={md} onChange={setMd} choices={mds} emptyOption="더하지 않음" placeholder={ko.units.mdSearchPlaceholder} />
        </div>
      </div>
      <UnsupportedUnits />
      {checkNote && (
        <div className="mt-2">
          <GraduationCheckNote text={checkNote} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-body">
          {preview.ok ? (
            <>
              이 조합이면 <b className="text-deep">{preview.label}</b> 졸업{preview.late > 0 ? ` · ${preview.late}학기 늦어져요` : ''}
            </>
          ) : (
            preview.message
          )}
        </p>
        <Button disabled={!preview.ok} onClick={() => onCreate(combo, title || '새 로드맵')}>
          초안 채워서 만들기
        </Button>
      </div>
    </Card>
  );
}
