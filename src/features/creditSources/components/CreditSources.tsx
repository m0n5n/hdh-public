'use client';

// 학점 출처 화면 조각: 로드맵 학기 칸 메뉴(K-MOOC·학점교류·상상더학기·내가그린학기), 학기 한도 막대, 이수 현황의 출처 칩과 제도 카드,
// 졸업 내비의 "학점 채우는 방법". 계산은 lib(engine·roadmap·change)이 하고 여기서는 그리기와 입력만 한다.
import { PageInfoPortal } from '@/components/pageInfo';
import { useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { Button, Card, Chip, Details, FIELD, Note, SectionTitle, Select, Tag } from '@/components/ui';
import { SourceBadge } from '@/components/source';
import { datasetHref } from '@/features/sources/viewModel';
import { Icon } from '@/components/icons';
import { sourceRule, type MySemesterTrackId } from '@/lib/curriculum/credit-sources';
import { kmoocCreditsFor } from '@/lib/engine';
import {
  exchangeEligibilityFor,
  imagineEligibilityFor,
  kmoocEligibilityFor,
  newExchangeItem,
  newKmoocItem,
  seasonAfter,
  withMySemester,
  withoutMySemester,
  type PlanItem,
  type Roadmap,
  type RoadmapCheck,
} from '@/lib/roadmap';
import { newGraduateItem } from '@/lib/grad';
import { cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { KmoocGuide } from './KmoocGuide';
import { reasonText, sourceCards, type FillViewModel, type SourceChip } from '../viewModel';

const s = ko.sources;

/** 학기 한도 막대: 수강신청 학점(한도 안)과 한도 밖 인정 학점(K-MOOC)을 나눠 그린다 */
export function TermBar({ bar }: { bar: { inCap: number; cap: number; outCap: number; seasonal: number; seasonalCap: number; text: string } }) {
  const max = Math.max(bar.cap, bar.inCap) + bar.outCap;
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(1, max)) * 100))}%`;
  return (
    <div className="mt-2">
      <div className="flex h-2 overflow-hidden rounded-full bg-tint" role="img" aria-label={bar.text}>
        <span className={bar.inCap > bar.cap ? 'bg-warn' : 'bg-blue'} style={{ width: pct(bar.inCap) }} />
        {bar.outCap > 0 && <span className="border-l border-card bg-kind-program" style={{ width: pct(bar.outCap) }} />}
      </div>
      <p className="mt-1 text-caption tabular-nums text-muted">{bar.text}</p>
    </div>
  );
}

/** 학기 칸·이수 현황 카드의 출처별 학점 칩 */
export function SourceChipRow({ chips }: { chips: readonly string[] }) {
  if (chips.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {chips.map((c) => (
        <Tag key={c} tone="gray">
          {c}
        </Tag>
      ))}
    </div>
  );
}

type MenuForm = 'kmooc' | 'exchange' | 'exchange-season' | 'my-semester' | 'graduate' | null;

/**
 * 학기 칸 메뉴: K-MOOC 넣기 / 학점교류 과목 넣기 / 학점교류(계절) 넣기 / 상상더학기 펼치기(2학기만) / 이 학기를 내가그린학기로.
 * onRoadmap은 로드맵 전체를 바꿀 때(내가그린학기), onAdd는 그 학기에 항목 하나를 넣을 때 쓴다.
 */
export function TermSourceMenu({
  term,
  semester,
  roadmap,
  check,
  imagineOpen,
  onToggleImagine,
  onAdd,
  onRoadmap,
}: {
  term: number;
  semester: 1 | 2;
  roadmap: Roadmap;
  check: RoadmapCheck;
  imagineOpen: boolean;
  onToggleImagine: () => void;
  onAdd: (item: PlanItem) => void;
  onRoadmap: (r: Roadmap) => void;
}) {
  const { student, showToast } = useApp();
  const [form, setForm] = useState<MenuForm>(null);
  const season = seasonAfter(student, term);
  const imagine = semester === 2 ? imagineEligibilityFor(student, roadmap, check, term) : null;
  const mine = roadmap.terms.find((t) => t.term === term)?.mySemester;
  const toggle = (f: MenuForm) => setForm((x) => (x === f ? null : f));
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label={`${term}학기 학점 출처 메뉴`}>
        <Chip on={form === 'kmooc'} onClick={() => toggle('kmooc')}>
          {s.menu.kmooc}
        </Chip>
        <Chip on={form === 'exchange'} onClick={() => toggle('exchange')}>
          {s.menu.exchange}
        </Chip>
        <Chip on={form === 'exchange-season'} onClick={() => toggle('exchange-season')}>
          {s.menu.exchangeSeason(s.season[season])}
        </Chip>
        {semester === 2 && (
          <Chip on={imagineOpen} onClick={onToggleImagine}>
            {imagineOpen ? s.menu.imagineClose : s.menu.imagine}
          </Chip>
        )}
        {mine ? (
          <Chip
            onClick={() => {
              onRoadmap(withoutMySemester(roadmap, term));
              showToast(s.menu.mySemesterOff);
            }}
          >
            {s.menu.mySemesterOff}
          </Chip>
        ) : (
          <Chip on={form === 'my-semester'} onClick={() => toggle('my-semester')}>
            {s.menu.mySemester}
          </Chip>
        )}
        <Chip on={form === 'graduate'} onClick={() => toggle('graduate')}>
          {ko.grad.roadmapMenu}
        </Chip>
      </div>
      {imagineOpen && imagine && !imagine.ok && (
        <p className="mt-1 text-caption text-warn">
          {s.ineligible}: {imagine.reasons.map(reasonText).join(' · ')}
        </p>
      )}
      {form === 'kmooc' && (
        <KmoocForm
          term={term}
          onAdd={(input) => {
            onAdd(newKmoocItem(roadmap, term, input));
            showToast(s.added(input.name));
            setForm(null);
          }}
        />
      )}
      {(form === 'exchange' || form === 'exchange-season') && (
        <ExchangeForm
          roadmap={roadmap}
          term={term}
          season={form === 'exchange-season' ? season : null}
          onAdd={(input) => {
            onAdd(newExchangeItem(roadmap, term, input));
            showToast(s.added(input.name));
            setForm(null);
          }}
        />
      )}
      {form === 'graduate' && (
        <GraduateForm
          onAdd={(input) => {
            onAdd(newGraduateItem(roadmap, term, input));
            showToast(s.added(input.name));
            setForm(null);
          }}
        />
      )}
      {form === 'my-semester' && (
        <MySemesterForm
          onPick={(choice) => {
            const res = withMySemester(roadmap, term, choice);
            if (!res) return;
            onRoadmap(res.roadmap);
            showToast(s.added(s.mySemesterTitle));
            setForm(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * 원문 Q&A(질문으로 찾기)의 해당 문단으로. 같은 창에서 주소째 연다(질문 화면이 처음 그릴 때 ?q=를 읽는다).
 * 체험 모드 상태는 브라우저에 저장돼 있어 다시 열어도 그대로다.
 */
function QaLink({ href }: { href: string }) {
  return (
    <a href={href} className="hdh-press inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline underline-offset-2">
      {s.qa}
      <Icon name="chevron-right" size={16} />
    </a>
  );
}

function SourceHelp({ id }: { id: 'kmooc' | 'exchange' | 'my-semester' | 'imagine-summer' | 'cyber' }) {
  const card = sourceCards().find((c) => c.id === id)!;
  return (
    <p className="flex flex-wrap items-center gap-1 text-caption text-muted">
      {card.unverified && <SourceBadge kind="unverified" href={datasetHref('credit-rules')} />}
      <QaLink href={card.qaHref} />
    </p>
  );
}

/** 학석사연계과정의 대학원 과목 칸(직접 입력 과목). 학부 학점에는 넣지 않는다(lib/grad newGraduateItem) */
function GraduateForm({ onAdd }: { onAdd: (input: { name: string; credits: number }) => void }) {
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('3');
  return (
    <div className="mt-2 space-y-2 rounded-box border border-blue bg-card p-2">
      <p className="text-caption text-muted">{ko.grad.roadmapHint}</p>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={ko.grad.roadmapName} aria-label={ko.grad.roadmapName} className={`w-full ${FIELD}`} />
      <Select label={ko.grad.roadmapCredits} value={credits} onChange={setCredits} className="w-36">
        {[1, 2, 3].map((n) => (
          <option key={n} value={n}>
            {n}학점
          </option>
        ))}
      </Select>
      <p className="text-caption text-warn">{ko.grad.graduateNote}</p>
      <Button full disabled={!name.trim()} onClick={() => onAdd({ name: name.trim(), credits: Number(credits) })}>
        {s.add}
      </Button>
    </div>
  );
}

export function KmoocForm({ term, onAdd }: { term: number; onAdd: (input: { name: string; credits?: number; videoMinutes?: number; inHouse?: boolean }) => void }) {
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('');
  const [credits, setCredits] = useState('');
  const [inHouse, setInHouse] = useState(false);
  const hours = sourceRule('kmooc').hours ?? [];
  const elig = kmoocEligibilityFor(term);
  const byTime = minutes ? kmoocCreditsFor({ videoMinutes: Number(minutes) }) : 0;
  const chosen = credits ? Number(credits) : byTime;
  return (
    <div className="mt-2 space-y-2 rounded-box border border-blue bg-card p-2">
      <KmoocGuide />
      {!elig.ok && <Note tone="warn">{elig.reasons.map(reasonText).join(' · ')}</Note>}
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={s.kmoocName} aria-label={s.kmoocName} className={`w-full ${FIELD}`} />
      <div className="flex flex-wrap gap-2">
        <input value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder={s.kmoocMinutes} aria-label={s.kmoocMinutes} className={`w-36 ${FIELD}`} />
        <Select label={s.kmoocCredits} value={credits} onChange={setCredits} className="w-36">
          <option value="">-</option>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}학점
            </option>
          ))}
        </Select>
      </div>
      <label className="flex min-h-[44px] items-center gap-2 text-caption">
        <input type="checkbox" checked={inHouse} onChange={(e) => setInHouse(e.target.checked)} />
        {s.kmoocInHouse}
      </label>
      <p className="text-caption text-muted">{s.kmoocHint(hours[0]?.videoMinutes ?? 0, hours[1]?.videoMinutes ?? 0, hours[2]?.videoMinutes ?? 0)}</p>
      <p className="text-caption text-ink">{s.kmoocPreview(chosen)}</p>
      <SourceHelp id="kmooc" />
      <Button full disabled={!name.trim()} onClick={() => onAdd({ name: name.trim(), ...(credits ? { credits: Number(credits) } : {}), ...(minutes ? { videoMinutes: Number(minutes) } : {}), inHouse })}>
        {s.add}
      </Button>
    </div>
  );
}

function ExchangeForm({
  roadmap,
  term,
  season,
  onAdd,
}: {
  roadmap: Roadmap;
  term: number;
  season: 'summer' | 'winter' | null;
  onAdd: (input: { name: string; credits: number; partner: string; recognition: 'free' | 'major-request' | 'liberal'; season?: 'summer' | 'winter' }) => void;
}) {
  const { student } = useApp();
  const partners = sourceRule('exchange').partners ?? [];
  const [partner, setPartner] = useState(partners[0] ?? '');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('3');
  const [recognition, setRecognition] = useState<'free' | 'major-request' | 'liberal'>('free');
  const elig = useMemo(() => exchangeEligibilityFor(student, roadmap, cur, term, season !== null), [student, roadmap, term, season]);
  return (
    <div className="mt-2 space-y-2 rounded-box border border-blue bg-card p-2">
      <p className={`text-caption font-bold ${elig.ok ? 'text-success' : 'text-warn'}`}>{elig.ok ? s.eligibleOk : s.ineligible}</p>
      {elig.reasons.length > 0 && (
        <ul className="text-caption text-muted">
          {elig.reasons.map((r) => (
            <li key={r.kind}>{reasonText(r)}</li>
          ))}
        </ul>
      )}
      {season && <Tag tone="blue">{s.season[season]}</Tag>}
      <Select label={s.exchangePartner} value={partner} onChange={setPartner} className="w-full">
        {partners.map((p) => (
          <option key={p}>{p}</option>
        ))}
      </Select>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={s.exchangeName} aria-label={s.exchangeName} className={`w-full ${FIELD}`} />
      <div className="flex flex-wrap gap-2">
        <Select label={s.exchangeCredits} value={credits} onChange={setCredits} className="w-28">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n}학점
            </option>
          ))}
        </Select>
        <Select label={s.exchangeRecognition} value={recognition} onChange={(v) => setRecognition(v as typeof recognition)} className="min-w-40 flex-1">
          {(['free', 'major-request', 'liberal'] as const).map((r) => (
            <option key={r} value={r}>
              {s.recognitionOption[r]}
            </option>
          ))}
        </Select>
      </div>
      {recognition === 'major-request' && <p className="text-caption text-muted">{s.majorPending}</p>}
      <SourceHelp id="exchange" />
      <Button full disabled={!name.trim() || !partner} onClick={() => onAdd({ name: name.trim(), credits: Number(credits), partner, recognition, ...(season ? { season } : {}) })}>
        {s.add}
      </Button>
    </div>
  );
}

function MySemesterForm({ onPick }: { onPick: (choice: { track: MySemesterTrackId; program: string; credits?: number }) => void }) {
  const tracks = sourceRule('my-semester').tracks ?? [];
  const [trackId, setTrackId] = useState<MySemesterTrackId>(tracks[0]?.id ?? 'global');
  const track = tracks.find((t) => t.id === trackId) ?? tracks[0];
  const [programId, setProgramId] = useState(track?.programs[0]?.id ?? '');
  const program = track?.programs.find((p) => p.id === programId) ?? track?.programs[0];
  const [credits, setCredits] = useState('');
  if (!track || !program) return null;
  return (
    <div className="mt-2 space-y-2 rounded-box border border-blue bg-card p-2">
      <Select
        label={s.mySemesterTrack}
        value={track.id}
        onChange={(v) => {
          const t = tracks.find((x) => x.id === v);
          setTrackId(v as MySemesterTrackId);
          setProgramId(t?.programs[0]?.id ?? '');
          setCredits('');
        }}
        className="w-full"
      >
        {tracks.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
      <p className="text-caption text-muted">
        {s.mySemesterRange(track.perTerm.min, track.perTerm.max, track.total)} · {s.office(track.office)}
      </p>
      <Select
        label={s.mySemesterProgram}
        value={program.id}
        onChange={(v) => {
          setProgramId(v);
          setCredits('');
        }}
        className="w-full"
      >
        {track.programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      {program.credits && program.credits.length > 1 && (
        <Select label={s.mySemesterCredits} value={credits || String(program.credits[0])} onChange={setCredits} className="w-36">
          {program.credits.map((n) => (
            <option key={n} value={n}>
              {n}학점
            </option>
          ))}
        </Select>
      )}
      {program.link && <p className="text-caption text-ink">{s.mySemesterLinked(program.link === 'overseas' ? s.mySemesterLinkedOverseas : s.mySemesterLinkedPracticum)}</p>}
      {program.note && <p className="text-caption text-muted">{program.note}</p>}
      {program.insideTermCap === null && <p className="text-caption text-warn">{s.mySemesterCheckCap}</p>}
      <SourceHelp id="my-semester" />
      <Button full onClick={() => onPick({ track: track.id, program: program.id, ...(credits ? { credits: Number(credits) } : {}) })}>
        {s.add}
      </Button>
    </div>
  );
}

/** 이수 현황: 출처별 학점 칩과 제도 카드(원문 Q&A로 잇는다) */
export function SourceSummary({ chips }: { chips: readonly SourceChip[] }) {
  const cards = sourceCards();
  return (
    <Card>
      <SectionTitle>{s.sourcesTitle}</SectionTitle>
      {chips.length > 0 ? <SourceChipRow chips={chips.map((c) => c.text)} /> : <p className="mt-1 text-caption text-muted">{s.none}</p>}
      {/* AC-3: 제도 다섯 개의 규칙 카드는 "자세히" 안(내 학점은 위 칩이 말한다) */}
      <Details className="mt-1" data-source-cards>
      <p className="text-caption text-muted">{s.sourcesSub}</p>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {cards.map((c) => (
          <li key={c.id} className="rounded-card border border-line p-2">
            <p className="flex flex-wrap items-center gap-1 text-body font-bold">
              {c.name}
              {c.unverified && <SourceBadge kind="unverified" href={datasetHref('credit-rules')} />}
            </p>
            <ul className="mt-1 text-caption text-muted">
              {c.facts.slice(0, 3).map((f) => (
                <li key={f}>{f}</li>
              ))}
              {c.limits.length > 0 && <li>{c.limits.join(' · ')}</li>}
            </ul>
            <Details>
              {c.eligibility.map((e) => (
                <p key={e}>{e}</p>
              ))}
              {c.timing.map((e) => (
                <p key={e}>{e}</p>
              ))}
              <ol className="list-decimal pl-4">
                {c.steps.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ol>
              {c.conflicts.map((x) => (
                <div key={x.title} className="mt-1">
                  <p className="font-bold text-warn">{x.title}</p>
                  {x.values.map((v) => (
                    <p key={v}>{v}</p>
                  ))}
                  <p>{x.used}</p>
                </div>
              ))}
              <p>{c.office}</p>
            </Details>
            <div className="mt-1 flex flex-wrap gap-1">
              <QaLink href={c.qaHref} />
              <Chip href={c.url}>
                {s.page}
                <Icon name="external" size={16} />
              </Chip>
            </div>
          </li>
        ))}
      </ul>
      </Details>
    </Card>
  );
}

/** 졸업 내비·트랙 바꾸면?의 "학점 채우는 방법" */
export function FillCard({ vm }: { vm: FillViewModel }) {
  return (
    <Card className="mt-4">
      <SectionTitle>{s.fill.title}</SectionTitle>
      <p className={`mt-1 text-body ${vm.needed ? 'text-warn' : 'text-ink'}`}>{vm.lead}</p>
      {vm.areas && <p className="text-caption text-muted">{vm.areas}</p>}
      {vm.needed && (
        <>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {vm.methods.map((m) => (
              <li key={m.id} className="rounded-card border border-line p-2">
                <p className="flex flex-wrap items-center gap-1 text-body font-bold">
                  {m.name}
                  {m.unverified && <SourceBadge kind="unverified" href={datasetHref('credit-rules')} />}
                </p>
                <p className="text-caption text-ink">{m.detail}</p>
                <p className="text-caption text-muted">{m.fills}</p>
                {m.noMajor && <p className="text-caption font-bold text-warn">{m.noMajor}</p>}
                {m.usable && <p className="text-caption tabular-nums text-blue">{m.usable}</p>}
              </li>
            ))}
          </ul>
          {vm.result && <p className="mt-2 text-body font-bold text-deep">{vm.result}</p>}
          {vm.regularOnly && <p className="text-caption text-muted">{vm.regularOnly}</p>}
        </>
      )}
      <PageInfoPortal><p>{vm.basis}</p></PageInfoPortal>
    </Card>
  );
}
