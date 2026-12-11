'use client';

// 디자인 갤러리(D-013 → D-017 → D-018): 맨 위에 D-018 기준(글자 네 단계·색·버튼·목록·묻는 화면·빈 화면), 그 아래 깊이 단계, 표면, 누르는 반응 다섯 상태, 구역·표(Section·DataTable), 아이콘 배지를 한 화면에서 보고 눌러 본다.
// 팀원·Figma 대조용이라 계산 값은 없다. 상태를 멈춰 보이는 칸은 data-demo(globals.css)로 그린다. 접기로 하면 이 폴더와 src/app/design-gallery만 지운다.
import { useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { haptic } from '@/components/haptics';
import { Bar, CHIP_FACE, Card, CreditKindTag, Gauge, IconBadge, Lead, LoadingState, PageTitle, Row, SURFACE, SectionTitle, Segmented, StateView, StepProgress, Switch, buttonClass } from '@/components/ui';
import { ILLUSTRATIONS, Illustration } from '@/components/illustrations/Isometric';
import { ko } from '@/content/ko';
import { DataTable, ListRow, Section } from '@/components/page';
import { ArrowButton, AuroraBackdrop, PageHero, Panel, PillButton, Reveal, Scene, Showcase, StatBand } from '@/components/site';
import { CATEGORY_HUES } from '@/lib/curriculum/hues';

const g = ko.gallery;
const d = g.d018;
const w = g.d022;
/** D-022 글자 여섯 단계 견본 */
const D022_TYPE: Record<string, string> = {
  scene: 'font-display text-scene text-deep',
  screen: 'font-display text-screen text-deep',
  heading: 'font-display text-heading text-deep',
  lead: 'text-lead text-ink',
  body: 'text-body text-ink',
  caption: 'text-caption text-muted',
};
type StateId = keyof typeof g.states;
type RowId = keyof typeof g.rows;
const STATES = Object.keys(g.states) as StateId[];
const ROWS = Object.keys(g.rows) as RowId[];

/** 깊이 단계 → 칸 모양(Tailwind가 찾을 수 있게 통째로) */
const DEPTH: Record<string, string> = {
  e0: 'border border-dashed border-line bg-canvas',
  e1: SURFACE[1],
  e2: SURFACE[2],
  e3: SURFACE[3],
};
const SURFACE_LOOK: Record<string, string> = {
  canvas: 'border border-line bg-canvas',
  raised: SURFACE[1],
  overlay: SURFACE[3],
  sunken: 'border border-line bg-sunken',
};
/** D-018 글자 네 단계 견본(Tailwind가 찾을 수 있게 통째로) */
const TYPE_LOOK: Record<string, string> = {
  lead: 'font-display text-title text-deep',
  section: 'text-section text-deep',
  body: 'text-body text-ink',
  caption: 'text-caption text-muted',
};
const SWATCH: Record<string, string> = {
  blue: 'bg-blue',
  ink: 'bg-ink',
  muted: 'bg-muted',
  line: 'bg-line',
  'line-soft': 'bg-line-soft',
  band: 'bg-band border border-line-soft',
  success: 'bg-success',
  warn: 'bg-warn',
  danger: 'bg-danger',
};
const BADGE_ICONS: IconName[] = ['roadmap', 'credits', 'award', 'news', 'compass', 'target', 'calendar', 'star'];

/** 상태 하나를 멈춰 보이는 표시. 비활성은 실제 disabled. 멈춘 칸은 Tab으로 가지 않는다(직접 눌러 보기에서 누른다) */
const demo = (st: StateId) => ({ 'data-demo': st === 'rest' || st === 'disabled' ? undefined : st, disabled: st === 'disabled', tabIndex: -1 });

function StateCell({ row, st }: { row: RowId; st: StateId }) {
  const d = demo(st);
  if (row === 'primary' || row === 'secondary')
    return (
      <button type="button" {...d} className={buttonClass(row, 'sm')}>
        {g.sampleButton}
      </button>
    );
  if (row === 'chip')
    return (
      <button type="button" {...d} className="hdh-press inline-flex min-h-[44px] items-center disabled:opacity-40">
        <span className={`${CHIP_FACE} hdh-face border border-line bg-card text-ink`}>{g.sampleChip}</span>
      </button>
    );
  if (row === 'card')
    return (
      <button type="button" {...d} className={`hdh-lift hdh-card flex min-h-[48px] w-full items-center justify-between gap-1 rounded-card px-2 text-left text-chip font-bold text-ink disabled:opacity-40 ${SURFACE[1]}`}>
        {g.sampleCard}
        <Icon name="chevron-right" size={16} className="text-blue" />
      </button>
    );
  return (
    <button type="button" {...d} className="hdh-press min-h-[44px] rounded-chip px-2 text-chip font-bold text-muted disabled:opacity-40">
      {g.sampleTab}
    </button>
  );
}

export function Gallery() {
  const [seg, setSeg] = useState<'a' | 'b'>('a');
  const [on, setOn] = useState(true);
  return (
    <div className="space-y-8">
      <div>
        <PageTitle title={g.title} sub={g.sub} />
        <Lead detail={g.leadDetail}>{g.lead}</Lead>
      </div>

      {/* D-022 웹사이트형 부품 */}
      <section className="space-y-8" data-gallery-d022>
        <div>
          <SectionTitle className="mb-1">{w.title}</SectionTitle>
          <p className="measure text-caption text-muted">{w.note}</p>
        </div>
        <PageHero
          eyebrow={w.heroEyebrow}
          title={w.heroTitle}
          lead={w.heroLead}
          stat={w.heroStat}
          action={<PillButton>{w.heroAction}</PillButton>}
          secondary={<ArrowButton>{w.heroSecondary}</ArrowButton>}
        />
        <div>
          <h3 className="mb-4 text-section text-deep">{w.typeTitle}</h3>
          <ul className="space-y-6">
            {w.type.map((t) => (
              <li key={t.id} className="grid gap-1 md:grid-cols-[160px_1fr] md:items-baseline md:gap-6">
                <p className="text-caption font-bold text-ink">{t.use}</p>
                <p className={D022_TYPE[t.id]}>{t.sample}</p>
              </li>
            ))}
          </ul>
        </div>
        <Scene name={w.sceneName} title={w.sceneTitle} lead={w.sceneLead} tone="band">
          <Reveal>
            <p className="text-lead text-ink">{w.sceneBody}</p>
          </Reveal>
        </Scene>
        <Scene name={w.nightName} title={w.nightTitle} tone="night" split={false}>
          <StatBand items={w.stats} tone="night" label={w.statsLabel} />
        </Scene>
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h3 className="mb-4 text-section text-deep">{w.showcaseTitle}</h3>
            <div className="hdh-wash rounded-panel p-6 lg:p-10">
              <Showcase label={w.showcaseLabel} address={w.showcaseAddress}>
                <p className="mb-4 text-section text-deep">{w.showcaseLine}</p>
                <Bar value={66} max={130} />
              </Showcase>
            </div>
          </div>
          <div>
            <h3 className="mb-4 text-section text-deep">{w.panelTitle}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Panel tone="band">
                <p className="text-section text-deep">{w.panels[0]}</p>
              </Panel>
              <Panel tone="tint">
                <p className="text-section text-deep">{w.panels[1]}</p>
              </Panel>
            </div>
            <h3 className="mb-4 mt-8 text-section text-deep">{w.auroraTitle}</h3>
            <div className="relative h-40 overflow-hidden rounded-panel bg-wash-to">
              <AuroraBackdrop />
              <p className="relative p-6 text-caption text-ink">{w.auroraNote}</p>
            </div>
          </div>
        </div>
      </section>

      {/* D-018 기준 */}
      <section>
        <SectionTitle className="mb-4">{d.typeTitle}</SectionTitle>
        <ul className="space-y-4">
          {d.type.map((t) => (
            <li key={t.id} className="grid gap-1 md:grid-cols-[200px_1fr] md:items-baseline md:gap-6">
              <p className="text-caption text-muted">
                <span className="font-bold text-ink">{t.use}</span> · {t.size}
              </p>
              <p className={TYPE_LOOK[t.id]}>{t.sample}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle className="mb-1">{d.colorTitle}</SectionTitle>
        <p className="measure mb-4 text-caption text-muted">{d.colorNote}</p>
        <ul className="grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-9">
          {d.colors.map((c) => (
            <li key={c.id} className="text-caption text-ink">
              <span aria-hidden className={`block h-12 rounded-box ${SWATCH[c.id]}`} />
              <span className="mt-2 block">{c.name}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle className="mb-1">{d.buttonTitle}</SectionTitle>
        <p className="measure mb-4 text-caption text-muted">{d.buttonNote}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={buttonClass('primary')}>
            {d.primary}
          </button>
          <button type="button" className={buttonClass('secondary')}>
            {d.secondary}
          </button>
          <button type="button" className={buttonClass('ghost')}>
            {d.ghost}
          </button>
        </div>
      </section>

      <section>
        <SectionTitle className="mb-1">{d.listTitle}</SectionTitle>
        <p className="measure mb-4 text-caption text-muted">{d.listNote}</p>
        <ul className="measure">
          {d.rows.map((r) => (
            <ListRow key={r.title} as="li" title={r.title} sub={r.sub} value={r.value} onClick={() => undefined} />
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {d.kinds.map((k) => (
            <CreditKindTag key={k} label={k} />
          ))}
        </div>
      </section>

      <section>
        <SectionTitle className="mb-1">{d.askTitle}</SectionTitle>
        <p className="measure mb-4 text-caption text-muted">{d.askNote}</p>
        <div className="measure space-y-4 rounded-card bg-band p-6">
          <StepProgress step={2} total={3} label="2 / 3" />
          <p className="font-display text-title text-deep">{d.askQuestion}</p>
          <button type="button" className={`${buttonClass('primary')} w-full`}>
            {d.askNext}
          </button>
        </div>
      </section>

      <section>
        <SectionTitle className="mb-1">{d.stateTitle}</SectionTitle>
        <p className="measure mb-4 text-caption text-muted">{d.stateNote}</p>
        <div className="grid gap-4 lg:grid-cols-3">
          <StateView art="signpost" title={d.empty.title} text={d.empty.text} action={<button type="button" className={buttonClass('primary', 'sm')}>{d.empty.action}</button>} />
          <LoadingState title={d.loading} />
          <StateView icon="alert" art="signpost" title={d.error.title} text={d.error.text} action={<button type="button" className={buttonClass('primary', 'sm')}>{d.error.action}</button>} />
        </div>
      </section>

      <section>
        <SectionTitle className="mb-2">{g.depthTitle}</SectionTitle>
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {g.depth.map((x) => (
            <li key={x.id} className={`rounded-card p-4 ${DEPTH[x.id]}`}>
              <p className="text-card text-deep">{x.name}</p>
              <p className="text-caption text-muted">{x.use}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle className="mb-2">{g.surfaceTitle}</SectionTitle>
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {g.surfaces.map((s) => (
            <li key={s.id} className={`rounded-card p-4 ${SURFACE_LOOK[s.id]}`}>
              <p className="text-card text-deep">{s.name}</p>
              <p className="text-caption text-muted">{s.use}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle className="mb-1">{g.statesTitle}</SectionTitle>
        <p className="measure mb-2 text-caption text-muted">{g.statesNote}</p>
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] whitespace-nowrap border-separate border-spacing-x-2 border-spacing-y-4 text-left">
            <thead>
              <tr>
                <th scope="col" className="sr-only">
                  {g.statesTitle}
                </th>
                {STATES.map((st) => (
                  <th key={st} scope="col" className="text-caption font-bold text-muted">
                    {g.states[st]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row}>
                  <th scope="row" className="pr-2 text-caption font-bold text-ink">
                    {g.rows[row]}
                  </th>
                  {STATES.map((st) => (
                    <td key={st} className="align-middle">
                      <StateCell row={row} st={st} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <SectionTitle className="mb-2">{g.tryTitle}</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={buttonClass('primary')}>
                {g.sampleButton}
              </button>
              <button type="button" className={buttonClass('secondary')}>
                {g.sampleButton}
              </button>
              <button type="button" className={buttonClass('ghost')}>
                {g.sampleButton}
              </button>
            </div>
            <Segmented
              label={g.trySegmentLabel}
              value={seg}
              onChange={setSeg}
              options={[
                { id: 'a', label: g.trySegment[0] },
                { id: 'b', label: g.trySegment[1] },
              ]}
            />
            <Switch checked={on} onChange={setOn} label={g.trySwitch} state={on ? g.tryOn : g.tryOff} />
          </Card>
          <div className="space-y-4">
            <Row title={g.tryRow} sub={g.tryRowSub} onClick={() => undefined} />
            <Card>
              <button type="button" onClick={haptic} className={buttonClass('secondary', 'sm')}>
                <Icon name="star" size={16} />
                {g.tryHaptic}
              </button>
              <p className="mt-2 text-caption text-muted">{g.tryHapticNote}</p>
            </Card>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle className="mb-1">{g.glassTitle}</SectionTitle>
        <p className="measure mb-2 text-caption text-muted">{g.glassNote}</p>
        <Section title={g.glassBar}>
          <DataTable
            caption={g.glassBar}
            rowKey={(r) => r}
            rows={[...g.glassRows]}
            columns={[
              { key: 'name', label: g.glassBar, cell: (r) => r },
              { key: 'value', label: g.glassMuted, align: 'right', cell: (r) => <span className="tabular-nums">{`${(r.length * 7) % 40} / 39`}</span> },
            ]}
          />
        </Section>
      </section>

      <section>
        <SectionTitle className="mb-1">{g.badgeTitle}</SectionTitle>
        <p className="measure mb-2 text-caption text-muted">{g.badgeNote}</p>
        <Card>
          <ul className="flex flex-wrap items-center gap-4">
            {CATEGORY_HUES.map((h, i) => (
              <li key={h}>
                <IconBadge icon={BADGE_ICONS[i % BADGE_ICONS.length]} hue={h} />
              </li>
            ))}
            <li>
              <IconBadge icon="roadmap" size="sm" />
            </li>
            <li>
              <IconBadge icon="roadmap" size="lg" />
            </li>
          </ul>
        </Card>
      </section>

      <section>
        <SectionTitle className="mb-1">{g.depth3dTitle}</SectionTitle>
        <p className="measure mb-2 text-caption text-muted">{g.depth3dNote}</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <div className="rounded-card bg-band p-6">
              <p className="text-body font-bold text-deep">{g.depth3dTitle}</p>
              <p className="mt-2 font-display text-title text-deep">{g.tiltCard}</p>
              <p className="mt-1 text-caption text-ink">{g.tiltCardSub}</p>
            </div>
          </div>
          <Card>
            <p className="text-card text-deep">{g.progressTitle}</p>
            <p className="mb-4 text-caption text-muted">{g.progressNote}</p>
            <div className="flex items-center gap-6">
              <div className="min-w-0 flex-1">
                <Bar value={85} max={130} label={g.progressBar} />
                <p className="mt-1 text-caption tabular-nums text-muted">{g.progressBar} 85 / 130</p>
              </div>
              <Gauge percent={62} label={g.progressRing} />
            </div>
          </Card>
        </div>
      </section>

      <section>
        <SectionTitle className="mb-1">{g.artTitle}</SectionTitle>
        <p className="measure mb-2 text-caption text-muted">{g.artNote}</p>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {ILLUSTRATIONS.map((a) => (
            <li key={a} className={`flex flex-col items-center rounded-card p-4 text-center ${SURFACE[1]}`}>
              <Illustration name={a} size={112} />
              <p className="mt-2 text-caption font-bold text-ink">{g.art[a]}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle className="mb-2">{g.motionTitle}</SectionTitle>
        <Card>
          <dl className="grid gap-2 sm:grid-cols-2">
            {g.motionRows.map(([k, v]) => (
              <div key={k} className="flex flex-wrap gap-x-2">
                <dt className="text-caption font-bold text-ink">{k}</dt>
                <dd className="text-caption text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>
    </div>
  );
}
