'use client';

// 내 기록으로 보면(트랙 조합 화면 맨 아래, 트랙제 학부 학생), 전공 설계(학과 소속 학생)
// 트랙 추천의 점수와 이유는 lib/recommend가 센 값이다(AL-1, 손으로 적은 점수 없음).
// 전공 설계의 학점과 졸업 시기는 계산 엔진의 assess 결과를 그대로 쓴다. 조합 바꾸기는 트랙 바꾸면?(Change.tsx)으로 옮겼다.
import { useId, useMemo, useState } from 'react';
import { CATEGORIES } from '@/lib/curriculum/schema';
import type { SlotReport } from '@/lib/engine';
import { cur, directory, JOB_OF, ro } from '@/features/demo/data';
import { buildDesign, buildRecommend, designChoices, recommendBase, type DesignOptionId, type DesignPick, type RecommendRow, type RecommendTag } from '@/features/explore/viewModel';
import { graduationCheckNote } from '@/features/units/viewModel';
import { GraduationCheckNote, UnitPicker } from '@/features/units/components/UnitPicker';
import { roadmapGoal } from '@/lib/career';
import type { Unit } from '@/lib/curriculum/schema';
import { REC_KEYS, REC_WEIGHTS, type RecWeights } from '@/lib/recommend';
import { ko } from '@/content/ko';
import { majors } from '@/content/majors';
import { useApp } from '@/features/demo/appContext';
import { Bar, Button, Card, Cells, Chip, Collapse, MoreChip, Em, Lead, Note, PageTitle, Tag } from '@/components/ui';
import { Icon } from '@/components/icons';
import { Basis } from '@/features/demo/Basis';
import { GradChip } from '@/features/grad/components/GradChip';

const r = ko.recommend;

const cellsOf = (s: SlotReport) =>
  CATEGORIES.map((c) => ({
    label: c,
    text: `${s.byCategory[c].earned} / ${s.byCategory[c].required}`,
    done: s.byCategory[c].earned >= s.byCategory[c].required,
  }));

function Tags({ tags }: { tags: RecommendTag[] }) {
  return tags.map((x) => (
    <Tag key={x.text} tone={x.tone}>
      {x.text}
    </Tag>
  ));
}

function TrackRow({ row, first }: { row: RecommendRow; first: boolean }) {
  return (
    <Card strong={first}>
      <div className="flex flex-wrap items-center gap-2" data-rec-track={row.id}>
        <span className="text-section text-deep">
          {row.rank}. {row.name}
        </span>
        <Tags tags={row.tags} />
        <GradChip unitId={row.id} />
        <span className="ml-auto text-section tabular-nums text-deep">{r.score(row.score)}</span>
      </div>
      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {row.items.map((it) => (
          <div key={it.key} data-rec-item={it.key}>
            <div className="flex justify-between gap-2 text-caption text-muted">
              <dt>{it.label}</dt>
              <dd className="text-right tabular-nums text-ink">{it.text}</dd>
            </div>
            {it.percent !== null && <Bar value={it.percent} max={100} label={it.label} />}
          </div>
        ))}
      </dl>
      <p className="mt-2 flex items-start gap-1 text-caption text-ink">
        {row.warn && <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />}
        {row.why}
      </p>
    </Card>
  );
}

/** 내 기록으로 센 제2트랙 순서(AL-1). AN-3부터 트랙 조합 화면 맨 아래에 접어 둔다. 학과 소속이면 그리지 않는다 */
export function RecommendBody() {
  const { isDept, go, student, representative, studentId, me } = useApp();
  const [w, setW] = useState<RecWeights>(REC_WEIGHTS);
  const [more, setMore] = useState(false);
  // 학생에게 저장된 목표 → 대표 로드맵의 목표 순으로 본다(로드맵 목표 줄과 같은 값)
  const base = useMemo(
    () => (isDept ? null : recommendBase({ student, roadmap: representative, cur, directory, fallbackJobId: JOB_OF[studentId] ?? me?.goals.jobId })),
    [isDept, student, representative, studentId, me],
  );
  const view = useMemo(() => (base ? buildRecommend(base, w, student, representative, cur) : null), [base, w, student, representative]);
  if (!view) return null;
  if (view.kind === 'starter')
    return (
      <div data-recommend="starter">
        <Lead detail={view.basis}>{view.title}</Lead>
        <div className="grid gap-4 lg:grid-cols-3">
          {view.rows.map((t) => (
            <Card key={t.id}>
              <div className="flex flex-wrap items-center gap-2" data-rec-track={t.id}>
                <span className="text-section text-deep">{t.name}</span>
                <Tags tags={t.tags} />
              </div>
              {t.match && <p className="mt-2 text-caption text-ink">{t.match}</p>}
              <p className="mt-1 text-caption text-ink">{t.basics}</p>
            </Card>
          ))}
        </div>
        <div className="mt-4">
          <Button onClick={() => go('career')}>{r.starter.go}</Button>
        </div>
      </div>
    );
  return (
    <div data-recommend="ranked">
      <Lead detail={[view.gap, view.basis].filter(Boolean).join(' · ')}>
        <Em>{view.best}</Em> {r.best}
      </Lead>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          {view.rows.map((t, i) => (
            <TrackRow key={t.id} row={t} first={i === 0} />
          ))}
          {view.more.length > 0 && (
            <div data-rec-more>
              <MoreChip label={r.more(view.more.length)} open={more} onToggle={() => setMore((o) => !o)} controls="rec-more" />
              <Collapse open={more} id="rec-more" className="mt-2 space-y-2">
                {view.more.map((t) => (
                  <TrackRow key={t.id} row={t} first={false} />
                ))}
              </Collapse>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <Card>
            <p className="text-section text-deep">{r.weightTitle}</p>
            <p className="mb-2 text-caption text-muted">{r.weightSub}</p>
            {REC_KEYS.map((key) => (
              <label key={key} className="block py-2">
                <span className="flex justify-between text-caption">
                  <span>{r.items[key]}</span>
                  <b>{w[key]}</b>
                </span>
                <input type="range" min={0} max={50} step={5} value={w[key]} onChange={(e) => setW((x) => ({ ...x, [key]: Number(e.target.value) }))} className="h-8 w-full accent-blue" />
              </label>
            ))}
            <button onClick={() => setW(REC_WEIGHTS)} className="min-h-[44px] text-caption font-bold text-blue">
              {r.weightReset}
            </button>
          </Card>
          <Button full onClick={() => go('change')}>
            {r.toChange}
          </Button>
        </div>
      </div>
      <p className="mt-4 text-caption text-muted">{r.note}</p>
    </div>
  );
}

/** 추천 단추 몇 개 + "모두에서 찾기"(이름 찾기와 전체 목록, D-079) */
function PickRow({ id, title, off, picks, value, onPick, all, more, label, placeholder }: { id: string; title: string; /** 맨 앞의 "더하지 않음". 없으면 하나는 늘 골라져 있다 */ off?: string; picks: DesignPick[]; value: string; onPick: (id: string) => void; all: Unit[]; more: string; label: string; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div data-design-pick={id}>
      <p className="mb-1 text-caption text-muted">{title}</p>
      <div role="group" aria-label={title} className="flex flex-wrap items-center gap-2">
        {off && (
          <Chip on={value === ''} onClick={() => onPick('')}>
            {off}
          </Chip>
        )}
        {picks.map((p) => (
          <Chip key={p.id} on={value === p.id} onClick={() => onPick(p.id)}>
            {p.name}
          </Chip>
        ))}
        <MoreChip label={more} open={open} onToggle={() => setOpen((o) => !o)} controls={panel} />
      </div>
      <div id={panel} hidden={!open} className="mt-1 max-w-xl">
        {open && <UnitPicker label={label} value={value} onChange={onPick} choices={all} emptyOption={off ?? (value === '' ? majors.partner.empty : undefined)} placeholder={placeholder} />}
      </div>
    </div>
  );
}

export function Design() {
  const { student, studentId, isDept, representative, me } = useApp();
  const [partner, setPartner] = useState<string | null>(null);
  const [mdId, setMdId] = useState('');
  const [picked, setPicked] = useState<DesignOptionId>('deep');
  // 계산은 viewModel이 한다(#75). 학과 소속이 아니면 계산하지 않고 안내문만 보인다
  const fallback = JOB_OF[studentId] ?? me?.goals.jobId;
  const keywords = useMemo(() => {
    const goal = roadmapGoal(representative, fallback);
    return goal.kind === 'job' ? goal.job.keywords : null;
  }, [representative, fallback]);
  const choices = useMemo(() => (isDept ? designChoices({ student, cur, directory, keywords }) : null), [isDept, student, keywords]);
  const view = useMemo(() => (choices ? buildDesign({ student, cur, isDept, choices, keywords, partner, md: mdId }) : null), [student, isDept, choices, keywords, partner, mdId]);
  if (!choices || !view || view.options.length === 0) {
    return (
      <div>
        <PageTitle title="전공 설계" />
        <Note title="학과 소속 학생에게 보이는 화면이에요">트랙제 학부 학생은 같은 자리에서 트랙 추천과 조합 비교를 보여 드려요.</Note>
      </div>
    );
  }
  const { options } = view;
  const now = options[0].x;
  const sel = options.find((o) => o.id === picked) ?? options[0];
  const later = sel.x.graduation.graduationTerm - now.graduation.graduationTerm;
  return (
    <div>
      <PageTitle title="전공 설계" sub="학과 전공을 어떻게 이수할지 세 가지를 나란히 봐요" />
      <Lead tone={later > 0 ? 'warn' : 'normal'} detail={
          options.every((o) => o.x.report.remaining.credits === now.report.remaining.credits)
            ? `세 방식 모두 남은 학점은 ${now.report.remaining.credits}학점이에요. 무엇을 더 배울지로 고르면 돼요.`
            : `남은 학점: ${options.map((o) => `${o.name} ${o.x.report.remaining.credits}`).join(' · ')}학점`
        }>
        {later > 0 ? (
          <>
            {ro(sel.name)} 바꾸면 <Em>{later}학기</Em> 늦어져요
          </>
        ) : (
          <>
            {view.sameGraduation ? majors.lead.all : majors.lead.one(sel.name)} <Em>{sel.x.graduation.label}</Em>에 졸업할 수 있어요
          </>
        )}
      </Lead>
      <div className="mb-4">
        <PickRow
          id="partner"
          title={majors.partner.title}
          picks={view.partners}
          value={view.partner?.id ?? ''}
          onPick={(id) => setPartner(id || null)}
          all={choices.allPartners}
          more={majors.partner.all(choices.allPartners.length)}
          label={majors.partner.pick}
        />
        <p className="mt-1 text-caption text-ink" data-design-why>
          {view.partner ? view.partner.why : majors.partner.none}
        </p>
      </div>
      <GraduationCheckNote text={graduationCheckNote(directory, cur, [view.partner?.id])} />
      <div className="grid gap-4 lg:grid-cols-3">
        {options.map((o) => (
          <button key={o.id} onClick={() => setPicked(o.id)} className={`hdh-lift hdh-card rounded-card border bg-raised px-4 py-4 text-left ${picked === o.id ? 'border-blue' : 'border-edge'}`}>
            <p className="flex items-center gap-2">
              <span className="text-section text-deep">{o.name}</span>
              {o.id === 'deep' && <Tag tone="gray">지금</Tag>}
            </p>
            <p className="text-caption text-muted">{o.desc}</p>
            {o.x.report.slots.map((s) => (
              <div key={s.role} className="mt-2">
                <p className="flex justify-between text-caption font-bold">
                  <span>
                    <span className="text-blue">{s.label}</span> {s.unitName}
                  </span>
                  <span>{s.remaining}학점 남음</span>
                </p>
                <div className="mt-1">
                  <Bar value={s.earned} max={s.required} />
                </div>
              </div>
            ))}
            <p className="mt-4 border-t border-dashed border-line pt-2 text-caption">
              남은 <b className="text-section text-deep">{o.x.report.remaining.credits}</b>학점 · 졸업 <b className="text-deep">{o.x.graduation.label}</b>
            </p>
          </button>
        ))}
      </div>
      <Card className="mt-4">
        <p className="flex justify-between text-body font-bold">
          <span className="text-deep">{sel.name} 자세히</span>
          <span className="text-caption font-normal text-muted">{sel.desc}</span>
        </p>
        {sel.x.report.slots.map((s) => (
          <div key={s.role} className="mt-4">
            <p className="flex justify-between text-body font-bold">
              <span>
                <span className="text-blue">{s.label}</span> {s.unitName}
              </span>
              <span className="text-deep">
                {s.earned} / {s.required}
              </span>
            </p>
            <Cells cells={cellsOf(s)} />
          </div>
        ))}
      </Card>
      <Card className="mt-4">
        <PickRow
          id="md"
          title={majors.md.title}
          off={majors.md.off}
          picks={view.mds}
          value={view.md?.id ?? ''}
          onPick={setMdId}
          all={choices.allMds}
          more={majors.md.all(choices.allMds.length)}
          label={majors.md.pick}
          placeholder={ko.units.mdSearchPlaceholder}
        />
        {view.md && (
          <div role="status" className="mt-2" data-design-md={view.md.id}>
            <p className="text-body font-bold text-deep">{view.md.name}</p>
            <p className="text-body text-ink">{view.md.progress}</p>
            {view.md.notes.map((n) => (
              <p key={n} className="text-caption text-muted">
                {n}
              </p>
            ))}
          </div>
        )}
      </Card>
      <p className="mt-4 text-caption text-muted">
        {options[0].x.report.slots[0].unitName} 심화전공은 {Object.entries(options[0].x.report.slots[0].byCategory).map(([k, v]) => `${k} ${v.required}`).join(', ')}학점 기준이에요. 함께 이수할 전공의 과목은 아직 듣지 않은 것으로 계산했어요.
      </p>
      <Basis />
    </div>
  );
}
