'use client';

// 추천 로드맵 올리기(D-059): 센터가 조합과 진로를 골라 4년 계획을 만들고 졸업요건을 확인한 뒤 학생 화면에 올린다. 예시와 올린 것은 켜고 끌 수 있다.
// 올린 것은 이 브라우저의 학생 화면(로드맵 › 선배 · 추천 로드맵)에 보인다(features/shared/center.ts).
import { useMemo, useState } from 'react';
import { Section } from '@/components/page';
import { Button, FIELD, Select, Switch } from '@/components/ui';
import { adminText } from '@/content/admin';
import { ko } from '@/content/ko';
import { singleMajor } from '@/content/singleMajor';
import { comboText, cur, directory, newId, todayIso } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { freshmanYear } from '@/features/entry/viewModel';
import { TrackSelect } from '@/features/explore/components/TrackSelect';
import { freshCareerPlan } from '@/features/explore/freshPlan';
import { canBeSingle, careerCandidates, firstCareer, FIRST_PAIR, freshPairStudent, NONE, type PlaceOf } from '@/features/explore/pairs';
import { reviewSummary } from '@/features/roadmap/review';
import { MAX_POSTED, postRoadmap, removePosted, showShared, useCenter } from '@/features/shared/center';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { firstMajorUnits, pairElectives, pairUnits } from '@/lib/pairs';
import { loadSharedRoadmaps, type SharedRoadmap } from '@/lib/roadmap';
import { draftOf, sharedOf, type PostDraft } from '../postView';

const t = adminText.roadmaps;
const careers = loadTrackCareers();
const placeOf: PlaceOf = (id) => directory.byUnit.get(id);
const collegeOf = (id: string) => placeOf(id)?.college ?? null;
const UNITS = pairUnits(cur, careers, collegeOf);
/** 제1전공 칸: 제2전공으로도 고를 수 있는 전공 + 제1전공으로만 고르는 학과 */
const FIRSTS = [...UNITS, ...firstMajorUnits(cur, careers, collegeOf)];

function RoadmapForm({ onDone }: { onDone: () => void }) {
  const { showToast } = useApp();
  const [a, setA] = useState<string>(FIRST_PAIR[0]);
  const [b, setB] = useState<string>(FIRST_PAIR[1]);
  const [picked, setPicked] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const year = freshmanYear(todayIso());
  const second = b === NONE ? null : b;
  const jobs = useMemo(() => careerCandidates(careers, a, second), [a, second]);
  const career = picked && jobs.includes(picked) ? picked : firstCareer(cur, careers, year, a, second);
  const summary = draft?.ok ? reviewSummary({ student: draft.student, roadmap: draft.roadmap, cur })?.summary : null;

  const pick = (next: { a?: string; b?: string }) => {
    const to = next.a ?? a;
    let other = next.b ?? b;
    if (other === to || (other === NONE && !canBeSingle(cur, to))) other = UNITS.find((u) => u.id !== to)!.id;
    setA(to);
    setB(other);
    setDraft(null);
  };
  const build = async () => {
    setBusy(true);
    const student = freshPairStudent(a, second, year, placeOf);
    const prefer = Object.values(pairElectives(cur, year, second ? [a, second] : [a], career)).flat().map((x) => x.code);
    const roadmap = await freshCareerPlan(student, career, prefer);
    setBusy(false);
    if (!roadmap) return showToast(t.failed);
    setDraft(draftOf(student, roadmap, career, cur));
    setTitle(t.nameOf(career ?? comboText(roadmap)));
  };
  const post = () => {
    if (!draft?.ok || !title.trim()) return;
    if (!postRoadmap(sharedOf(draft, `center-${newId()}`, title))) return showToast(t.max(MAX_POSTED));
    showToast(t.posted);
    onDone();
  };

  return (
    <div className="mt-4 rounded-card bg-band p-4" data-admin-post>
      <div className="grid gap-4 md:grid-cols-3">
        <TrackSelect label={t.first} hue="primary" value={a} units={FIRSTS} off="" onChange={(id) => pick({ a: id })} />
        <TrackSelect label={t.second} hue="secondary" value={b} units={UNITS} off={a} none={canBeSingle(cur, a) ? singleMajor.none : undefined} check school={cur.units.get(a)?.affiliation} onChange={(id) => pick({ b: id })} />
        <label className="block min-w-0">
          <span className="block text-caption font-bold text-deep">{t.career}</span>
          <Select
            label={t.career}
            value={career ?? ''}
            onChange={(v) => {
              setPicked(v);
              setDraft(null);
            }}
            className="mt-1 w-full font-bold"
          >
            {jobs.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {!draft && (
        <div className="mt-4">
          <Button onClick={() => void build()} disabled={busy}>
            {busy ? t.building : t.build}
          </Button>
        </div>
      )}
      {draft && (
        <div className="mt-4" aria-live="polite" data-admin-draft>
          <p className={`text-body font-semibold ${draft.ok ? 'text-ink' : 'text-warn'}`}>{draft.text}</p>
          {summary && (
            <p className="text-caption text-muted">
              {ko.roadmapReview.label}: {summary}
            </p>
          )}
          {draft.ok && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="block min-w-56 flex-1">
                <span className="block text-caption font-bold text-deep">{t.name}</span>
                <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} className={`mt-1 w-full ${FIELD}`} />
              </label>
              <Button onClick={post} disabled={!title.trim()}>
                {t.post}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminRoadmaps() {
  const { showToast } = useApp();
  const center = useCenter();
  const [open, setOpen] = useState(false);
  const row = (r: SharedRoadmap, posted: boolean) => {
    const on = !center.hidden.includes(r.id);
    return (
      <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-soft py-3 last:border-b-0" data-admin-roadmap={r.id}>
        <span className="min-w-0 flex-1 basis-64">
          <span className="block text-body font-semibold text-ink">{r.title}</span>
          <span className="block text-caption text-muted">
            {posted ? r.origin.label : `${t.sample} · ${r.origin.label}`} · {comboText(r)}
          </span>
        </span>
        {posted && (
          <Button
            size="sm"
            kind="ghost"
            onClick={() => {
              removePosted(r.id);
              showToast(t.removed);
            }}
          >
            {t.remove}
          </Button>
        )}
        <div role="group" aria-label={r.title} className="w-48 flex-none">
          <Switch checked={on} onChange={(next) => showShared(r.id, next)} label={t.see} state={on ? t.on : t.off} icon="community" />
        </div>
      </li>
    );
  };
  return (
    <div className="mt-4" data-admin-roadmaps>
      <Section
        card
        title={t.title}
        right={
          <Button size="sm" kind={open ? 'ghost' : 'primary'} onClick={() => setOpen((x) => !x)} disabled={!open && center.posted.length >= MAX_POSTED}>
            {open ? t.close : t.open}
          </Button>
        }
      >
        <p className="text-caption text-muted">{center.posted.length >= MAX_POSTED ? t.max(MAX_POSTED) : t.sub}</p>
        {open && <RoadmapForm onDone={() => setOpen(false)} />}
        <ul className="mt-2">
          {center.posted.map((r) => row(r, true))}
          {loadSharedRoadmaps().map((r) => row(r, false))}
        </ul>
      </Section>
    </div>
  );
}
